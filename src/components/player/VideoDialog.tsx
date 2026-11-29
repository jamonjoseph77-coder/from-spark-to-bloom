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
    <Modal label={label} onClose={onClose} wide>
      <div className="space-y-4 pr-8">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 px-1 pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-200/90">{direct ? 'Cinema Player' : youtube ? 'Official source · YouTube' : 'Official external source'}</p>
            <h2 className="mt-1 text-lg font-semibold leading-snug text-white sm:text-xl">{heading || label}</h2>
          </div>
          <span className="shrink-0 rounded-full border border-white/10 bg-white/[.04] px-3 py-1.5 text-[10px] font-semibold text-slate-300">{direct ? 'Direct file' : 'Embedded playback'}</span>
        </div>
        {direct && <VideoPlayer src={url} title={label} />}
        {embedUrl && (
          <div className="relative aspect-video min-h-[190px] w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/10 shadow-[0_18px_55px_rgba(0,0,0,.34)] sm:min-h-0">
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
        {presenceTitleId && <CinemaPresence key={`${presenceTitleId}:trailer`} titleId={presenceTitleId} placement="trailer_header" />}
        {!direct && embedUrl && (
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.04] px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-emerald-200/35 hover:bg-white/[.08]">If playback is blocked, open the original video</a>
        )}
        {!direct && !embedUrl && (
          <p className="rounded-xl border border-white/10 bg-ink-850 p-4 text-sm text-slate-400">
            This video link cannot be played here. Ask an administrator to use a direct video link or a YouTube or Vimeo link.
          </p>
        )}
        {contentKey && <div className="border-t border-white/10 pt-4"><ContentEngagement contentKey={contentKey} title={heading || label} href={window.location.href} imageUrl={imageUrl} /></div>}
      </div>
    </Modal>
  );
}
