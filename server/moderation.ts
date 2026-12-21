import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {
  canChangeGlobalRole,
  isLanguageStaff,
  type UserRoleContext,
} from '../src/lib/lexicon/permissions';
import type {GlobalRole} from '../src/lib/lexicon/types';
import {containsExampleMarker, normalizeNFC} from '../src/lib/lexicon/unicode';

export const moderationDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  comment: z.string().trim().max(500).optional(),
});

export const moderateEntryRequestSchema = moderationDecisionSchema.extend({
  entry_id: z.string().min(1),
});

export const moderateAudioRequestSchema = moderationDecisionSchema.extend({
  audio_id: z.string().min(1),
});

export const transcribeEntryRequestSchema = z.object({
  entry_id: z.string().min(1),
  headword: z.string().trim().min(1, 'L’écriture du mot est requise.').max(200),
  tone_notes: z.string().trim().max(200).nullable().optional(),
  ipa: z.string().trim().max(200).nullable().optional(),
  comment: z.string().trim().max(500).optional(),
});

export const updateGlobalRoleRequestSchema = z.object({
  target_user_id: z.string().min(1),
  global_role: z.enum(['visitor', 'contributor', 'moderator', 'admin']),
});

export async function executeEntryModeration(params: {
  userClient: SupabaseClient;
  actorId: string;
  roleCtx: UserRoleContext;
  body: unknown;
}): Promise<{statusCode: number; payload: Record<string, unknown>}> {
  const parsed = moderateEntryRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error:
          parsed.error.issues[0]?.message ??
          'Requête de modération d’entrée invalide.',
      },
    };
  }

  const {entry_id, decision, comment} = parsed.data;
  if (decision === 'rejected' && (!comment || comment.trim().length < 3)) {
    return {
      statusCode: 400,
      payload: {
        error: 'Un commentaire explicatif (3 caractères minimum) est requis pour un rejet.',
      },
    };
  }

  const {data: entryRow, error: entryErr} = await params.userClient
    .from('entries')
    .select('id, language_id, status, headword, needs_transcription')
    .eq('id', entry_id)
    .maybeSingle();

  if (entryErr || !entryRow) {
    return {statusCode: 404, payload: {error: 'Entrée introuvable.'}};
  }

  if (
    !isLanguageStaff(params.roleCtx, entryRow.language_id, [
      'moderator',
      'steward',
    ])
  ) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Accès refusé : rôle modérateur ou responsable requis pour cette langue.',
      },
    };
  }

  if (
    decision === 'approved' &&
    (entryRow.needs_transcription || !entryRow.headword)
  ) {
    return {
      statusCode: 400,
      payload: {
        error: 'Impossible de publier une entrée sans mot écrit.',
      },
    };
  }

  const nextStatus = decision === 'approved' ? 'validated' : 'rejected';
  const {data: updatedEntry, error: updateErr} = await params.userClient
    .from('entries')
    .update({
      status: nextStatus,
      validated_by: decision === 'approved' ? params.actorId : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', entry_id)
    .select('*')
    .single();

  if (updateErr || !updatedEntry) {
    return {
      statusCode: 500,
      payload: {error: 'Impossible de mettre à jour le statut de l’entrée.'},
    };
  }

  const {data: reviewRow, error: reviewErr} = await params.userClient
    .from('reviews')
    .insert({
      target_type: 'entry',
      target_id: entry_id,
      reviewer_id: params.actorId,
      decision,
      comment: comment?.trim() || null,
    })
    .select('*')
    .single();

  if (reviewErr) {
    return {
      statusCode: 500,
      payload: {error: 'Entrée mise à jour, mais échec du journal de révision.'},
    };
  }

  return {
    statusCode: 200,
    payload: {
      entry: updatedEntry,
      review: reviewRow,
    },
  };
}

export async function executeAudioModeration(params: {
  userClient: SupabaseClient;
  serviceClientFactory: () => SupabaseClient;
  actorId: string;
  roleCtx: UserRoleContext;
  body: unknown;
}): Promise<{statusCode: number; payload: Record<string, unknown>}> {
  const parsed = moderateAudioRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error:
          parsed.error.issues[0]?.message ??
          'Requête de modération audio invalide.',
      },
    };
  }

  const {audio_id, decision, comment} = parsed.data;
  if (decision === 'rejected' && (!comment || comment.trim().length < 3)) {
    return {
      statusCode: 400,
      payload: {
        error: 'Un motif de rejet (3 caractères minimum) est requis pour un audio.',
      },
    };
  }

  const {data: audioRow, error: audioErr} = await params.userClient
    .from('audio_recordings')
    .select('id, entry_id, bucket_name, storage_path, mime_type, status')
    .eq('id', audio_id)
    .maybeSingle();

  if (audioErr || !audioRow) {
    return {
      statusCode: 404,
      payload: {error: 'Enregistrement audio introuvable.'},
    };
  }

  const {data: parentEntry, error: entryErr} = await params.userClient
    .from('entries')
    .select('id, language_id')
    .eq('id', audioRow.entry_id)
    .maybeSingle();

  if (entryErr || !parentEntry) {
    return {
      statusCode: 404,
      payload: {error: 'Entrée parente introuvable.'},
    };
  }

  if (
    !isLanguageStaff(params.roleCtx, parentEntry.language_id, [
      'moderator',
      'steward',
    ])
  ) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Accès refusé : rôle modérateur ou responsable requis pour modérer cet audio.',
      },
    };
  }

  let nextBucket = audioRow.bucket_name;
  const nextStatus = decision === 'approved' ? 'validated' : 'rejected';

  // Promotion sécurisée du bucket privé audio-pending vers le bucket public audio-validated
  if (decision === 'approved' && audioRow.bucket_name === 'audio-pending') {
    const service = params.serviceClientFactory();
    const {data: downloadedBlob, error: dlErr} = await service.storage
      .from('audio-pending')
      .download(audioRow.storage_path);

    if (dlErr || !downloadedBlob) {
      return {
        statusCode: 500,
        payload: {
          error: 'Impossible de lire le fichier audio en attente pour promotion.',
        },
      };
    }

    const arrayBuffer = await downloadedBlob.arrayBuffer();
    const {error: upErr} = await service.storage
      .from('audio-validated')
      .upload(audioRow.storage_path, Buffer.from(arrayBuffer), {
        contentType: audioRow.mime_type.split(';')[0].trim(),
        upsert: true,
      });

    if (upErr) {
      return {
        statusCode: 500,
        payload: {
          error: 'Échec de copie vers le bucket public audio-validated.',
        },
      };
    }

    await service.storage
      .from('audio-pending')
      .remove([audioRow.storage_path]);

    nextBucket = 'audio-validated';
  }

  const {data: updatedAudio, error: updateErr} = await params.userClient
    .from('audio_recordings')
    .update({
      status: nextStatus,
      bucket_name: nextBucket,
    })
    .eq('id', audio_id)
    .select('*')
    .single();

  if (updateErr || !updatedAudio) {
    return {
      statusCode: 500,
      payload: {error: 'Impossible de mettre à jour la fiche audio.'},
    };
  }

  const {data: reviewRow, error: reviewErr} = await params.userClient
    .from('reviews')
    .insert({
      target_type: 'audio',
      target_id: audio_id,
      reviewer_id: params.actorId,
      decision,
      comment: comment?.trim() || null,
    })
    .select('*')
    .single();

  if (reviewErr) {
    return {
      statusCode: 500,
      payload: {error: 'Audio mis à jour, mais échec du journal de révision.'},
    };
  }

  return {
    statusCode: 200,
    payload: {
      recording: updatedAudio,
      review: reviewRow,
    },
  };
}

export async function executeEntryTranscription(params: {
  userClient: SupabaseClient;
  serviceClientFactory: () => SupabaseClient;
  actorId: string;
  roleCtx: UserRoleContext;
  body: unknown;
}): Promise<{statusCode: number; payload: Record<string, unknown>}> {
  const parsed = transcribeEntryRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {
        error:
          parsed.error.issues[0]?.message ??
          'Requête de transcription invalide.',
      },
    };
  }

  const {entry_id, headword, tone_notes, ipa, comment} = parsed.data;
  const normalizedHeadword = normalizeNFC(headword);
  if (!normalizedHeadword) {
    return {
      statusCode: 400,
      payload: {error: 'L’écriture du mot est requise.'},
    };
  }
  if (
    containsExampleMarker(normalizedHeadword) ||
    containsExampleMarker(tone_notes) ||
    containsExampleMarker(ipa)
  ) {
    return {
      statusCode: 400,
      payload: {
        error:
          'Opération bloquée : les données factices [EXEMPLE] ne sont pas autorisées en production.',
      },
    };
  }

  const {data: entryRow, error: entryErr} = await params.userClient
    .from('entries')
    .select('id, language_id, status, needs_transcription')
    .eq('id', entry_id)
    .maybeSingle();

  if (entryErr || !entryRow) {
    return {statusCode: 404, payload: {error: 'Entrée introuvable.'}};
  }

  if (
    !isLanguageStaff(params.roleCtx, entryRow.language_id, [
      'moderator',
      'steward',
    ])
  ) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Accès refusé : rôle modérateur ou responsable requis pour transcrire cette langue.',
      },
    };
  }

  if (entryRow.status === 'validated' && !entryRow.needs_transcription) {
    return {
      statusCode: 400,
      payload: {error: 'Cette entrée est déjà validée.'},
    };
  }

  const {data: audioRows, error: audioFetchErr} = await params.userClient
    .from('audio_recordings')
    .select('id, status')
    .eq('entry_id', entry_id);

  if (audioFetchErr || !audioRows || audioRows.length === 0) {
    return {
      statusCode: 400,
      payload: {
        error:
          'Au moins un enregistrement audio est requis pour transcrire cette entrée.',
      },
    };
  }

  const reviewComment = comment?.trim() || 'Transcription et validation';
  for (const audio of audioRows as Array<{id: string; status: string}>) {
    if (audio.status === 'pending') {
      const audioRes = await executeAudioModeration({
        userClient: params.userClient,
        serviceClientFactory: params.serviceClientFactory,
        actorId: params.actorId,
        roleCtx: params.roleCtx,
        body: {
          audio_id: audio.id,
          decision: 'approved',
          comment: reviewComment,
        },
      });
      if (audioRes.statusCode !== 200) {
        return audioRes;
      }
    }
  }

  const nextIpa = ipa && ipa.trim() ? normalizeNFC(ipa) : null;
  const nextToneNotes =
    tone_notes && tone_notes.trim() ? normalizeNFC(tone_notes) : null;

  const {data: updatedEntry, error: updateErr} = await params.userClient
    .from('entries')
    .update({
      headword: normalizedHeadword,
      needs_transcription: false,
      status: 'validated',
      validated_by: params.actorId,
      ipa: nextIpa,
      tone_notes: nextToneNotes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', entry_id)
    .select('*')
    .single();

  if (updateErr || !updatedEntry) {
    return {
      statusCode: 500,
      payload: {error: 'Impossible de mettre à jour l’entrée transcrite.'},
    };
  }

  const {data: reviewRow, error: reviewErr} = await params.userClient
    .from('reviews')
    .insert({
      target_type: 'entry',
      target_id: entry_id,
      reviewer_id: params.actorId,
      decision: 'approved',
      comment: reviewComment,
    })
    .select('*')
    .single();

  if (reviewErr) {
    return {
      statusCode: 500,
      payload: {
        error: 'Entrée transcrite, mais échec du journal de révision.',
      },
    };
  }

  return {
    statusCode: 200,
    payload: {
      entry: updatedEntry,
      review: reviewRow,
    },
  };
}

export async function executeGlobalRoleUpdate(params: {
  userClient: SupabaseClient;
  actorId: string;
  actorRole: GlobalRole;
  body: unknown;
}): Promise<{statusCode: number; payload: Record<string, unknown>}> {
  const parsed = updateGlobalRoleRequestSchema.safeParse(params.body);
  if (!parsed.success) {
    return {
      statusCode: 400,
      payload: {error: 'Paramètres de rôle invalides.'},
    };
  }

  if (
    !canChangeGlobalRole(
      {userId: params.actorId, globalRole: params.actorRole},
      parsed.data.target_user_id,
    )
  ) {
    return {
      statusCode: 403,
      payload: {
        error:
          'Opération interdite : seul un administrateur peut modifier le rôle d’un tiers (jamais son propre rôle).',
      },
    };
  }

  const {data: updated, error} = await params.userClient
    .from('profiles')
    .update({global_role: parsed.data.global_role})
    .eq('id', parsed.data.target_user_id)
    .select('id, display_name, global_role')
    .single();

  if (error || !updated) {
    return {
      statusCode: 500,
      payload: {error: error?.message ?? 'Impossible de modifier le rôle.'},
    };
  }

  return {statusCode: 200, payload: {profile: updated}};
}
