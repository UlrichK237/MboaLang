import {beforeEach, describe, expect, it} from 'vitest';
import {
  extensionForMime,
  hasValidAudioMagicBytes,
  validateAudioUploadPayload,
} from '@/server/audio';
import {
  SPEAKER_CONSENT_VERSION,
  formatBytesKB,
  formatDurationMs,
  validateClientAudioSelection,
} from '@/src/lib/audio/recorder';
import {LocalPreviewRepository} from '@/src/lib/lexicon/local-preview-repository';
import {MAX_AUDIO_SIZE_BYTES} from '@/src/lib/lexicon/validation';
import {
  clearMemoryOutboxForTests,
  enqueueEntryOutbox,
  flushEntryOutbox,
  removeConfirmedOutboxItem,
} from '@/src/lib/offline/outbox';

const WEBM_HEADER = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00]);
const OGG_HEADER = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]);
const MP4_HEADER = new Uint8Array([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
]);
const FAKE_HTML = new TextEncoder().encode('<html>malicious</html>');

describe('Validation serveur audio & magic bytes (M3)', () => {
  it('reconnaît les signatures WebM, Ogg et MP4 et rejette un fichier travesti', () => {
    expect(hasValidAudioMagicBytes(WEBM_HEADER, 'audio/webm;codecs=opus')).toBe(
      true,
    );
    expect(hasValidAudioMagicBytes(OGG_HEADER, 'audio/ogg')).toBe(true);
    expect(hasValidAudioMagicBytes(MP4_HEADER, 'audio/mp4')).toBe(true);
    expect(hasValidAudioMagicBytes(FAKE_HTML, 'audio/webm')).toBe(false);
    expect(extensionForMime('audio/mp4')).toBe('m4a');
  });

  it('rejette un buffer > 1 Mo ou une signature invalide côté serveur', () => {
    const oversized = new Uint8Array(MAX_AUDIO_SIZE_BYTES + 1);
    oversized.set(WEBM_HEADER, 0);

    expect(() =>
      validateAudioUploadPayload(
        {
          entry_id: 'entry-1',
          duration_ms: 4000,
          file_size_bytes: oversized.byteLength,
          mime_type: 'audio/webm',
          consent_given: true,
          speaker_consent_confirmed: true,
          consent_at: new Date().toISOString(),
          consent_version: SPEAKER_CONSENT_VERSION,
        },
        oversized,
      ),
    ).toThrow(/1 Mo/);

    expect(() =>
      validateAudioUploadPayload(
        {
          entry_id: 'entry-1',
          duration_ms: 4000,
          file_size_bytes: FAKE_HTML.byteLength,
          mime_type: 'audio/webm',
          consent_given: true,
          speaker_consent_confirmed: true,
          consent_at: new Date().toISOString(),
          consent_version: SPEAKER_CONSENT_VERSION,
        },
        FAKE_HTML,
      ),
    ).toThrow(/Signature binaire/);
  });

  it('formate le chronomètre et la taille et valide côté client', () => {
    expect(formatDurationMs(8500)).toBe('00:08');
    expect(formatBytesKB(49152)).toBe('48 Ko');

    const okBlob = new Blob([WEBM_HEADER], {type: 'audio/webm;codecs=opus'});
    expect(
      validateClientAudioSelection(okBlob, 3000, 'audio/webm;codecs=opus'),
    ).toBeNull();
    expect(
      validateClientAudioSelection(okBlob, 31000, 'audio/webm;codecs=opus'),
    ).toMatch(/30 secondes/);
  });
});

describe('Outbox entrée + blob audio (M3)', () => {
  beforeEach(async () => {
    await clearMemoryOutboxForTests();
  });

  it('conserve remoteEntryId et ne duplique pas l’entrée si seul l’upload audio échoue', async () => {
    const repo = new LocalPreviewRepository();
    const audioBlob = new Blob([WEBM_HEADER], {type: 'audio/webm;codecs=opus'});

    const item = await enqueueEntryOutbox(
      {
        language_id: 'lang-exemple-1',
        headword: '[EXEMPLE] audio-1',
        entry_type: 'word',
        source: 'cahier',
        status: 'validated',
        senses: [
          {
            position: 1,
            part_of_speech: 'nom',
            translations: [
              {lang_code: 'fr', text: '[EXEMPLE] test audio', is_primary: true},
            ],
          },
        ],
      },
      {
        blob: audioBlob,
        mime_type: 'audio/webm;codecs=opus',
        duration_ms: 2500,
        speaker_name: '[EXEMPLE] locuteur',
        consent_given: true,
        speaker_consent_confirmed: true,
        consent_at: new Date().toISOString(),
        consent_version: SPEAKER_CONSENT_VERSION,
      },
    );

    let entryCreateCalls = 0;
    const firstAttempt = await flushEntryOutbox(
      async (p) => {
        entryCreateCalls += 1;
        return repo.createEntry(p);
      },
      async () => {
        throw new Error('Perte réseau sur upload audio');
      },
    );

    expect(entryCreateCalls).toBe(1);
    expect(firstAttempt.errorCount).toBe(1);
    expect(firstAttempt.items[0].remoteEntryId).toBeTruthy();
    expect(firstAttempt.items[0].remoteAudioId).toBeNull();
    expect(await removeConfirmedOutboxItem(item.id)).toBe(false);

    // Second essai : l'entrée n'est PAS recréée, seul l'audio est envoyé
    const secondAttempt = await flushEntryOutbox(
      async (p) => {
        entryCreateCalls += 1;
        return repo.createEntry(p);
      },
      (a) => repo.attachAudio(a),
    );

    expect(entryCreateCalls).toBe(1);
    expect(secondAttempt.syncedCount).toBe(1);
    expect(secondAttempt.items[0].status).toBe('synced');
    expect(secondAttempt.items[0].remoteAudioId).toBeTruthy();
    expect(await removeConfirmedOutboxItem(item.id)).toBe(true);
  });
});
