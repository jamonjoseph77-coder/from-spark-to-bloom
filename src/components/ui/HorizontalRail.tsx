import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalRailProps {
  label: string;
  children: ReactNode;
  className?: string;
  scrollerClassName?: string;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HorizontalRail({ label, children, className = '', scrollerClassName = '' }: HorizontalRailProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ active: boolean; pointerId: number; startX: number; startScrollLeft: number; moved: boolean }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const suppressClickUntilRef = useRef(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [dragging, setDragging] = useState(false);

  const updateBounds = useCallback(() => {
    const node = scrollerRef.current;
    if (!node) return;
    const maxScroll = node.scrollWidth - node.clientWidth;
    setCanScrollLeft(node.scrollLeft > 4);
    setCanScrollRight(maxScroll - node.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return;
    updateBounds();
    node.addEventListener('scroll', updateBounds, { passive: true });
    window.addEventListener('resize', updateBounds, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateBounds);
      resizeObserver.observe(node);
    }
    return () => {
      node.removeEventListener('scroll', updateBounds);
      window.removeEventListener('resize', updateBounds);
      resizeObserver?.disconnect();
    };
  }, [updateBounds, children]);

  function scrollByDirection(direction: -1 | 1) {
    const node = scrollerRef.current;
    if (!node) return;
    const step = Math.max(240, Math.round(node.clientWidth * 0.78));
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (typeof node.scrollBy === 'function') {
      node.scrollBy({ left: direction * step, behavior });
    } else {
      node.scrollLeft += direction * step;
    }
    updateBounds();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      scrollByDirection(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      scrollByDirection(-1);
    }
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    const node = scrollerRef.current;
    if (!node || !event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    if (node.scrollWidth <= node.clientWidth) return;
    event.preventDefault();
    node.scrollLeft += event.deltaY;
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const node = scrollerRef.current;
    if (!node || node.scrollWidth <= node.clientWidth) return;
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: node.scrollLeft,
      moved: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    const node = scrollerRef.current;
    if (!state.active || !node || state.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - state.startX;
    if (!state.moved && Math.abs(deltaX) > 6) {
      state.moved = true;
      setDragging(true);
      node.setPointerCapture?.(event.pointerId);
    }
    if (state.moved) {
      node.scrollLeft = state.startScrollLeft - deltaX;
    }
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== event.pointerId) return;
    const wasMoved = state.moved;
    state.active = false;
    state.moved = false;
    setDragging(false);
    scrollerRef.current?.releasePointerCapture?.(event.pointerId);
    if (wasMoved) suppressClickUntilRef.current = Date.now() + 180;
  }

  return (
    <div className={`group/rail relative w-full min-w-0 max-w-full ${className}`}>
      <div
        ref={scrollerRef}
        role="region"
        aria-label={label}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={(event) => {
          if (Date.now() < suppressClickUntilRef.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        className={`flex w-full min-w-0 max-w-full snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${dragging ? 'cursor-grabbing select-none snap-none' : 'md:cursor-grab'} ${scrollerClassName}`}
      >
        {children}
      </div>

      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByDirection(-1)}
          aria-label={`Scroll ${label} left`}
          className="cinema-rail-arrow absolute left-2 top-[42%] z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-[#080e17]/85 text-white shadow-xl backdrop-blur-md transition duration-200 hover:scale-105 hover:border-sky-300/60 hover:bg-[#0d1829] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 md:grid md:opacity-0 md:group-hover/rail:opacity-100 md:group-focus-within/rail:opacity-100"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByDirection(1)}
          aria-label={`Scroll ${label} right`}
          className="cinema-rail-arrow absolute right-2 top-[42%] z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-[#080e17]/85 text-white shadow-xl backdrop-blur-md transition duration-200 hover:scale-105 hover:border-sky-300/60 hover:bg-[#0d1829] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 md:grid md:opacity-0 md:group-hover/rail:opacity-100 md:group-focus-within/rail:opacity-100"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}