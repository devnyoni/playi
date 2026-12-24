import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Download,
  Heart,
  Volume2,
  VolumeX,
  Loader2,
} from 'lucide-react';
import type { Language, Track } from '../types';
import { TRANSLATIONS } from '../lib/i18n';
import { Artwork } from './Artwork';

interface PlayerBarProps {
  track: Track | null;
  lang: Language;
  isPlaying: boolean;
  isSaved: boolean;
  isDownloading: boolean;
  onTogglePlay: () => void;
  onDownload: (track: Track) => void;
  onToggleSave: (track: Track) => void;
  onPlaybackError: (msg: string) => void;
  onEnded: () => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function PlayerBar({
  track,
  lang,
  isPlaying,
  isSaved,
  isDownloading,
  onTogglePlay,
  onDownload,
  onToggleSave,
  onPlaybackError,
  onEnded,
}: PlayerBarProps) {
  const t = TRANSLATIONS[lang];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [buffering, setBuffering] = useState(false);

  const streamSrc =
    track?.token && track.audioAvailable !== false
      ? `/api/music/stream/${encodeURIComponent(track.token)}`
      : '';

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !streamSrc) return;
    setCurrentTime(0);
    setDuration(0);
    setBuffering(true);
    audio.load();
    if (isPlaying) {
      audio.play().catch(() => {
        setBuffering(false);
      });
    }
  }, [streamSrc]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !streamSrc) return;
    if (isPlaying) {
      audio.play().catch(() => {
        setBuffering(false);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, streamSrc]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  if (!track || !streamSrc) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#111114]/95 backdrop-blur-md"
      role="region"
      aria-label="Kicheza muziki cha nyoni-play"
    >
      <audio
        ref={audioRef}
        src={streamSrc}
        preload="metadata"
        onCanPlay={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={onEnded}
        onError={() => {
          setBuffering(false);
          onPlaybackError(
            lang === 'en'
              ? 'Could not play this track right now. Try searching again.'
              : 'Imeshindikana kucheza wimbo huu kwa sasa. Jaribu kuutafuta tena.'
          );
        }}
      />

      <div className="mx-auto flex h-[64px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:h-[74px] sm:gap-6 sm:px-6">
        {/* Track info */}
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:max-w-[300px]">
          <Artwork
            src={track.thumbnail}
            alt={track.title}
            className="h-10 w-10 shrink-0 rounded-md sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#F4F3EF]">{track.title}</p>
            <p className="truncate text-xs text-[#A1A1AA]">{track.artist}</p>
          </div>
        </div>

        {/* Center playback controls */}
        <div className="flex items-center gap-2 sm:flex-1 sm:max-w-xl sm:flex-col sm:gap-1.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? t.pause : t.playNow}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5A03D] text-[#1A140A] transition-transform hover:scale-105 hover:bg-[#F0B95B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
            >
              {buffering && isPlaying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] fill-current" />
              )}
            </button>
          </div>

          <div className="hidden w-full items-center gap-2.5 sm:flex">
            <span className="w-10 text-right font-mono text-[11px] text-[#A1A1AA] tabular-nums">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={Math.min(currentTime, duration || 100)}
              aria-label="Sogeza wimbo"
              onChange={(e) => {
                const next = Number(e.target.value);
                if (audioRef.current) {
                  audioRef.current.currentTime = next;
                }
                setCurrentTime(next);
              }}
              style={{
                background: `linear-gradient(to right, #E5A03D ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
              }}
              className="nyoni-range h-1 flex-1 rounded-full"
            />
            <span className="w-10 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
              {duration > 0 ? formatSeconds(duration) : track.duration}
            </span>
          </div>
        </div>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(track)}
            aria-label={isSaved ? 'Ondoa kwenye maktaba' : 'Hifadhi kwenye maktaba'}
            className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D] ${
              isSaved
                ? 'text-[#E5A03D] hover:bg-[#E5A03D]/10'
                : 'text-[#A1A1AA] hover:bg-white/5 hover:text-[#F4F3EF]'
            }`}
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onDownload(track)}
            disabled={isDownloading}
            aria-label={t.downloadMp3}
            className="flex h-10 items-center justify-center gap-2 rounded-lg bg-white/10 px-3 text-xs font-medium text-[#F4F3EF] transition-colors hover:bg-white/15 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03D]"
          >
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span className="hidden md:inline">{t.downloadMp3}</span>
          </button>

          <div className="hidden items-center gap-2 pl-2 lg:flex">
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Washa sauti' : 'Zima sauti'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/5 hover:text-[#F4F3EF]"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Kiasi cha sauti"
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              style={{
                background: `linear-gradient(to right, #F4F3EF ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,0.16) ${(muted ? 0 : volume) * 100}%)`,
              }}
              className="nyoni-range h-1 w-20 rounded-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
