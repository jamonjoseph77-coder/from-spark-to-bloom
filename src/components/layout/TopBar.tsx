import { useState, type FormEvent } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { ProfileAvatar } from '@/components/social/ProfileAvatar';
import { useAsyncData } from '@/hooks/useAsyncData';
import { fetchProfile } from '@/lib/profiles';
import { useAuth } from '@/hooks/useAuth';
import { BUTTON_SECONDARY } from '@/components/ui/styles';
import { navigateTo } from '@/lib/router';

export function TopBar() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const { data: profile } = useAsyncData(() => user ? fetchProfile(user.id) : Promise.resolve(null), [user?.id]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedQuery = query.trim();
    if (!trimmedQuery) { navigateTo("/search"); return; }
    navigateTo(`/search?q=${encodeURIComponent(trimmedQuery)}`);
  }

  return (
    <header className="cinema-topbar sticky top-0 z-20 flex h-[4.25rem] items-center gap-2 border-b border-white/[.08] bg-[#080e17]/95 px-3 backdrop-blur-2xl sm:gap-4 sm:px-6 lg:px-10">
      <a href="/" className="flex h-11 w-[108px] shrink-0 items-center lg:hidden" aria-label="Cinema home">
        <img src="/cinema-wordmark.png" alt="Cinema" className="h-8 w-auto max-w-full object-contain object-left" />
      </a>
      <form role="search" onSubmit={handleSearch} className="min-w-0 w-full max-w-2xl">
        <label htmlFor="global-cinema-search" className="sr-only">Search Cinema</label>
        <div className="cinema-global-search group flex min-w-0 items-center rounded-2xl border border-[#8ebce9]/20 bg-[#111c2a]/80 p-1.5 shadow-[0_5px_22px_rgba(0,0,0,.16)] transition duration-200 focus-within:border-[#8ebce9]/55 focus-within:bg-[#142235] focus-within:shadow-[0_0_0_3px_rgba(142,188,233,.10)]">
          <Search aria-hidden="true" className="ml-3 h-[1.1rem] w-[1.1rem] shrink-0 text-[#a9c8ec]" />
          <input
            id="global-cinema-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') setQuery(''); }}
            placeholder="Search stories, movies, series, news..."
            aria-label="Search Cinema"
            autoComplete="off"
            enterKeyHint="search"
            className="min-h-10 min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-[13px] font-medium tracking-[.01em] text-[#f2f6fb] outline-none placeholder:text-[#a6b5c7] focus:outline-none focus:ring-0 sm:text-sm"
          />
          <button
            type="submit"
            aria-label="Search"
            title="Search"
            className="cinema-search-submit inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#a9c8ec]/25 bg-[#203954] text-[#f4f8ff] transition hover:border-[#a9c8ec]/50 hover:bg-[#2c4a6e] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a9c8ec]/60"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </form>
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {user && (
          <button type="button" aria-label="Privacy choices" title="Privacy choices"
            onClick={() => window.dispatchEvent(new Event("cinema:open-privacy-choices"))}
            className="grid h-9 w-9 place-items-center rounded-full text-[#b4c3d4] transition hover:bg-white/10 hover:text-[#c9def6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a9c8ec]/50">
            <ShieldCheck className="h-4 w-4" />
          </button>
        )}
        {user && <NotificationBell userId={user.id} />}
        {user ? (
          <a href="/profile" aria-label="Your profile" title={profile?.display_name || user.email || 'Your profile'} className="rounded-full ring-2 ring-[#83addb]/35 transition hover:ring-[#a9c8ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9def6]">
            <ProfileAvatar name={profile?.display_name || profile?.username || user.email || 'Cinema'} imageUrl={profile?.avatar_url} size="sm" previewable={false} />
          </a>
        ) : (
          <a href="/sign-in" className={`${BUTTON_SECONDARY} rounded-full px-3 py-2 text-xs sm:px-4 sm:text-sm`}>Sign In</a>
        )}
      </div>
    </header>
  );
}
