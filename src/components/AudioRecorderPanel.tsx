import {Mic, RotateCcw, Square, Trash2, Upload} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Button} from '@/src/components/ui/button';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import {
  SPEAKER_CONSENT_VERSION,
  detectSupportedAudioMimeType,
  formatBytesKB,
  formatDurationMs,
  readAudioFileDurationMs,
  validateClientAudioSelection,
} from '@/src/lib/audio/recorder';
import {useI18n} from '@/src/i18n';
import {MAX_AUDIO_DURATION_MS} from '@/src/lib/lexicon/validation';
import type {PendingAudioAttachment} from '@/src/lib/offline/outbox';

interface AudioRecorderPanelProps {
  value: PendingAudioAttachment | null;
  onChange: (next: PendingAudioAttachment | null) => void;
  onHasUnconsentedClipChange?: (hasUnconsentedClip: boolean) => void;
  /** Incrémenté par le parent pour réinitialiser le panneau après enregistrement de l'entrée */
  resetToken?: number;
  allowDirectPublish?: boolean;
  mode?: 'default' | 'simple';
  hintText?: string;
  hideSpeakerName?: boolean;
}

export function AudioRecorderPanel({
  value,
  onChange,
  onHasUnconsentedClipChange,
  resetToken = 0,
  allowDirectPublish = false,
  mode = 'default',
  hintText,
  hideSpeakerName = false,
}: AudioRecorderPanelProps) {
  const {t} = useI18n();
  const isSimple = mode === 'simple';
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [capturedClip, setCapturedClip] = useState<{
    blob: Blob;
    mimeType: string;
    durationMs: number;
    previewUrl: string;
  } | null>(null);
  const [speakerName, setSpeakerName] = useState('');
  const [speakerConsent, setSpeakerConsent] = useState(false);
  const [publishDirectly, setPublishDirectly] = useState(allowDirectPublish);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopTracks = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const clearClip = useCallback(() => {
    setCapturedClip((prev) => {
      if (prev?.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
    setElapsedMs(0);
    setErrorMsg(null);
    onChange(null);
  }, [onChange]);

  // Réinitialisation propre quand le formulaire parent passe à l'entrée suivante
  useEffect(() => {
    if (resetToken > 0) {
      stopTracks();
      setRecording(false);
      setSpeakerName('');
      setSpeakerConsent(false);
      clearClip();
    }
  }, [resetToken, stopTracks, clearClip]);

  useEffect(() => {
    return () => {
      stopTracks();
    };
  }, [stopTracks]);

  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    onHasUnconsentedClipChange?.(Boolean(capturedClip && !speakerConsent));
  }, [capturedClip, speakerConsent, onHasUnconsentedClipChange]);

  // Synchronise la pièce jointe dès que clip + consentement locuteur sont réunis
  useEffect(() => {
    if (!capturedClip || !speakerConsent) {
      if (valueRef.current !== null) {
        onChange(null);
      }
      return;
    }

    onChange({
      blob: capturedClip.blob,
      mime_type: capturedClip.mimeType,
      duration_ms: capturedClip.durationMs,
      speaker_name: speakerName.trim() || null,
      consent_given: true,
      speaker_consent_confirmed: true,
      consent_at: new Date().toISOString(),
      consent_version: SPEAKER_CONSENT_VERSION,
      publish_directly: allowDirectPublish ? publishDirectly : false,
    });
  }, [
    allowDirectPublish,
    capturedClip,
    onChange,
    publishDirectly,
    speakerConsent,
    speakerName,
  ]);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    setRecording(false);
    stopTracks();
  }, [stopTracks]);

  const startRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMsg(
        'Le microphone n’est pas disponible dans ce navigateur. Utilisez l’import de fichier ci-dessous.',
      );
      return;
    }

    const mime = detectSupportedAudioMimeType();
    if (!mime) {
      setErrorMsg(
        'Aucun format d’enregistrement supporté par ce navigateur. Importez un fichier audio.',
      );
      return;
    }

    clearClip();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        audioBitsPerSecond: 48000,
      });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const measuredMs = Math.min(
          MAX_AUDIO_DURATION_MS,
          Math.max(200, Date.now() - startedAtRef.current),
        );
        const blob = new Blob(chunksRef.current, {type: mime});
        const validationErr = validateClientAudioSelection(
          blob,
          measuredMs,
          mime,
        );
        if (validationErr) {
          setErrorMsg(validationErr);
          return;
        }
        const previewUrl = URL.createObjectURL(blob);
        setCapturedClip({
          blob,
          mimeType: mime,
          durationMs: measuredMs,
          previewUrl,
        });
      };

      recorder.start(250);
      setRecording(true);
      setElapsedMs(0);

      timerRef.current = window.setInterval(() => {
        const currentElapsed = Date.now() - startedAtRef.current;
        setElapsedMs(currentElapsed);
        if (currentElapsed >= MAX_AUDIO_DURATION_MS) {
          stopRecording();
        }
      }, 150);
    } catch {
      stopTracks();
      setRecording(false);
      setErrorMsg(
        'Autorisation micro refusée ou indisponible. Vous pouvez importer un fichier audio.',
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const mime = file.type || 'audio/webm';
    const durationMs = await readAudioFileDurationMs(file);
    const validationErr = validateClientAudioSelection(file, durationMs, mime);
    if (validationErr) {
      setErrorMsg(validationErr);
      e.target.value = '';
      return;
    }

    clearClip();
    const previewUrl = URL.createObjectURL(file);
    setCapturedClip({
      blob: file,
      mimeType: mime,
      durationMs,
      previewUrl,
    });
  };

  if (isSimple) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">
            {hintText ?? t.contribute.voiceOptionalHint}
          </p>
          {(recording || capturedClip) && (
            <div
              className="rounded-md border border-border bg-background px-3 py-1 text-xs font-medium text-foreground tabular-nums"
              aria-live="polite"
            >
              {formatDurationMs(
                recording ? elapsedMs : capturedClip?.durationMs ?? 0,
              )}{' '}
              / 00:30
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-col items-center justify-center gap-2 py-2 text-center">
            {!recording ? (
              <button
                type="button"
                data-testid="voice-record-circle-btn"
                aria-label={
                  capturedClip
                    ? t.contribute.voiceRetryButton
                    : t.contribute.voiceButton
                }
                onClick={() => void startRecording()}
                className={`flex h-16 w-16 min-h-[64px] min-w-[64px] items-center justify-center rounded-full shadow-sm transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  capturedClip
                    ? 'border-2 border-primary bg-background text-primary hover:bg-muted'
                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                }`}
              >
                <Mic className="h-7 w-7" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="voice-stop-circle-btn"
                aria-label={t.contribute.voiceStopButton}
                onClick={stopRecording}
                className="flex h-16 w-16 min-h-[64px] min-w-[64px] items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Square className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
            <span className="text-sm font-semibold text-foreground">
              {recording
                ? t.contribute.voiceStopButton
                : capturedClip
                  ? t.contribute.voiceRetryButton
                  : t.contribute.voiceButton}
            </span>
          </div>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            {t.contribute.voiceConsentSummary}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={recording}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{t.contribute.voiceImportButton}</span>
            </Button>
            {capturedClip && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t.contribute.deleteAudioAria}
                onClick={clearClip}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.contribute.deleteAudio}</span>
              </Button>
            )}
          </div>
        </div>

        {capturedClip && (
          <div className="space-y-3 border-t border-border pt-3">
            <audio
              controls
              src={capturedClip.previewUrl}
              className="w-full"
              preload="metadata"
            />

            {!hideSpeakerName && (
              <div className="space-y-1.5">
                <Label htmlFor="audio-speaker-name">
                  {t.contribute.voiceSpeakerLabel}
                </Label>
                <Input
                  id="audio-speaker-name"
                  value={speakerName}
                  onChange={(e) => setSpeakerName(e.target.value)}
                  className="min-h-[44px]"
                />
              </div>
            )}

            <label className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={speakerConsent}
                onChange={(e) => setSpeakerConsent(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <span>{t.contribute.voiceConsentCheckbox}</span>
            </label>

            {!speakerConsent && (
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                {t.contribute.voiceConsentReminder}
              </p>
            )}
          </div>
        )}

        {errorMsg && (
          <p className="text-sm text-destructive" role="alert">
            {errorMsg}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">
            Prononciation audio (optionnel)
          </p>
          <p className="text-xs text-muted-foreground">
            Audio compressé · 30 s max · 1 Mo max
          </p>
        </div>
        <div
          className="rounded-md border border-border bg-card px-3 py-1 text-xs font-medium text-foreground tabular-nums"
          aria-live="polite"
        >
          {formatDurationMs(recording ? elapsedMs : capturedClip?.durationMs ?? 0)}{' '}
          / 00:30
        </div>
      </div>

      {/* Boutons d'enregistrement ou d'import fichier */}
      <div className="flex flex-wrap items-center gap-2">
        {!recording ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void startRecording()}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>{capturedClip ? 'Ré-enregistrer' : 'Enregistrer'}</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="destructive"
            onClick={stopRecording}
          >
            <Square className="h-4 w-4" aria-hidden="true" />
            <span>Arrêter</span>
          </Button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <Button
          type="button"
          variant="ghost"
          onClick={() => fileInputRef.current?.click()}
          disabled={recording}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Importer un fichier</span>
        </Button>

        {capturedClip && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Supprimer l’audio"
            onClick={clearClip}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {capturedClip && (
        <div className="space-y-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Format : {capturedClip.mimeType} · Taille :{' '}
              <strong className="text-foreground tabular-nums">
                {formatBytesKB(capturedClip.blob.size)}
              </strong>{' '}
              / 1 024 Ko
            </span>
            <button
              type="button"
              onClick={() => void startRecording()}
              className="inline-flex items-center gap-1 text-foreground hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Refaire</span>
            </button>
          </div>

          <audio
            controls
            src={capturedClip.previewUrl}
            className="w-full"
            preload="metadata"
          />

          <div className="space-y-1.5">
            <Label htmlFor="audio-speaker-name">
              Nom du locuteur (optionnel)
            </Label>
            <Input
              id="audio-speaker-name"
              value={speakerName}
              onChange={(e) => setSpeakerName(e.target.value)}
              placeholder="Locuteur enregistré"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={speakerConsent}
              onChange={(e) => setSpeakerConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            />
            <span>
              <strong>Consentement du locuteur obligatoire :</strong> je confirme
              que le locuteur enregistré (moi-même ou la personne nommée
              ci-dessus) a donné son consentement libre et éclairé pour la
              publication de cet enregistrement vocal sous la licence du projet (
              {SPEAKER_CONSENT_VERSION}).
            </span>
          </label>

          {!speakerConsent && (
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Cochez le consentement du locuteur pour joindre cet audio à
              l’entrée.
            </p>
          )}

          {allowDirectPublish && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={publishDirectly}
                onChange={(e) => setPublishDirectly(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Publier directement dans le bucket public validé</span>
            </label>
          )}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-destructive" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
