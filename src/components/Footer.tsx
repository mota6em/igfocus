import { useEffect, useRef, useState } from 'react';
import { DM_TOPICS, IG_HANDLE, LINKS, dmStarterKey, dmUrl } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import { dmDraftItem, type LangCode } from '@/src/lib/storage';
import { DonateMenu } from './DonateMenu';
import { Icons } from './Icons';

interface FooterProps {
  lang: LangCode;
  status?: {
    active: number;
    total: number;
    isDefault: boolean;
    onReset: () => void;
  };
}

export function Footer({ lang, status }: FooterProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  async function openDm(topic: string) {
    const text = t(lang, dmStarterKey(topic));
    await dmDraftItem.setValue({ handle: IG_HANDLE, text, at: Date.now() });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* the draft is already stored; the clipboard is a convenience */
    }
    setOpened(topic);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpened(null), 4000);
    window.open(dmUrl(), '_blank', 'noreferrer');
  }

  return (
    <footer className="relative flex shrink-0 items-center gap-3 border-t border-line px-3 py-2">
      {opened ? (
        <p
          role="status"
          className="t-help absolute bottom-[calc(100%+6px)] end-3 z-30 max-w-[320px] truncate rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink shadow-xl"
        >
          {t(lang, 'dmOpened', { account: `@${IG_HANDLE}` })}
        </p>
      ) : null}

      {status ? (
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <span className="t-help whitespace-nowrap">
            {t(lang, 'nActiveOfM', { n: status.active, m: status.total })}
          </span>
          <button
            type="button"
            disabled={status.isDefault}
            onClick={status.onReset}
            className="t-help flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
          >
            <Icons.undo className="h-[13px] w-[13px]" />
            {t(lang, 'reset')}
          </button>
        </div>
      ) : null}

      <div className="ms-auto flex min-w-0 items-center gap-1">
        <a
          href={LINKS.contribute}
          target="_blank"
          rel="noreferrer"
          className="t-help whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
        >
          {t(lang, 'contribute')}
        </a>
        {DM_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => void openDm(topic)}
            title={t(lang, 'dmHint', { account: `@${IG_HANDLE}` })}
            className="t-help flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
          >
            {topic === 'contact' ? <Icons.message className="h-[13px] w-[13px]" /> : null}
            {t(lang, topic)}
          </button>
        ))}
      </div>

      <DonateMenu lang={lang} />
    </footer>
  );
}
