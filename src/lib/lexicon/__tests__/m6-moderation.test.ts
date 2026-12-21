import type {SupabaseClient} from '@supabase/supabase-js';
import {describe, expect, it, vi} from 'vitest';
import {
  executeAudioModeration,
  executeEntryModeration,
  executeEntryTranscription,
  executeGlobalRoleUpdate,
} from '@/server/moderation';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';

describe('M6 · Modération, promotion audio et administration', () => {
  it('moderates pending entries and logs reviews in LocalPreviewRepository', async () => {
    const repo = new LocalPreviewRepository();
    const initialStats = await repo.getAdminStats('lang-exemple-1');
    expect(initialStats.pendingEntries).toBe(1);
    expect(initialStats.validatedEntries).toBe(1);

    // Rejet sans commentaire refusé
    await expect(
      repo.moderateEntry({
        entryId: 'entry-exemple-pending-1',
        decision: 'rejected',
        comment: '',
      }),
    ).rejects.toThrow(/commentaire/i);

    // Approbation réussie
    const approved = await repo.moderateEntry({
      entryId: 'entry-exemple-pending-1',
      decision: 'approved',
      comment: 'Conforme au cahier',
    });
    expect(approved.status).toBe('validated');

    const nextStats = await repo.getAdminStats('lang-exemple-1');
    expect(nextStats.pendingEntries).toBe(0);
    expect(nextStats.validatedEntries).toBe(2);
    expect(nextStats.recentReviews).toHaveLength(1);
    expect(nextStats.recentReviews[0]?.decision).toBe('approved');
  });

  it('promotes pending audio to audio-validated bucket on approval', async () => {
    const repo = new LocalPreviewRepository();
    const rec = await repo.attachAudio({
      entry_id: 'entry-exemple-1',
      blob: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
        type: 'audio/webm',
      }),
      mime_type: 'audio/webm',
      duration_ms: 1500,
      speaker_name: '[EXEMPLE] Locuteur',
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'v1.0-speaker-consent',
      publish_directly: false,
    });
    expect(rec.bucket_name).toBe('audio-pending');
    expect(rec.status).toBe('pending');

    const promoted = await repo.moderateAudio({
      audioId: rec.id,
      decision: 'approved',
    });
    expect(promoted.status).toBe('validated');
    expect(promoted.bucket_name).toBe('audio-validated');

    const stats = await repo.getAdminStats('lang-exemple-1');
    expect(stats.entriesWithAudio).toBe(1);
    expect(stats.validatedAudioCount).toBe(1);
    expect(stats.pendingAudioCount).toBe(0);
  });

  it('enforces server-side RBAC, audio bucket promotion, and anti-self-elevation', async () => {
    const removedPaths: string[] = [];
    const uploadedPaths: string[] = [];
    const insertedReviews: unknown[] = [];

    const mockUserClient = {
      from(table: string) {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => {
                    if (table === 'audio_recordings') {
                      return {
                        data: {
                          id: 'aud-1',
                          entry_id: 'ent-1',
                          bucket_name: 'audio-pending',
                          storage_path: 'lang-1/ent-1/clip.webm',
                          mime_type: 'audio/webm',
                          status: 'pending',
                        },
                        error: null,
                      };
                    }
                    return {
                      data: {
                        id: 'ent-1',
                        language_id: 'lang-1',
                        status: 'pending',
                      },
                      error: null,
                    };
                  },
                };
              },
            };
          },
          update(payload: unknown) {
            return {
              eq() {
                return {
                  select() {
                    return {
                      single: async () => ({
                        data: {
                          id: table === 'profiles' ? 'u-target' : 'ent-1',
                          ...(payload as Record<string, unknown>),
                        },
                        error: null,
                      }),
                    };
                  },
                };
              },
            };
          },
          insert(payload: unknown) {
            insertedReviews.push(payload);
            return {
              select() {
                return {
                  single: async () => ({data: payload, error: null}),
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const mockServiceClient = {
      storage: {
        from(bucket: string) {
          return {
            download: async () => ({
              data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])]),
              error: null,
            }),
            upload: async (path: string) => {
              uploadedPaths.push(`${bucket}/${path}`);
              return {error: null};
            },
            remove: async (paths: string[]) => {
              removedPaths.push(...paths.map((p) => `${bucket}/${p}`));
              return {error: null};
            },
          };
        },
      },
    } as unknown as SupabaseClient;

    // 1. Contributor cannot moderate entries
    const denied = await executeEntryModeration({
      userClient: mockUserClient,
      actorId: 'u-contrib',
      roleCtx: {userId: 'u-contrib', globalRole: 'contributor', memberships: []},
      body: {entry_id: 'ent-1', decision: 'approved'},
    });
    expect(denied.statusCode).toBe(403);

    // 2. Language moderator can promote pending audio via service_role
    const serviceFactory = vi.fn(() => mockServiceClient);
    const audioRes = await executeAudioModeration({
      userClient: mockUserClient,
      serviceClientFactory: serviceFactory,
      actorId: 'u-mod',
      roleCtx: {
        userId: 'u-mod',
        globalRole: 'contributor',
        memberships: [{language_id: 'lang-1', role: 'moderator'}],
      },
      body: {audio_id: 'aud-1', decision: 'approved'},
    });
    expect(audioRes.statusCode).toBe(200);
    expect(serviceFactory).toHaveBeenCalledTimes(1);
    expect(uploadedPaths).toEqual(['audio-validated/lang-1/ent-1/clip.webm']);
    expect(removedPaths).toEqual(['audio-pending/lang-1/ent-1/clip.webm']);
    expect(insertedReviews).toHaveLength(1);

    // 3. Anti-self-elevation blocks admin modifying own global_role
    const selfRoleUpdate = await executeGlobalRoleUpdate({
      userClient: mockUserClient,
      actorId: 'u-admin',
      actorRole: 'admin',
      body: {target_user_id: 'u-admin', global_role: 'admin'},
    });
    expect(selfRoleUpdate.statusCode).toBe(403);

    const thirdPartyRoleUpdate = await executeGlobalRoleUpdate({
      userClient: mockUserClient,
      actorId: 'u-admin',
      actorRole: 'admin',
      body: {target_user_id: 'u-target', global_role: 'moderator'},
    });
    expect(thirdPartyRoleUpdate.statusCode).toBe(200);
  });

  it('executeEntryTranscription met à jour entrée + promeut audio + écrit les revues avec contrôle RBAC', async () => {
    const uploadedPaths: string[] = [];
    const insertedReviews: Array<Record<string, unknown>> = [];
    const updatedEntries: Array<Record<string, unknown>> = [];

    const mockUserClient = {
      from(table: string) {
        return {
          select() {
            return {
              eq() {
                if (table === 'audio_recordings') {
                  const listRes = Promise.resolve({
                    data: [
                      {
                        id: 'aud-t1',
                        entry_id: 'ent-t1',
                        bucket_name: 'audio-pending',
                        storage_path: 'lang-1/ent-t1/clip.webm',
                        mime_type: 'audio/webm',
                        status: 'pending',
                      },
                    ],
                    error: null,
                  });
                  return Object.assign(listRes, {
                    maybeSingle: async () => ({
                      data: {
                        id: 'aud-t1',
                        entry_id: 'ent-t1',
                        bucket_name: 'audio-pending',
                        storage_path: 'lang-1/ent-t1/clip.webm',
                        mime_type: 'audio/webm',
                        status: 'pending',
                      },
                      error: null,
                    }),
                  });
                }
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: 'ent-t1',
                      language_id: 'lang-1',
                      status: 'pending',
                      needs_transcription: true,
                    },
                    error: null,
                  }),
                };
              },
            };
          },
          update(payload: Record<string, unknown>) {
            if (table === 'entries') {
              updatedEntries.push(payload);
            }
            return {
              eq() {
                return {
                  select() {
                    return {
                      single: async () => ({
                        data: {
                          id: table === 'entries' ? 'ent-t1' : 'aud-t1',
                          ...payload,
                        },
                        error: null,
                      }),
                    };
                  },
                };
              },
            };
          },
          insert(payload: Record<string, unknown>) {
            insertedReviews.push(payload);
            return {
              select() {
                return {
                  single: async () => ({data: payload, error: null}),
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient;

    const mockServiceClient = {
      storage: {
        from(bucket: string) {
          return {
            download: async () => ({
              data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])]),
              error: null,
            }),
            upload: async (path: string) => {
              uploadedPaths.push(`${bucket}/${path}`);
              return {error: null};
            },
            remove: async () => ({error: null}),
          };
        },
      },
    } as unknown as SupabaseClient;

    // Refusé pour un contributeur sans rôle sur la langue
    const denied = await executeEntryTranscription({
      userClient: mockUserClient,
      serviceClientFactory: () => mockServiceClient,
      actorId: 'u-contrib',
      roleCtx: {userId: 'u-contrib', globalRole: 'contributor', memberships: []},
      body: {entry_id: 'ent-t1', headword: 'mbɔ́'},
    });
    expect(denied.statusCode).toBe(403);

    // Autorisé pour un responsable (steward) de la langue
    const ok = await executeEntryTranscription({
      userClient: mockUserClient,
      serviceClientFactory: () => mockServiceClient,
      actorId: 'u-steward',
      roleCtx: {
        userId: 'u-steward',
        globalRole: 'contributor',
        memberships: [{language_id: 'lang-1', role: 'steward'}],
      },
      body: {
        entry_id: 'ent-t1',
        headword: 'mbɔ́',
        tone_notes: 'ton haut',
        ipa: 'mbɔ́',
      },
    });

    expect(ok.statusCode).toBe(200);
    expect(uploadedPaths).toEqual(['audio-validated/lang-1/ent-t1/clip.webm']);
    expect(updatedEntries[0]).toEqual(
      expect.objectContaining({
        headword: 'mbɔ́',
        needs_transcription: false,
        status: 'validated',
        validated_by: 'u-steward',
        tone_notes: 'ton haut',
        ipa: 'mbɔ́',
      }),
    );
    expect(insertedReviews.some((r) => r.target_type === 'audio' && r.decision === 'approved')).toBe(true);
    expect(insertedReviews.some((r) => r.target_type === 'entry' && r.decision === 'approved')).toBe(true);
  });
});
