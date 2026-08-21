import { LINKS } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { DonateMenu } from './DonateMenu';
import { Icons } from './Icons';

/**
 * Two rows: the ask, then the quiet links. The donate button gets its own line
 * because it's the only thing down here anyone is meant to click on purpose —
 * squeezed into a row of four grey words it read as one more footnote.
 */
export function Footer({ lang }: { lang: LangCode }) {
  return (
    <footer className="shrink-0 space-y-2 border-t border-line px-3 py-2.5">
      <DonateMenu lang={lang} />

      <div className="flex items-center justify-between gap-1">
        {(['contribute', 'support', 'request'] as const).map((key) => (
          <a
            key={key}
            href={LINKS[key]}
            target="_blank"
            rel="noreferrer"
            className="t-help rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
          >
            {t(lang, key)}
          </a>
        ))}

        <a
          href={LINKS.contact}
          target="_blank"
          rel="noreferrer"
          className="t-help flex items-center gap-1 rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-accent"
        >
          <Icons.mail className="h-[13px] w-[13px]" />
          {t(lang, 'contact')}
        </a>
      </div>
    </footer>
  );
}
