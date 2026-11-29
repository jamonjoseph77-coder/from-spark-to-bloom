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
  const youtube = Boolean(getYouTubeVideoId(url));
  const embedUrl = direct ? null : toEmbedUrl(url, { autoplay: true });

  return (
    <Modal label={label} onClose={onClose} wide immersive contained>
      <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto overscroll-contain bg-[#03060a] pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(64px,env(safe-area-inset-top))]">
        <div className="flex w-full flex-col items-center">
          {/* Keep the 16:9 picture large, centered and fully visible in the available viewport. */}
          <div className="relative mx-auto aspect-video w-[min(100vw,177.78dvh)] max-h-[calc(100dvh-88px)] overflow-hidden bg-black shadow-[0_28px_100px_rgba(0,0,0,.72)] sm:rounded-xl sm:ring-1 sm:ring-white/10">
            {direct && <VideoPlayer src={url} title={label} autoPlay layout="landscape" />}
            {embedUrl && (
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
            {!direct && !embedUrl && (
              <div className="flex h-full w-full items-center justify-center bg-[#080e17] p-6 text-center">
                <p className="max-w-md text-sm text-slate-300">
                  This video link cannot be played here. Ask an administrator to use a direct video link or a YouTube or Vimeo link.
                </p>
              </div>
            )}
          </div>

          <div className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-6">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold tracking-tight text-white sm:text-xl">{heading || label}</h2>
              <p className="mt-1 text-xs text-slate-400">{direct ? 'Cinema Original Player' : youtube ? 'Official YouTube playback' : 'Official external playback'}</p>
            </div>
            {presenceTitleId && <div className="w-full sm:w-auto sm:max-w-sm"><CinemaPresence key={`${presenceTitleId}:trailer`} titleId={presenceTitleId} placement="trailer_header" /></div>}
          </div>

          {contentKey && (
            <div className="w-full max-w-5xl border-t border-white/10 px-4 pt-3 sm:px-6">
              <ContentEngagement contentKey={contentKey} title={heading || label} href={window.location.href} imageUrl={imageUrl} />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
