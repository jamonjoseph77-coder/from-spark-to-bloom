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
      <div className="flex max-h-full w-full flex-col items-center justify-center overflow-y-auto overscroll-contain px-0 py-12 sm:px-8 sm:py-10">
        <div className="w-full max-w-6xl">
          <div className="relative w-full overflow-hidden bg-black sm:rounded-xl sm:ring-1 sm:ring-white/10">
            {direct && <VideoPlayer src={url} title={label} autoPlay layout="landscape" />}
            {embedUrl && (
              <div className="relative aspect-video w-full bg-black">
                <iframe
                  src={embedUrl}
                  loading="eager"
                  title={label}
                  className="absolute inset-0 h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            )}
            {!direct && !embedUrl && (
              <div className="flex aspect-video items-center justify-center bg-[#080e17] p-6 text-center">
                <p className="max-w-md text-sm text-slate-300">
                  This video link cannot be played here. Ask an administrator to use a direct video link or a YouTube or Vimeo link.
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-3 sm:px-1">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-white sm:text-lg">{heading || label}</h2>
              <p className="mt-1 text-[11px] text-slate-400">{direct ? 'Playing on Cinema' : youtube ? 'Official YouTube embed' : 'Official external video'}</p>
            </div>
            {presenceTitleId && <div className="w-full sm:max-w-sm"><CinemaPresence key={`${presenceTitleId}:trailer`} titleId={presenceTitleId} placement="trailer_header" /></div>}
          </div>
          {contentKey && (
            <div className="mt-3 border-t border-white/10 px-3 pt-3 sm:px-1">
              <ContentEngagement contentKey={contentKey} title={heading || label} href={window.location.href} imageUrl={imageUrl} />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
