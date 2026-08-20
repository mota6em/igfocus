import { useId, useState } from 'react';
import { Icons } from './Icons';

/**
 * The affordance the original is missing: one line of plain language on
 * anything ambiguous or experimental. Opens on hover *and* on focus, and is
 * wired to the toggle through aria-describedby by the caller.
 */
export function InfoTip({ text, id }: { text: string; id?: string }) {
  const generated = useId();
  const tipId = id ?? generated;
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="What this does"
        aria-expanded={open}
        aria-controls={tipId}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="rounded-full text-faint transition-colors duration-150 ease-out hover:text-ink"
      >
        <Icons.info className="h-[13px] w-[13px]" />
      </button>
      <span
        id={tipId}
        role="tooltip"
        hidden={!open}
        className="absolute bottom-[calc(100%+6px)] left-1/2 z-20 w-[210px] -translate-x-1/2 rounded-lg border border-line bg-raised px-2.5 py-2 text-[11px] leading-relaxed text-ink shadow-lg"
      >
        {text}
      </span>
    </span>
  );
}
