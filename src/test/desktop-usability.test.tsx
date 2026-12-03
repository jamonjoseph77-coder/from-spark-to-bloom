import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { navKeyOf } from '@/components/layout/navigation';
import { HorizontalRail } from '@/components/ui/HorizontalRail';
import { Modal } from '@/components/ui/Modal';
import { PrivacyChoices } from '@/components/layout/PrivacyChoices';
import { VideoPlayer } from '@/components/player/VideoPlayer';

describe('Desktop navigation active state mapping', () => {
  it('maps browse routes to their exact sidebar nav keys', () => {
    expect(navKeyOf({ name: 'home' })).toBe('home');
    expect(navKeyOf({ name: 'browse', kind: 'movie' })).toBe('movies');
    expect(navKeyOf({ name: 'browse', kind: 'series' })).toBe('series');
    expect(navKeyOf({ name: 'browse', kind: 'sport' })).toBe('sports');
    expect(navKeyOf({ name: 'browse', kind: 'live' })).toBe('live-tv');
    expect(navKeyOf({ name: 'browse', kind: 'news' })).toBe('news');
    expect(navKeyOf({ name: 'discover' })).toBe('discover');
    expect(navKeyOf({ name: 'shorts' })).toBe('shorts');
    expect(navKeyOf({ name: 'search', query: 'dune' })).toBe('search');
    expect(navKeyOf({ name: 'coming-soon', section: 'box-office' })).toBe('box-office');
  });
});

describe('HorizontalRail desktop scroll interactions', () => {
  it('supports keyboard arrow scrolling and renders scroll arrow buttons when overflowed', () => {
    render(
      <HorizontalRail label="Spotlight picks">
        <div className="w-60 flex-none">Card 1</div>
        <div className="w-60 flex-none">Card 2</div>
        <div className="w-60 flex-none">Card 3</div>
      </HorizontalRail>,
    );

    const region = screen.getByRole('region', { name: 'Spotlight picks' });
    Object.defineProperty(region, 'clientWidth', { configurable: true, value: 400 });
    Object.defineProperty(region, 'scrollWidth', { configurable: true, value: 1200 });
    Object.defineProperty(region, 'scrollLeft', { configurable: true, writable: true, value: 0 });

    fireEvent(window, new Event('resize'));
    const rightArrow = screen.getByRole('button', { name: 'Scroll Spotlight picks right' });
    fireEvent.click(rightArrow);
    expect(region.scrollLeft).toBeGreaterThan(0);

    const afterRight = region.scrollLeft;
    fireEvent.keyDown(region, { key: 'ArrowLeft' });
    expect(region.scrollLeft).toBeLessThan(afterRight);
  });
});

describe('Modal keyboard dismissal and focus restoration', () => {
  it('closes on Escape and restores focus to the opener', () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.appendChild(opener);
    opener.focus();

    const { unmount } = render(
      <Modal label="Trailer dialog" onClose={onClose}>
        <p>Trailer content</p>
      </Modal>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('PrivacyChoices keyboard dismissal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
  });

  it('opens on the privacy event and closes on Escape', () => {
    render(<PrivacyChoices />);
    fireEvent(window, new Event('cinema:open-privacy-choices'));
    expect(screen.getByRole('dialog', { name: 'Privacy Choices' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Privacy Choices' })).not.toBeInTheDocument();
  });
});

describe('VideoPlayer desktop keyboard and fullscreen stage', () => {
  it('exposes a focusable stage and toggles mute with keyboard shortcut M', () => {
    render(<VideoPlayer src="https://example.com/sample.mp4" title="Demo Film" />);
    const stage = screen.getByLabelText('Demo Film video player');
    expect(stage).toHaveAttribute('tabindex', '0');

    const muteButton = screen.getByRole('button', { name: 'Mute' });
    expect(muteButton).toBeInTheDocument();

    fireEvent.keyDown(stage, { key: 'm' });
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument();
  });
});