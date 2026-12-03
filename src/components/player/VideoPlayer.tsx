import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type Hls from 'hls.js';
import { AlertTriangle, Loader2, Play, Pause, Volume2, VolumeX, Maximize2, Minimize2, SkipBack, SkipForward } from 'lucide-react';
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

type PlayerStatus = 'loading' | 'ready' | 'error';

const SAVE_INTERVAL_SECONDS = 10;
const MIN_SAVED_POSITION_SECONDS = 1;
const COMPLETE_RATIO = 0.95;
const PLAYBACK_ERROR = 'This Video Could Not Be Played. The Link May Be Offline, Or The Host May Not Allow Playback In A Browser.';

function formatPlayerTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}` : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function VideoPlayer({
  src, title, subtitleUrl, startAt = 0, poster, isLive = false,
  autoPlay = false, muted = false, showControls = true, showMuteToggle = true, onMutedChange, layout = 'landscape', onProgress, onPlaybackStateChange, pausePresenceTitleId, showPausePresence = false, analyticsTitleId,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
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
  const [volume, setVolume] = useState(0.85);
  const lastAudibleVolumeRef = useRef(0.85);
  const [isMuted, setIsMuted] = useState(muted);
  const [isPlaying, setIsPlaying] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [currentTime, setCurrentTime] = useState(startAt);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { onPlaybackStateChangeRef.current = onPlaybackStateChange; }, [onPlaybackStateChange]);
  useEffect(() => { startAtRef.current = startAt; }, [startAt]);
  useEffect(() => {
    const video = videoRef.current;
    const nextMuted = muted || video?.volume === 0;
    setIsMuted(nextMuted);
    if (video) video.muted = nextMuted;
  }, [muted, src]);

  function seekTo(value: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    video.currentTime = Math.min(video.duration, Math.max(0, value));
    setCurrentTime(video.currentTime);
  }

  function skipBy(seconds: number) {
    const video = videoRef.current;
    if (video) seekTo(video.currentTime + seconds);
  }

  async function toggleFullscreen() {
    const target = stageRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      // Fullscreen is optional on browsers that do not expose the API.
    }
  }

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

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if ([' ', 'k'].includes(event.key)) { event.preventDefault(); togglePlayback(); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); skipBy(-10); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); skipBy(10); }
      else if (event.key.toLowerCase() === 'f') { event.preventDefault(); void toggleFullscreen(); }
      else if (event.key.toLowerCase() === 'm') { event.preventDefault(); toggleMute(); }
    };
    stage.addEventListener('keydown', handleKeyDown);
    return () => stage.removeEventListener('keydown', handleKeyDown);
  });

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
        hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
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

  return (
    <div className={`cinema-video-player group/cinema-player mx-auto w-full overflow-hidden bg-black ${layout === 'portrait' ? 'h-full rounded-none' : 'rounded-2xl border border-white/10 shadow-[0_28px_90px_rgba(0,0,0,.62)]'}`}>
      <div
        ref={stageRef}
        tabIndex={0}
        aria-busy={status === "loading"}
        aria-label={`${title} video player`}
        className={`cinema-video-stage relative mx-auto overflow-hidden bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${layout === 'portrait' || isFullscreen ? 'h-full min-h-0 w-full max-w-full' : 'aspect-video w-full'}`}
      >
        <video
          ref={videoRef}
          className={`h-full w-full bg-black object-contain ${showControls ? 'cursor-pointer' : ''}`}
          onClick={showControls ? togglePlayback : undefined}
          controls={false}
          playsInline
          autoPlay={autoPlay}
          onPlay={() => { setIsPlaying(true); playRequestedRef.current = true; hlsRef.current?.startLoad(); onPlaybackStateChangeRef.current?.('playing'); if (!analyticsStartedRef.current) { analyticsStartedRef.current = true; void reportMarketplacePlaybackEvent('playback_start'); } }}
          muted={isMuted}
          preload={autoPlay ? 'auto' : 'metadata'}
          poster={poster || undefined}
          aria-label={title}
          crossOrigin={subtitleUrl ? 'anonymous' : undefined}
          onLoadedMetadata={(event) => { handleLoadedMetadata(event); setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0); setCurrentTime(event.currentTarget.currentTime); }}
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
          onTimeUpdate={(event) => { setCurrentTime(event.currentTarget.currentTime); if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration); handleTimeUpdate(event); }}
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

        {showControls && !isPlaying && status === 'ready' && (
          <div className="pointer-events-none absolute inset-0 opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover/cinema-player:opacity-100 sm:group-focus-within/cinema-player:opacity-100">
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
            <button type="button" onClick={togglePlayback} aria-label={isPlaying ? 'Pause video' : 'Play video'} className="pointer-events-auto absolute left-1/2 top-1/2 grid h-[68px] w-[68px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/35 bg-black/35 text-white shadow-[0_12px_55px_rgba(0,0,0,.55)] backdrop-blur-xl transition duration-300 hover:scale-110 hover:border-white/70 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90 sm:h-[82px] sm:w-[82px]">
              <Play className="ml-1 h-7 w-7 fill-current sm:h-8 sm:w-8" />
            </button>
            <span className="absolute bottom-6 left-6 select-none text-[9px] font-black uppercase tracking-[.28em] text-white/70">CINEMA</span>
          </div>
        )}

        {showControls && status !== 'error' && (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/80 to-transparent px-3 pb-3 pt-16 text-white sm:px-5 sm:pb-4">
            <div className="mb-2 flex items-center gap-3">
              <span className="min-w-[42px] text-[11px] tabular-nums text-white/85">{formatPlayerTime(currentTime)}</span>
              <input
                aria-label="Seek video"
                type="range"
                min={0}
                max={Math.max(duration, 0.1)}
                step={0.1}
                value={Math.min(currentTime, duration || currentTime)}
                disabled={!duration || isLive}
                onChange={(event) => seekTo(Number(event.target.value))}
                className="h-1.5 min-w-0 flex-1 cursor-pointer accent-cinema-300 disabled:cursor-not-allowed disabled:opacity-40"
              />
              <span className="min-w-[42px] text-right text-[11px] tabular-nums text-white/75">{isLive ? 'LIVE' : formatPlayerTime(duration)}</span>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <button type="button" onClick={togglePlayback} aria-label={isPlaying ? 'Pause' : 'Play'} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-300">
                {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
              </button>
              {!isLive && <>
                <button type="button" onClick={() => skipBy(-10)} aria-label="Back 10 seconds" className="grid h-9 w-9 place-items-center rounded-full text-white/90 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-300"><SkipBack className="h-4 w-4" /><span className="sr-only">10 seconds</span></button>
                <button type="button" onClick={() => skipBy(10)} aria-label="Forward 10 seconds" className="grid h-9 w-9 place-items-center rounded-full text-white/90 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-300"><SkipForward className="h-4 w-4" /></button>
              </>}
              {showMuteToggle && (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={toggleMute} aria-label={isMuted ? 'Unmute' : 'Mute'} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-300">
                    {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <input aria-label="Volume" type="range" min={0} max={1} step={0.05} value={isMuted ? 0 : volume} onChange={(event) => {
                    const next = Number(event.target.value);
                    const video = videoRef.current;
                    if (!video) return;
                    video.volume = next;
                    video.muted = next === 0;
                    setVolume(next);
                    setIsMuted(next === 0);
                    if (next > 0) lastAudibleVolumeRef.current = next;
                    onMutedChange?.(next === 0);
                  }} className="hidden w-20 cursor-pointer accent-cinema-300 sm:block" />
                </div>
              )}
              <span className="min-w-0 flex-1 truncate pl-1 text-[10px] font-semibold tracking-wide text-white/65 sm:text-xs">{title}</span>
              {!isLive && (
                <select aria-label="Playback speed" value={playbackRate} onChange={(event) => {
                  const next = Number(event.target.value);
                  if (videoRef.current) videoRef.current.playbackRate = next;
                  setPlaybackRate(next);
                }} className="h-8 rounded-md border border-white/15 bg-black/70 px-1.5 text-[10px] text-white outline-none focus:border-cinema-300 sm:px-2 sm:text-xs">
                  {[0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => <option key={rate} value={rate}>{rate === 1 ? 'Normal' : `${rate}×`}</option>)}
                </select>
              )}
              <button type="button" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cinema-300">
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {showPausePresence && pausePresenceTitleId && status !== 'error' && (
          <div className="pointer-events-none absolute inset-x-4 bottom-20 z-30 flex justify-center">
            <div className="pointer-events-auto w-full max-w-xl">
              <CinemaPresence key={`${pausePresenceTitleId}:pause-overlay`} titleId={pausePresenceTitleId} placement="pause_frame" />
            </div>
          </div>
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


    </div>
  );
}
