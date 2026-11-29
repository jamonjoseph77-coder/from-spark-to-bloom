import { useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';
import type Hls from 'hls.js';
import { AlertTriangle, Loader2, Pause, Play, Radio, Volume2, VolumeX } from 'lucide-react';
import { isHlsUrl } from '@/lib/media';
import { CinemaPresence } from '@/components/title/CinemaPresence';

export interface PlaybackProgress {
  position: number;
  duration: number;
  completed: boolean;
}

interface VideoPlayerProps {
  src: string;
  title: string;
  subtitleUrl?: string;
  startAt?: number;
  poster?: string;
  isLive?: boolean;
  autoPlay?: boolean;
  muted?: boolean;
  showControls?: boolean;
  showMuteToggle?: boolean;
  onMutedChange?: (muted: boolean) => void;
  layout?: 'landscape' | 'portrait';
  onProgress?: (progress: PlaybackProgress) => void;
  onPlaybackStateChange?: (state: 'playing' | 'paused' | 'ended') => void;
  pausePresenceTitleId?: string;
  showPausePresence?: boolean;
  analyticsTitleId?: string;
}

interface QualityLevel {
  index: number;
  label: string;
}

type PlayerStatus = 'loading' | 'ready' | 'error';

const SAVE_INTERVAL_SECONDS = 10;
const MIN_SAVED_POSITION_SECONDS = 1;
const COMPLETE_RATIO = 0.95;
const PLAYBACK_ERROR = 'This Video Could Not Be Played. The Link May Be Offline, Or The Host May Not Allow Playback In A Browser.';

export function VideoPlayer({
  src, title, subtitleUrl, startAt = 0, poster, isLive = false,
  autoPlay = false, muted = false, showControls = true, showMuteToggle = false, onMutedChange, layout = 'landscape', onProgress, onPlaybackStateChange, pausePresenceTitleId, showPausePresence = false, analyticsTitleId,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const startAtRef = useRef(startAt);
  const onProgressRef = useRef(onProgress);
  const onPlaybackStateChangeRef = useRef(onPlaybackStateChange);
  const lastSavedRef = useRef(0);
  const playRequestedRef = useRef(false);
  const analyticsStartedRef = useRef(false);
  const analyticsCompletedRef = useRef(false);
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [errorText, setErrorText] = useState(PLAYBACK_ERROR);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [quality, setQuality] = useState(-1);
  const [volume, setVolume] = useState(0.85);
  const lastAudibleVolumeRef = useRef(0.85);
  const [isMuted, setIsMuted] = useState(muted);
  const [isPlaying, setIsPlaying] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { onPlaybackStateChangeRef.current = onPlaybackStateChange; }, [onPlaybackStateChange]);
  useEffect(() => { startAtRef.current = startAt; }, [startAt]);
  useEffect(() => {
    const video = videoRef.current;
    const nextMuted = muted || video?.volume === 0;
    setIsMuted(nextMuted);
    if (video) video.muted = nextMuted;
  }, [muted, src]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      playRequestedRef.current = true;
      hlsRef.current?.startLoad();
      void video.play().catch(() => setStatus('error'));
    } else video.pause();
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    if (nextMuted && video.volume > 0) lastAudibleVolumeRef.current = video.volume;
    video.muted = nextMuted;
    if (!nextMuted && video.volume === 0) {
      const restoreVolume = Math.max(0.05, Math.min(1, lastAudibleVolumeRef.current || 0.85));
      video.volume = restoreVolume;
      setVolume(restoreVolume);
    }
    setIsMuted(nextMuted);
    onMutedChange?.(nextMuted);
    if (!nextMuted && video.paused) void video.play().catch(() => undefined);
  }

  // Never leave a player spinning indefinitely when a provider stalls or blocks playback.
  useEffect(() => {
    if (status !== 'loading') return;
    const timeoutId = window.setTimeout(() => {
      setErrorText('Playback Is Taking Too Long. Check The Video Link Or Your Connection, Then Try Again.');
      setStatus('error');
    }, 18_000);
    return () => window.clearTimeout(timeoutId);
  }, [status, src, retryCount]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setStatus('loading');
    setErrorText(PLAYBACK_ERROR);
    setLevels([]);
    setQuality(-1);
    lastSavedRef.current = 0;
    playRequestedRef.current = false;
    analyticsStartedRef.current = false;
    analyticsCompletedRef.current = false;

    let hls: Hls | null = null;
    let cancelled = false;
    let networkRecoveries = 0;
    let mediaRecoveries = 0;
    const failPlayback = (message = PLAYBACK_ERROR) => {
      if (cancelled) return;
      setErrorText(message);
      setStatus('error');
      hls?.destroy();
      hls = null;
      hlsRef.current = null;
    };

    if (isHlsUrl(src)) {
      void import('hls.js').then(({ default: HlsLib }) => {
        if (cancelled) return;
        if (!HlsLib.isSupported()) {
          if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = src;
            video.load();
          } else {
            failPlayback('This Browser Cannot Play This Live Stream Format.');
          }
          return;
        }
        hls = new HlsLib({
          enableWorker: true,
          autoStartLoad: autoPlay,
          capLevelToPlayerSize: true,
          // Keep mobile memory and data use under control while retaining a short safety buffer.
          maxBufferLength: 12,
          maxMaxBufferLength: 24,
          maxBufferSize: 30 * 1000 * 1000,
          backBufferLength: 10,
          abrEwmaDefaultEstimate: 500_000,
          abrBandWidthFactor: 0.7,
          abrBandWidthUpFactor: 0.5,
          lowLatencyMode: isLive,
          startLevel: -1,
        });
        hlsRef.current = hls;
        hls.on(HlsLib.Events.MANIFEST_PARSED, (_event, data) => {
          if (cancelled) return;
          setLevels(data.levels.map((level, index) => ({
            index,
            label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`,
          })));
          if (autoPlay || playRequestedRef.current) hls?.startLoad();
          setStatus('ready');
        });
        hls.on(HlsLib.Events.ERROR, (_event, data) => {
          if (!data.fatal || cancelled) return;
          if (data.type === HlsLib.ErrorTypes.NETWORK_ERROR && networkRecoveries < 3) {
            networkRecoveries += 1;
            hls?.startLoad();
            return;
          }
          if (data.type === HlsLib.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
            mediaRecoveries += 1;
            hls?.recoverMediaError();
            return;
          }
          failPlayback();
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      }).catch((error: unknown) => {
        if (cancelled) return;
        console.error('Could not load the HLS playback engine', error);
        failPlayback('The Playback Engine Could Not Be Loaded. Please Try Again.');
      });
    } else {
      video.src = src;
      video.load();
    }

    return () => {
      cancelled = true;
      hls?.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, retryCount]);

  async function reportMarketplacePlaybackEvent(eventType: "playback_start" | "playback_complete") {
    if (!analyticsTitleId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(analyticsTitleId)) return;
    try {
      const deviceClass = window.matchMedia("(max-width: 640px)").matches ? "mobile"
        : window.matchMedia("(min-width: 1200px)").matches && /smarttv|tizen|webos|googletv/i.test(navigator.userAgent) ? "tv"
          : /ipad|tablet/i.test(navigator.userAgent) ? "tablet" : "desktop";
      await fetch("/api/marketplace-events", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: crypto.randomUUID(), eventType, titleId: analyticsTitleId,
          occurredAt: new Date().toISOString(), territory: "ZZ", deviceClass,
          appVersion: "1.0.0", consentState: "granted", schemaVersion: 1,
        }),
        keepalive: true,
      });
    } catch {
      // Optional measurement must never interrupt playback.
    }
  }

  function reportProgress(video: HTMLVideoElement, completed: boolean) {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const position = video.currentTime;
    const finished = completed || (duration > 0 && position / duration >= COMPLETE_RATIO);
    if (position < MIN_SAVED_POSITION_SECONDS) return;
    onProgressRef.current?.({ position, duration, completed: finished });
  }

  function handleLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    video.volume = volume;
    if (volume > 0) lastAudibleVolumeRef.current = volume;
    video.muted = isMuted || volume === 0;
    const target = startAtRef.current;
    if (target > 0 && Number.isFinite(video.duration) && target < video.duration - 5) {
      video.currentTime = target;
    }
    setStatus('ready');
  }

  function handleCanPlay(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    setStatus('ready');
    if (autoPlay && video.paused) {
      void video.play().catch(() => {
        // Browser autoplay policies may require the viewer to press Play.
      });
    }
  }

  function handleVideoError(event: SyntheticEvent<HTMLVideoElement>) {
    const mediaError = event.currentTarget.error;
    const message = mediaError?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
      ? 'This Video Format Or Source Is Not Supported By The Browser.'
      : mediaError?.code === MediaError.MEDIA_ERR_NETWORK
        ? 'The Video Could Not Be Reached. Check Your Connection And Try Again.'
        : PLAYBACK_ERROR;
    setErrorText(message);
    setStatus('error');
  }

  function handleTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    if (Math.abs(video.currentTime - lastSavedRef.current) < SAVE_INTERVAL_SECONDS) return;
    lastSavedRef.current = video.currentTime;
    reportProgress(video, false);
  }

  function handleQualityChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = Number(event.target.value);
    setQuality(next);
    if (hlsRef.current) hlsRef.current.currentLevel = next;
  }

  function handleVolumeChange(event: ChangeEvent<HTMLInputElement>) {
    const next = Math.min(1, Math.max(0, Number(event.target.value)));
    setVolume(next);
    if (next > 0) lastAudibleVolumeRef.current = next;
    const video = videoRef.current;
    if (video) {
      video.volume = next;
      if (next > 0 && video.muted) video.muted = false;
      const nextMuted = video.muted || next === 0;
      setIsMuted(nextMuted);
      if (isMuted !== nextMuted) onMutedChange?.(nextMuted);
    }
  }

  const hasQualityMenu = levels.length > 1;

  return (
    <div className={`cinema-video-player group/cinema-player mx-auto w-full overflow-hidden bg-black ${layout === 'portrait' ? 'h-full rounded-none' : 'rounded-2xl'}`}>
      <div aria-busy={status === "loading"} className={`cinema-video-stage relative mx-auto overflow-hidden bg-black ${layout === 'portrait' ? 'h-full min-h-0 w-full max-w-full' : 'aspect-video w-full'}`}>
        <video
          ref={videoRef}
          className="h-full w-full bg-black object-cover"
          controls={false}
          playsInline
          autoPlay={autoPlay}
          onPlay={() => { setIsPlaying(true); playRequestedRef.current = true; hlsRef.current?.startLoad(); onPlaybackStateChangeRef.current?.('playing'); if (!analyticsStartedRef.current) { analyticsStartedRef.current = true; void reportMarketplacePlaybackEvent('playback_start'); } }}
          muted={isMuted}
          preload={autoPlay ? 'auto' : 'metadata'}
          poster={poster || undefined}
          aria-label={title}
          crossOrigin={subtitleUrl ? 'anonymous' : undefined}
          onLoadedMetadata={handleLoadedMetadata}
          onCanPlay={handleCanPlay}
          onCanPlayThrough={() => setStatus('ready')}
          onSeeked={() => setStatus('ready')}
          onPlaying={() => setStatus('ready')}
          onWaiting={(event) => {
            if (!event.currentTarget.paused) setStatus('loading');
          }}
          onStalled={(event) => {
            if (!event.currentTarget.paused) setStatus('loading');
          }}
          onTimeUpdate={handleTimeUpdate}
          onVolumeChange={(event) => {
            const video = event.currentTarget;
            const nextVolume = video.volume;
            const nextMuted = video.muted || nextVolume === 0;
            if (nextVolume > 0) lastAudibleVolumeRef.current = nextVolume;
            if (nextVolume === 0 && !video.muted) video.muted = true;
            setVolume((current) => Math.abs(current - nextVolume) > 0.03 ? nextVolume : current);
            setIsMuted(nextMuted);
            if (isMuted !== nextMuted) onMutedChange?.(nextMuted);
          }}
          onPause={(event) => {
            setStatus('ready');
            reportProgress(event.currentTarget, false);
            setIsPlaying(false);
            onPlaybackStateChangeRef.current?.(event.currentTarget.ended ? 'ended' : 'paused');
          }}
          onEnded={(event) => {
            reportProgress(event.currentTarget, true);
            if (!analyticsCompletedRef.current) { analyticsCompletedRef.current = true; void reportMarketplacePlaybackEvent('playback_complete'); }
            setIsPlaying(false);
            onPlaybackStateChangeRef.current?.('ended');
          }}
          onError={handleVideoError}
        >
          {subtitleUrl && <track kind="subtitles" src={subtitleUrl} srcLang="en" label="Subtitles" />}
        </video>

        {showControls && status !== 'error' && status !== 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-end justify-between p-3 opacity-100 transition-opacity duration-200 sm:p-4 sm:opacity-0 sm:group-hover/cinema-player:opacity-100 sm:group-focus-within/cinema-player:opacity-100">
            <button type="button" onClick={togglePlayback} aria-label={isPlaying ? 'Pause video' : 'Play video'} className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80">
              {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>
            <button type="button" onClick={toggleMute} aria-label={isMuted ? 'Unmute video' : 'Mute video'} aria-pressed={!isMuted} className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/65 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80">
              {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>
        )}

        {showPausePresence && pausePresenceTitleId && status !== 'error' && (
          <div className="pointer-events-none absolute inset-x-4 bottom-20 z-30 flex justify-center">
            <div className="pointer-events-auto w-full max-w-xl">
              <CinemaPresence key={`${pausePresenceTitleId}:pause-overlay`} titleId={pausePresenceTitleId} placement="pause_frame" />
            </div>
          </div>
        )}

        {false && showMuteToggle && status !== 'error' && (
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Turn Sound On' : 'Mute Video'}
            aria-pressed={!isMuted}
            className="absolute right-4 top-20 z-40 grid h-12 w-12 touch-manipulation place-items-center rounded-full border border-white/30 bg-black/80 text-white shadow-[0_8px_28px_rgba(0,0,0,.65)] backdrop-blur-xl transition hover:border-white/55 hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 active:scale-95"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 text-slate-200" />}
            <span className="sr-only">{isMuted ? 'Sound Off' : 'Sound On'}</span>
          </button>
        )}
        {status === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <Loader2 className="h-10 w-10 animate-spin text-cinema-300" aria-label="Loading video" />
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-950/95 p-6">
            <div className="max-w-md text-center">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-400" />
              <p className="mt-4 text-base font-semibold text-white">Playback Unavailable</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{errorText}</p>
              <button type="button" onClick={() => { setStatus('loading'); setRetryCount((count) => count + 1); }} className="mt-4 inline-flex items-center justify-center rounded-full bg-cinema-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-cinema-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-200">Try Again</button>
            </div>
          </div>
        )}
      </div>

      {false && (layout !== 'portrait' && (hasQualityMenu || isLive || status === 'ready')) && (
        <div className="flex flex-wrap items-center gap-3">
          {isLive && <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300"><Radio className="h-3.5 w-3.5" /> Live</span>}
          {status === 'ready' && (
            <label className="flex min-w-0 items-center gap-2 text-sm text-slate-400">
              {volume === 0 ? <VolumeX className="h-4 w-4 shrink-0 text-sky-200" /> : <Volume2 className="h-4 w-4 shrink-0 text-sky-200" />}
              <span className="sr-only">Volume</span>
              <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={volume} onChange={handleVolumeChange} className="h-1.5 w-24 cursor-pointer accent-sky-300" />
              <span className="w-8 text-right text-xs tabular-nums">{Math.round(volume * 100)}%</span>
            </label>
          )}
          {hasQualityMenu && (
            <label className="flex items-center gap-2 text-sm text-slate-400">
              <span className="font-semibold">Quality</span>
              <select value={quality} onChange={handleQualityChange} className="rounded-lg border border-white/15 bg-[#080d16] px-3 py-1.5 text-sm text-slate-100 transition focus:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/10">
                <option value={-1}>Auto</option>
                {levels.map((level) => <option key={level.index} value={level.index}>{level.label}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
