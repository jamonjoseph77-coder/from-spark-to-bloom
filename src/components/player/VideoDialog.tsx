import { useState } from 'react';
import { Play } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { CinemaPresence } from '@/components/title/CinemaPresence';
import { ContentEngagement } from '@/components/discover/ContentEngagement';
import { getYouTubeVideoId, isDirectVideoUrl, toEmbedUrl } from '@/lib/media';
import type { VideoSource } from '@/lib/videoSource';

interface VideoDialogProps extends VideoSource {
  onClose: () => void;
  contentKey?: string;
  imageUrl?: string;
  presenceTitleId?: string;
}

export function VideoDialog({ url, label, heading, onClose, contentKey, imageUrl, presenceTitleId }: VideoDialogProps) {
  const direct = isDirectVideoUrl(url);
  const youtubeId = getYouTubeVideoId(url);
  const youtube = Boolean(youtubeId);
  const [youtubeStarted, setYoutubeStarted] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const embedUrl = direct ? null : toEmbedUrl(url, { autoplay: youtube ? youtubeStarted : true });
  const youtubeThumbnail = youtubeId
    ? `https://i.ytimg.com/vi/${youtubeId}/${thumbnailFailed ? 'hqdefault' : 'maxresdefault'}.jpg`
    : null;

  return (
    <Modal label={label} onClose={onClose} wide immersive contained>
      <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#172638_0%,#080e17_48%,#020408_100%)] px-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
        <div className="flex h-full w-full min-h-0 flex-col items-center justify-center">
          <div className="group/theatre relative mx-auto aspect-video w-[min(100vw,calc((100dvh-96px)*1.77778))] max-w-[1600px] shrink-0 sm:w-[min(96vw,1536px,157.1dvh)] overflow-hidden bg-black shadow-[0_28px_90px_rgba(0,0,0,.72)] ring-1 ring-white/[.14] sm:w-[min(96vw,177.78dvh)] sm:rounded-2xl">
            {direct && <VideoPlayer src={url} title={label} autoPlay layout="landscape" />}
            {youtube && !youtubeStarted && youtubeThumbnail && (
              <button
                type="button"
                onClick={() => setYoutubeStarted(true)}
                aria-label={`Play ${heading || label}`}
                className="absolute inset-0 z-10 block h-full w-full overflow-hidden bg-[#070b12] text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-emerald-300"
              >
                <img
                  src={youtubeThumbnail}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover/theatre:scale-[1.025]"
                  onError={() => { if (!thumbnailFailed) setThumbnailFailed(true); }}
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/5 to-black/20 transition-colors group-hover/theatre:from-black/75" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="grid h-[76px] w-[76px] place-items-center rounded-full border border-white/45 bg-black/45 text-white shadow-[0_12px_55px_rgba(0,0,0,.6)] backdrop-blur-xl transition duration-300 group-hover/theatre:scale-110 group-hover/theatre:border-white/75 group-hover/theatre:bg-black/65 sm:h-[92px] sm:w-[92px]">
                    <Play className="ml-1 h-8 w-8 fill-current sm:h-10 sm:w-10" />
                  </span>
                </span>
                <span className="absolute bottom-5 left-5 rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.22em] text-white/90 backdrop-blur-md sm:bottom-7 sm:left-7">
                  Cinema · Play story
                </span>
              </button>
            )}
            {youtube && youtubeStarted && embedUrl && (
              <iframe
                src={embedUrl}
                loading="eager"
                title={label}
                className="absolute inset-0 h-full w-full border-0 bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
            {!direct && !youtube && embedUrl && (
              <iframe
                src={embedUrl}
                loading="eager"
                title={label}
                className="absolute inset-0 h-full w-full border-0 bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
            {!direct && !embedUrl && !youtube && (
              <div className="flex h-full w-full items-center justify-center bg-[#080e17] p-6 text-center">
                <p className="max-w-md text-sm text-slate-300">
                  This video link cannot be played here. Ask an administrator to use a direct video link or a YouTube or Vimeo link.
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 hidden w-full max-w-6xl shrink-0 flex-wrap items-center justify-between gap-3 overflow-hidden px-4 pb-2 pt-1 sm:mt-4 sm:flex sm:px-7">
            <div className="min-w-0">
              <p className="mb-1 text-[9px] font-bold uppercase tracking-[.24em] text-emerald-200/75">Now showing on Cinema</p>
              <h2 className="truncate text-lg font-semibold tracking-tight text-white sm:text-2xl">{heading || label}</h2>
              <p className="mt-1 text-xs text-slate-300/80">{direct ? 'Cinema player' : youtube ? 'Official video source' : 'External video source'}</p>
            </div>
            {presenceTitleId && <div className="w-full sm:w-auto sm:max-w-sm"><CinemaPresence key={`${presenceTitleId}:trailer`} titleId={presenceTitleId} placement="trailer_header" /></div>}
          </div>

          {contentKey && (
            <div className="hidden w-full max-w-6xl border-t border-white/10 px-4 pt-4 sm:block sm:px-7">
              <ContentEngagement contentKey={contentKey} title={heading || label} href={window.location.href} imageUrl={imageUrl} />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
