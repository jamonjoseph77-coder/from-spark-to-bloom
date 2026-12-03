import type { ReactNode } from 'react';
import { TmdbCard } from '@/components/tmdb/TmdbCard';
import { TmdbErrorState } from '@/components/tmdb/TmdbErrorState';
import { HorizontalRail } from '@/components/ui/HorizontalRail';
import { LoadingState } from '@/components/ui/StatusViews';
import { SECTION_HEADING } from '@/components/ui/styles';
import { useAsyncData } from '@/hooks/useAsyncData';
import { fetchTmdbList, type TmdbListKind, type TmdbMediaType } from '@/lib/tmdb';
import { fetchPublishedTitles } from '@/lib/library';

interface TmdbRowProps { heading: string; description?: string; mediaType: TmdbMediaType; list: TmdbListKind; genreId?: number; action?: ReactNode }

export function TmdbRow({ heading, description, mediaType, list, genreId = 0, action }: TmdbRowProps) {
  const { data: items, error, reload } = useAsyncData(() => fetchTmdbList(mediaType, list, genreId), [mediaType, list, genreId]);
  const { data: localTitles } = useAsyncData(fetchPublishedTitles, []);
  return (
    <section className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div><h2 className={`${SECTION_HEADING} flex items-center gap-3`}><span className="h-6 w-1 shrink-0 rounded-full bg-cinema-400" aria-hidden="true" />{heading}</h2>{description && <p className="mt-1 text-sm text-slate-400">{description}</p>}</div>
        {action}
      </div>
      {!items && !error && <LoadingState label="Finding stories" />}
      {!items && error && <TmdbErrorState error={error} onRetry={reload} />}
      {items && items.length === 0 && <div className="rounded-2xl border border-white/10 bg-ink-850/60 p-5 text-center"><p className="text-sm font-semibold text-slate-200">No Matching Titles Right Now</p><p className="mt-1 text-xs leading-5 text-slate-500">This collection is empty at the moment. Try another Cinema category or come back later.</p></div>}
      {items && items.length > 0 && (
        <HorizontalRail label={`${heading} titles`} scrollerClassName="touch-auto">
          {items.map((item) => (
            <div key={`${item.mediaType}-${item.id}`} className="w-36 flex-none snap-start sm:w-44 lg:w-48">
              <TmdbCard item={item} localTitles={localTitles ?? []} />
            </div>
          ))}
        </HorizontalRail>
      )}
    </section>
  );
}
