import { LINKS } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { DonateMenu } from './DonateMenu';
import { Icons } from './Icons';

interface FooterProps {
  lang: LangCode;
  /** Omitted while IGFocus is off — there is nothing to count or reset. */
  status?: {
    active: number;
    total: number;
    isDefault: boolean;
    onReset: () => void;
  };
}

/**
 * One row across the bottom: what's on and how to undo it on the left, the
 * quiet links and the one deliberate button on the right.
 *
 * It used to be three stacked rows. At 720px wide that was 80px of chrome
 * spent on four grey words, and every pixel of it came out of the feature
 * columns — which are the reason anyone opened the popup.
 */
export function Footer({ lang, status }: FooterProps) {
  return (
    <footer className="flex shrink-0 items-center gap-3 border-t border-line px-3 py-2">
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
        {(['contribute', 'support', 'request'] as const).map((key) => (
          <a
            key={key}
            href={LINKS[key]}
            target="_blank"
            rel="noreferrer"
            className="t-help whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
          >
            {t(lang, key)}
          </a>
        ))}

        <a
          href={LINKS.contact}
          target="_blank"
          rel="noreferrer"
          className="t-help flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
        >
          <Icons.mail className="h-[13px] w-[13px]" />
          {t(lang, 'contact')}
        </a>
      </div>

      <DonateMenu lang={lang} />
    </footer>
  );
}
