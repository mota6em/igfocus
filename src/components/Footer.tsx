import type { LangCode } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';

const LINKS = {
  contribute: 'https://github.com/igfocus/igfocus',
  donate: 'https://github.com/sponsors/igfocus',
  support: 'https://github.com/igfocus/igfocus/issues',
  request: 'https://github.com/igfocus/igfocus/issues/new?labels=feature',
} as const;

export function Footer({ lang }: { lang: LangCode }) {
  return (
    <footer className="flex shrink-0 items-center justify-between gap-1 border-t border-line px-3 py-2.5">
      {(['contribute', 'donate', 'support', 'request'] as const).map((key) => (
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
    </footer>
  );
}
