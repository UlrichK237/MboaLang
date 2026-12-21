import {Pause, Play, Repeat, RotateCcw, Volume2} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {Button} from '@/src/components/ui/button';
import {formatBytesKB, formatDurationMs} from '@/src/lib/audio/recorder';
import type {AudioRecording} from '@/src/lib/lexicon/types';
import {cn} from '@/src/lib/utils';

interface TranscriptionAudioPlayerProps {
  audio: AudioRecording;
  playUrl?: string;
  loadingUrl?: boolean;
  onRequestUrl: (audio: AudioRecording) => void;
  isFr: boolean;
}

export function TranscriptionAudioPlayer({
  audio,
  playUrl,
  loadingUrl = false,
  onRequestUrl,
  isFr,
}: TranscriptionAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.75>(1);
  const [isLooping, setIsLooping] = useState(false);
  const requestedForIdRef = useRef<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    if (!playUrl && !loadingUrl && requestedForIdRef.current !== audio.id) {
      requestedForIdRef.current = audio.id;
      onRequestUrl(audio);
    }
  }, [audio, loadingUrl, onRequestUrl, playUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate, playUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.loop = isLooping;
  }, [isLooping, playUrl]);

  const safePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    el.loop = isLooping;
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    void safePlay();
  };

  const handleReplay = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    void safePlay();
  };

  return (
    <div
      data-testid="transcribe-audio-player"
      className="space-y-3 rounded-xl border border-border bg-muted/25 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>{isFr ? 'Enregistrement vocal' : 'Voice recording'}</span>
        </span>
        <span className="tabular-nums">
          {formatDurationMs(audio.duration_ms)} ·{' '}
          {formatBytesKB(audio.file_size_bytes)} ·{' '}
          {audio.speaker_name ?? (isFr ? 'Locuteur' : 'Speaker')}
        </span>
      </div>

      {playUrl ? (
        <>
          <audio
            ref={audioRef}
            src={playUrl}
            loop={isLooping}
            preload="metadata"
            controls
            onLoadedMetadata={() => {
              if (audioRef.current) {
                audioRef.current.playbackRate = playbackRate;
                audioRef.current.loop = isLooping;
              }
            }}
            onPlay={() => {
              if (audioRef.current) {
                audioRef.current.playbackRate = playbackRate;
              }
              setIsPlaying(true);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            className="w-full"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              data-testid="transcribe-play-btn"
              aria-pressed={isPlaying}
              onClick={handleTogglePlay}
              className="min-h-[44px]"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isPlaying
                  ? isFr
                    ? 'Pause'
                    : 'Pause'
                  : isFr
                    ? 'Lecture'
                    : 'Play'}
              </span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={playbackRate === 1 ? 'secondary' : 'outline'}
              data-testid="transcribe-speed-1x"
              aria-pressed={playbackRate === 1}
              onClick={() => setPlaybackRate(1)}
              className="min-h-[44px] tabular-nums"
            >
              1x
            </Button>

            <Button
              type="button"
              size="sm"
              variant={playbackRate === 0.75 ? 'secondary' : 'outline'}
              data-testid="transcribe-speed-075x"
              aria-pressed={playbackRate === 0.75}
              onClick={() => setPlaybackRate(0.75)}
              className="min-h-[44px] tabular-nums"
            >
              0,75x
            </Button>

            <Button
              type="button"
              size="sm"
              variant={isLooping ? 'secondary' : 'outline'}
              data-testid="transcribe-loop-btn"
              aria-pressed={isLooping}
              onClick={() => setIsLooping((prev) => !prev)}
              className={cn('min-h-[44px]', isLooping && 'ring-1 ring-primary')}
            >
              <Repeat className="h-4 w-4" aria-hidden="true" />
              <span>{isFr ? 'Boucle' : 'Loop'}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="transcribe-replay-btn"
              onClick={handleReplay}
              className="min-h-[44px]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{isFr ? 'Réécouter' : 'Replay'}</span>
            </Button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {loadingUrl
              ? isFr
                ? 'Chargement du flux audio…'
                : 'Loading audio stream…'
              : isFr
                ? 'Flux audio prêt à charger.'
                : 'Audio stream ready to load.'}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loadingUrl}
            onClick={() => onRequestUrl(audio)}
            className="min-h-[44px]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>{isFr ? 'Charger l’audio' : 'Load audio'}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
