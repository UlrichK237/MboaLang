import {
  ALLOWED_AUDIO_MIME_TYPES,
  MAX_AUDIO_DURATION_MS,
  MAX_AUDIO_SIZE_BYTES,
} from '@/src/lib/lexicon/validation';

export const SPEAKER_CONSENT_VERSION = 'v1.0-speaker-consent';

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

export function detectSupportedAudioMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  for (const mime of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

export function formatDurationMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytesKB(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} Ko`;
}

export function validateClientAudioSelection(
  blob: Blob,
  durationMs: number,
  mimeType: string,
): string | null {
  if (blob.size <= 0) {
    return 'L’enregistrement audio est vide.';
  }
  if (blob.size > MAX_AUDIO_SIZE_BYTES) {
    return `Le fichier dépasse la limite de 1 Mo (${formatBytesKB(blob.size)} / 1 024 Ko).`;
  }
  if (durationMs <= 0) {
    return 'La durée mesurée de l’audio est invalide.';
  }
  if (durationMs > MAX_AUDIO_DURATION_MS) {
    return 'La durée dépasse la limite maximale de 30 secondes.';
  }
  const normalized = mimeType.toLowerCase();
  const isAllowed = ALLOWED_AUDIO_MIME_TYPES.some(
    (allowed) => allowed === normalized || normalized.startsWith(`${allowed};`),
  );
  if (!isAllowed) {
    return `Format audio non pris en charge (${mimeType}).`;
  }
  return null;
}

export async function readAudioFileDurationMs(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(1000);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(1000);
    }, 3000);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration)
        ? Math.round(audio.duration * 1000)
        : 1000;
      cleanup();
      resolve(Math.max(100, dur));
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(1000);
    };
    audio.src = objectUrl;
  });
}
