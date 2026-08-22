import { useEffect, useRef, useState } from 'react';
import { DONATION_METHODS } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icon, Icons } from './Icons';

/**
 * The donate button and its three wallets.
 *
 * A menu rather than a single link because "donate" that jumps straight to one
 * payment provider loses everyone who doesn't use it. The three sit side by
 * side, none of them the default.
 *
 * The nudge under them is the whole growth loop: put your Instagram handle in
 * the payment note and you can end up on the partners board above.
 */
export function DonateMenu({ lang }: { lang: LangCode }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={[
          'group flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-[7px]',
          'bg-accent text-accent-ink transition-transform duration-150 ease-out',
          'hover:brightness-110 active:scale-[0.98]',
        ].join(' ')}
      >
        <Icons.spark className="h-[14px] w-[14px]" />
        <span className="t-section">{t(lang, 'donateCta')}</span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={t(lang, 'donateCta')}
          className="absolute bottom-[calc(100%+8px)] end-0 z-30 w-[268px] rounded-xl border border-line bg-surface p-1.5 shadow-xl"
        >
          <p className="t-help px-1.5 pb-1.5 pt-0.5">{t(lang, 'donateBlurb')}</p>

          {DONATION_METHODS.map((method) => (
            <a
              key={method.id}
              role="menuitem"
              href={method.url}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-ink transition-colors duration-150 ease-out hover:bg-raised"
            >
              <span className="text-accent">
                <Icon name={method.icon} className="h-[17px] w-[17px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="t-label block truncate">{method.label}</span>
                <span className="t-help block truncate" dir="ltr">
                  {method.handle}
                </span>
              </span>
            </a>
          ))}

          <p className="t-help mt-1 rounded-lg bg-accent/8 px-2 py-1.5 text-accent">
            {t(lang, 'donateHandleHint')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
