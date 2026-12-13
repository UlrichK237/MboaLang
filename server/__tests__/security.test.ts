import http from 'node:http';
import {describe, expect, it, vi} from 'vitest';
import {createApp, processAudioUpload} from '@/server';
import {CONSENT_VERSION} from '@/server/audio';
import {consumeSharedRateLimit} from '@/server/rate-limit';
import {
  PRIVILEGED_OPERATIONS,
  createPrivilegedServiceClient,
  extractBearerToken,
  type PrivilegedOperation,
} from '@/server/supabase';

function createFakeOggBuffer(size = 128): Buffer {
  const buf = Buffer.alloc(size);
  buf[0] = 0x4f; // O
  buf[1] = 0x67; // g
  buf[2] = 0x67; // g
  buf[3] = 0x53; // S
  return buf;
}

describe('Sécurité serveur Express & Supabase', () => {
  it('extrait proprement les jetons Bearer', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(extractBearerToken('bearer xyz')).toBe('xyz');
    expect(extractBearerToken('Basic 123')).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });

  it('confine la service_role key exactement aux 5 opérations autorisées', () => {
    expect(PRIVILEGED_OPERATIONS).toEqual([
      'bulk-import',
      'signed-pending-audio-url',
      'promote-audio-bucket',
      'rate-limit',
      'audio-upload',
    ]);
    expect(() =>
      createPrivilegedServiceClient('unlisted-op' as PrivilegedOperation),
    ).toThrow(/non autorisée/);
  });

  it('applique les en-têtes de sécurité helmet sur les réponses Express et active la CSP uniquement en production', async () => {
    const devApp = createApp({isProd: false});
    const devServer = http.createServer(devApp);
    await new Promise<void>((resolve) =>
      devServer.listen(0, '127.0.0.1', resolve),
    );

    try {
      const address = devServer.address();
      if (!address || typeof address === 'string') {
        throw new Error('Port de test introuvable');
      }
      const res = await fetch(`http://127.0.0.1:${address.port}/api/health`);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
      expect(res.headers.get('content-security-policy')).toBeNull();
    } finally {
      await new Promise<void>((resolve, reject) =>
        devServer.close((err) => (err ? reject(err) : resolve())),
      );
    }

    const prodApp = createApp({
      isProd: true,
      supabaseUrl: 'https://proj.supabase.co',
    });
    const prodServer = http.createServer(prodApp);
    await new Promise<void>((resolve) =>
      prodServer.listen(0, '127.0.0.1', resolve),
    );

    try {
      const address = prodServer.address();
      if (!address || typeof address === 'string') {
        throw new Error('Port de test introuvable');
      }
      const res = await fetch(`http://127.0.0.1:${address.port}/api/health`);
      expect(res.status).toBe(200);
      const csp = res.headers.get('content-security-policy') ?? '';
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain('https://proj.supabase.co');
      expect(csp).not.toContain('fonts.googleapis.com');
      expect(csp).not.toContain('fonts.gstatic.com');
      expect(csp).toContain('blob:');
      expect(csp).toContain('data:');

      const sitemapRes = await fetch(
        `http://127.0.0.1:${address.port}/sitemap.xml`,
      );
      expect(sitemapRes.status).toBe(200);
      expect(sitemapRes.headers.get('content-type')).toContain(
        'application/xml',
      );
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain('<urlset');
      expect(sitemapXml).toContain('/dictionnaire?lang=');
      expect(sitemapXml).not.toContain('/admin');
    } finally {
      await new Promise<void>((resolve, reject) =>
        prodServer.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('journalise les erreurs serveur côté serveur sans exposer de détail technique au client', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp({isProd: true, attachErrorHandler: false});
    app.get('/api/boom', () => {
      throw new Error('SQLSTATE 42501 secret_internal_stack_detail');
    });
    const {globalErrorHandler} = await import('@/server');
    app.use(globalErrorHandler);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Port de test introuvable');
      }
      const res = await fetch(`http://127.0.0.1:${address.port}/api/boom`);
      expect(res.status).toBe(500);
      const body = (await res.json()) as {error?: string};
      expect(body.error).toBe('Une erreur interne est survenue.');
      expect(JSON.stringify(body)).not.toContain('SQLSTATE');
      expect(JSON.stringify(body)).not.toContain('secret_internal_stack_detail');
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('applique la limitation de débit au-delà du plafond configuré', async () => {
    const key = `test-rl-${Date.now()}`;
    const r1 = await consumeSharedRateLimit(key, 60, 2);
    const r2 = await consumeSharedRateLimit(key, 60, 2);
    const r3 = await consumeSharedRateLimit(key, 60, 2);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it('exige speaker_consent_confirmed === true lors de l’upload audio', async () => {
    const userStorageUpload = vi.fn();
    const serviceFactory = vi.fn();

    const result = await processAudioUpload({
      userClient: {storage: {from: () => ({upload: userStorageUpload})}} as never,
      serviceClientFactory: serviceFactory,
      actorId: 'user-1',
      roleCtx: {userId: 'user-1', globalRole: 'contributor', memberships: []},
      rawMeta: {
        entry_id: 'entry-1',
        duration_ms: 1500,
        file_size_bytes: 128,
        mime_type: 'audio/ogg',
        consent_given: true,
        speaker_consent_confirmed: false,
      },
      audioBuffer: createFakeOggBuffer(128),
    });

    expect(result.statusCode).toBe(400);
    expect(serviceFactory).not.toHaveBeenCalled();
    expect(userStorageUpload).not.toHaveBeenCalled();
  });

  it('fixe consent_at et consent_version côté serveur et utilise le client privilégié audio-upload pour le stockage', async () => {
    const insertedPayloads: Array<Record<string, unknown>> = [];
    const serviceUpload = vi.fn().mockResolvedValue({error: null});
    const serviceRemove = vi.fn().mockResolvedValue({error: null});
    const userStorageFrom = vi.fn(() => {
      throw new Error('userClient.storage ne doit pas être utilisé pour uploader');
    });

    const userClient = {
      storage: {from: userStorageFrom},
      from: (table: string) => {
        if (table === 'entries') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {id: 'entry-1', language_id: 'lang-1'},
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'audio_recordings') {
          return {
            insert: (row: Record<string, unknown>) => {
              insertedPayloads.push(row);
              return {
                select: () => ({
                  single: async () => ({
                    data: {id: 'rec-1', ...row},
                    error: null,
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Table inattendue: ${table}`);
      },
    };

    const serviceClient = {
      storage: {
        from: () => ({
          upload: serviceUpload,
          remove: serviceRemove,
        }),
      },
    };

    const clientSpoofedDate = '1999-01-01T00:00:00.000Z';
    const result = await processAudioUpload({
      userClient: userClient as never,
      serviceClientFactory: () => serviceClient as never,
      actorId: 'user-1',
      roleCtx: {userId: 'user-1', globalRole: 'contributor', memberships: []},
      rawMeta: {
        entry_id: 'entry-1',
        duration_ms: 2100,
        file_size_bytes: 128,
        mime_type: 'audio/ogg',
        consent_given: true,
        speaker_consent_confirmed: true,
        consent_at: clientSpoofedDate,
        consent_version: 'spoofed-client-version',
      },
      audioBuffer: createFakeOggBuffer(128),
    });

    expect(result.statusCode).toBe(201);
    expect(userStorageFrom).not.toHaveBeenCalled();
    expect(serviceUpload).toHaveBeenCalledTimes(1);
    expect(serviceRemove).not.toHaveBeenCalled();
    expect(insertedPayloads).toHaveLength(1);
    expect(insertedPayloads[0].consent_version).toBe(CONSENT_VERSION);
    expect(insertedPayloads[0].consent_at).not.toBe(clientSpoofedDate);
    expect(typeof insertedPayloads[0].consent_at).toBe('string');
  });

  it('supprime le fichier uploadé si l’insertion dans audio_recordings échoue', async () => {
    let uploadedPath = '';
    const serviceUpload = vi.fn(async (storagePath: string) => {
      uploadedPath = storagePath;
      return {error: null};
    });
    const serviceRemove = vi.fn().mockResolvedValue({error: null});

    const userClient = {
      from: (table: string) => {
        if (table === 'entries') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {id: 'entry-1', language_id: 'lang-1'},
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'audio_recordings') {
          return {
            insert: () => ({
              select: () => ({
                single: async () => ({
                  data: null,
                  error: {message: 'RLS violation'},
                }),
              }),
            }),
          };
        }
        throw new Error(`Table inattendue: ${table}`);
      },
    };

    const serviceClient = {
      storage: {
        from: () => ({
          upload: serviceUpload,
          remove: serviceRemove,
        }),
      },
    };

    const result = await processAudioUpload({
      userClient: userClient as never,
      serviceClientFactory: () => serviceClient as never,
      actorId: 'user-1',
      roleCtx: {userId: 'user-1', globalRole: 'contributor', memberships: []},
      rawMeta: {
        entry_id: 'entry-1',
        duration_ms: 2100,
        file_size_bytes: 128,
        mime_type: 'audio/ogg',
        consent_given: true,
        speaker_consent_confirmed: true,
      },
      audioBuffer: createFakeOggBuffer(128),
    });

    expect(result.statusCode).toBe(500);
    expect(serviceUpload).toHaveBeenCalledTimes(1);
    expect(serviceRemove).toHaveBeenCalledTimes(1);
    expect(serviceRemove).toHaveBeenCalledWith([uploadedPath]);
  });
});
