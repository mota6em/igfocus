import { useEffect, useRef, useState } from 'react';
import { LANGUAGES, languageOf, t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';
export function LanguageMenu({
  lang,
  onSelect,
  placement = 'below',
}: {
  lang: LangCode;
  onSelect: (next: LangCode) => void;
  /** Which way the list opens. In the footer it has to open upwards. */
  placement?: 'below' | 'above';
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const current = languageOf(lang);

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
    listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function onListKeyDown(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
    items[(next + items.length) % items.length]?.focus();
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t(lang, 'language')}: ${current.native}`}
        title={t(lang, 'language')}
        className={[
          'flex h-7 items-center gap-1 rounded-lg border px-1.5 transition-colors duration-150 ease-out',
          open
            ? 'border-line bg-raised text-ink'
            : 'border-transparent text-muted hover:border-line hover:bg-raised hover:text-ink',
        ].join(' ')}
      >
        <Icons.globe className="h-[15px] w-[15px]" />
        <span className="t-meta text-current">{current.code.toUpperCase()}</span>
      </button>

      {open ? (
        <div
          ref={listRef}
          role="listbox"
          aria-label={t(lang, 'language')}
          onKeyDown={onListKeyDown}
          className={[
            'absolute end-0 z-30 max-h-[248px] w-[196px] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-xl',
            placement === 'above' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
          ].join(' ')}
        >
          {LANGUAGES.map((language) => {
            const selected = language.code === lang;
            return (
              <button
                key={language.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelect(language.code);
                  setOpen(false);
                }}
                className={[
                  'flex w-full items-center gap-2 rounded-lg px-2 py-[7px] text-start transition-colors duration-150 ease-out',
                  selected ? 'bg-accent/10 text-accent' : 'text-ink hover:bg-raised',
                ].join(' ')}
              >
                <span className="t-label flex-1 truncate" dir={language.dir}>
                  {language.native}
                </span>
                <span className="t-meta shrink-0 text-faint">
                  {language.code.toUpperCase()}
                </span>
                <span className={selected ? 'text-accent' : 'invisible'}>
                  <Icons.check className="h-[14px] w-[14px]" />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
