import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  label: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  immersive?: boolean;
  contained?: boolean;
  compact?: boolean;
  showCloseButton?: boolean;
}

export function Modal({ label, onClose, children, wide = false, immersive = false, contained = false, compact = false, showCloseButton = true }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const previousOverflow = document.body.style.overflow;
    if (!compact) document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (!compact) document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose, compact]);

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${compact ? 'pointer-events-none bg-transparent' : 'bg-black/90 backdrop-blur-sm'} animate-fade-in ${immersive ? 'p-0 sm:p-3' : 'p-3 sm:p-4'}`} onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal={!compact}
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        className={`pointer-events-auto relative w-full animate-rise-in shadow-2xl outline-none ${compact ? 'max-w-xs rounded-2xl border border-white/15 bg-ink-900 p-3' : immersive ? `h-[100dvh] w-full max-w-none overflow-hidden rounded-none border-0 bg-black p-0 sm:h-[min(94dvh,920px)] sm:max-w-6xl sm:rounded-3xl sm:border sm:border-white/10 ${contained ? 'flex items-center justify-center' : ''}` : `${wide ? 'max-w-5xl' : 'max-w-lg'} max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-ink-900 p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6`}`}
      >
        {showCloseButton && <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute right-3 top-3 z-20 grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-black/65 text-white shadow-lg transition hover:scale-105 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${immersive ? 'top-[max(12px,env(safe-area-inset-top))]' : ''}`}
        >
          <X className="h-5 w-5" />
        </button>}
        {children}
      </div>
    </div>
  );
}
