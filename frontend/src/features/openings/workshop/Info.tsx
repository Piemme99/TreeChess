import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { COLOURS, FONT_FAMILY } from './theme';

/** Un petit « i » qui dit pourquoi : au survol, au focus, ou d'un toucher sur le téléphone. */
export function Info({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const open = at !== null;
  const close = () => setAt(null);
  const show = (button: HTMLElement) => {
    const { left, width, top } = button.getBoundingClientRect();
    setAt({ left: left + width / 2, top });
  };
  useEffect(() => {
    if (!open) return;
    const hide = () => setAt(null);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && hide();
    // La bulle est posée sur l'écran : elle ne suivrait pas le bouton.
    window.addEventListener('scroll', hide, true);
    window.addEventListener('pointerdown', hide);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('pointerdown', hide);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onMouseEnter={(event) => show(event.currentTarget)}
        onMouseLeave={close}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={close}
        onClick={(event) => {
          // La ligne du tableau joue son coup au clic.
          event.stopPropagation();
          show(event.currentTarget);
        }}
        className="relative inline-grid size-[18px] shrink-0 cursor-help place-items-center rounded-full border-[1.5px] text-[11px] font-extrabold leading-none before:absolute before:-inset-2.5 before:content-[''] focus-visible:outline-2"
        style={{ borderColor: COLOURS.leaf, color: COLOURS.leaf }}
      >
        i
      </button>
      {at &&
        createPortal(
          // Hors du tableau, qui défile et la couperait.
          <span
            id={id}
            role="tooltip"
            className="pointer-events-none fixed z-50 -translate-y-full whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold"
            style={{ left: Math.max(8, at.left - 20), top: at.top - 6, background: COLOURS.leaf, color: COLOURS.cream, fontFamily: FONT_FAMILY }}
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  );
}
