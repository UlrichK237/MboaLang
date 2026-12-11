import {
  MAX_AUDIO_DURATION_MS,
  MAX_AUDIO_SIZE_BYTES,
  audioUploadMetadataSchema,
} from '../src/lib/lexicon/validation';
import {assertNoExampleDataInProduction} from '../src/lib/lexicon/unicode';

export const CONSENT_VERSION = 'v1.0-speaker-consent';

/**
 * Vérifie les octets magiques réels du fichier audio pour empêcher l'envoi de fichiers travestis.
 */
export function hasValidAudioMagicBytes(
  buffer: Uint8Array,
  declaredMime: string,
): boolean {
  if (buffer.length < 4) return false;
  const baseMime = declaredMime.split(';')[0].trim().toLowerCase();

  // WebM / Matroska (EBML header: 1A 45 DF A3)
  if (baseMime === 'audio/webm') {
    return (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }

  // Ogg / Opus ("OggS")
  if (baseMime === 'audio/ogg') {
    return (
      buffer[0] === 0x4f &&
      buffer[1] === 0x67 &&
      buffer[2] === 0x67 &&
      buffer[3] === 0x53
    );
  }

  // MP4 / M4A ("ftyp" aux octets 4..7)
  if (baseMime === 'audio/mp4') {
    if (buffer.length < 8) return false;
    return (
      buffer[4] === 0x66 &&
      buffer[5] === 0x74 &&
      buffer[6] === 0x79 &&
      buffer[7] === 0x70
    );
  }

  // MP3 ("ID3" ou frame sync 0xFF 0xE0..0xFF)
  if (baseMime === 'audio/mpeg') {
    const isId3 =
      buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33;
    const isFrameSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
    return isId3 || isFrameSync;
  }

  return false;
}

export function validateAudioUploadPayload(
  rawMeta: unknown,
  audioBuffer: Uint8Array,
) {
  if (audioBuffer.byteLength === 0) {
    throw new Error('Le fichier audio est vide.');
  }
  if (audioBuffer.byteLength > MAX_AUDIO_SIZE_BYTES) {
    throw new Error(
      `Fichier audio trop volumineux (${audioBuffer.byteLength} octets). Plafond strict : 1 Mo (${MAX_AUDIO_SIZE_BYTES} octets).`,
    );
  }

  const parsed = audioUploadMetadataSchema.parse(rawMeta);
  assertNoExampleDataInProduction(parsed, 'supabase');

  if (parsed.file_size_bytes !== audioBuffer.byteLength) {
    throw new Error('La taille déclarée ne correspond pas au fichier reçu.');
  }
  if (parsed.duration_ms > MAX_AUDIO_DURATION_MS) {
    throw new Error('Durée audio supérieure au plafond de 30 secondes.');
  }
  if (!hasValidAudioMagicBytes(audioBuffer, parsed.mime_type)) {
    throw new Error(
      'Signature binaire du fichier incompatible avec le type MIME audio déclaré.',
    );
  }

  return parsed;
}

export function extensionForMime(mimeType: string): string {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  if (base === 'audio/webm') return 'webm';
  if (base === 'audio/ogg') return 'ogg';
  if (base === 'audio/mp4') return 'm4a';
  if (base === 'audio/mpeg') return 'mp3';
  return 'bin';
}
