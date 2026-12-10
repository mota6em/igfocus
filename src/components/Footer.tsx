import { useEffect, useRef, useState } from 'react';
import { DM_TOPICS, IG_HANDLE, LINKS, dmStarterKey, dmUrl } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import { dmDraftItem, type LangCode, type ThemeName } from '@/src/lib/storage';
import { Icons } from './Icons';
import { LanguageMenu } from './LanguageMenu';

interface FooterProps {
  lang: LangCode;
  onSelectLang: (next: LangCode) => void;
  theme: ThemeName;
  onToggleTheme: () => void;
}

/**
 * The last line: one way to reach a person, the privacy policy, the source,
 * and the two preferences that are about the popup rather than Instagram.
 *
 * "Get support", "Request a feature" and "Contact" all open a DM to the same
 * account with a different opening line, so they live under one word instead
 * of taking three slots in a row of their own.
 */
export function Footer({ lang, onSelectLang, theme, onToggleTheme }: FooterProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const helpRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (!helpOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!helpRef.current?.contains(event.target as Node)) setHelpOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setHelpOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [helpOpen]);

  async function openDm(topic: string) {
    setHelpOpen(false);
    const text = t(lang, dmStarterKey(topic));
    await dmDraftItem.setValue({ handle: IG_HANDLE, text, at: Date.now() });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // The clipboard is a convenience; the draft is typed into the DM anyway.
    }
    setOpened(topic);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpened(null), 4000);
    window.open(dmUrl(), '_blank', 'noreferrer');
  }

  return (
    <footer className="relative flex shrink-0 items-center gap-1 border-t border-line px-3 py-1.5">
      {opened ? (
        <p
          role="status"
          className="t-help absolute bottom-[calc(100%+6px)] start-3 z-30 max-w-[340px] truncate rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink shadow-xl"
        >
          {t(lang, 'dmOpened', { account: `@${IG_HANDLE}` })}
        </p>
      ) : null}

      <div ref={helpRef} className="relative">
        <button
          type="button"
          onClick={() => setHelpOpen((value) => !value)}
          aria-haspopup="menu"
          aria-expanded={helpOpen}
          className={[
            't-help flex items-center gap-1 rounded-lg px-2 py-1 transition-colors duration-150 ease-out hover:text-ink',
            helpOpen ? 'bg-raised text-ink' : '',
          ].join(' ')}
        >
          <Icons.message className="h-[13px] w-[13px]" />
          {t(lang, 'help')}
        </button>
        {helpOpen ? (
          <div
            role="menu"
            aria-label={t(lang, 'help')}
            className="absolute bottom-[calc(100%+6px)] start-0 z-30 w-[220px] rounded-xl border border-line bg-surface p-1 shadow-xl"
          >
            {DM_TOPICS.map((topic) => (
              <button
                key={topic}
                role="menuitem"
                type="button"
                onClick={() => void openDm(topic)}
                className="t-label flex w-full items-center rounded-lg px-2 py-[7px] text-start text-ink transition-colors duration-150 ease-out hover:bg-raised"
              >
                {t(lang, topic)}
              </button>
            ))}
            <p className="t-help px-2 pb-1 pt-1.5">
              {t(lang, 'dmHint', { account: `@${IG_HANDLE}` })}
            </p>
          </div>
        ) : null}
      </div>

      <a
        href={LINKS.privacy}
        target="_blank"
        rel="noreferrer"
        className="t-help rounded-lg px-2 py-1 transition-colors duration-150 ease-out hover:text-ink"
      >
        {t(lang, 'privacyPolicy')}
      </a>
      <a
        href={LINKS.contribute}
        target="_blank"
        rel="noreferrer"
        className="t-help rounded-lg px-2 py-1 transition-colors duration-150 ease-out hover:text-ink"
      >
        GitHub
      </a>

      <div className="ms-auto flex items-center gap-0.5">
        <button
          type="button"
          onClick={onToggleTheme}
          title={t(lang, 'theme')}
          aria-label={t(lang, 'theme')}
          className="grid h-7 w-7 place-items-center rounded-lg border border-transparent text-muted transition-colors duration-150 ease-out hover:border-line hover:bg-raised hover:text-ink"
        >
          {theme === 'dark' ? (
            <Icons.sun className="h-[15px] w-[15px]" />
          ) : (
            <Icons.moon className="h-[15px] w-[15px]" />
          )}
        </button>
        <LanguageMenu lang={lang} onSelect={onSelectLang} placement="above" />
      </div>
    </footer>
  );
}
