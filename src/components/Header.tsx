import { t, type LangCode } from '@/src/lib/i18n';
import { Logo } from './Logo';
import { Toggle } from './Toggle';

interface HeaderProps {
  enabled: boolean;
  paused: boolean;
  onToggleEnabled: () => void;
  lang: LangCode;
}

/**
 * The first line of the popup answers the first question: is it on?
 *
 * One switch, the size of the ones below it and nothing else in the row, so
 * there is no doubt which control is the master. The line under the name says
 * the state in a word, with a dot that reads at a glance — accent for on,
 * warn for paused, nothing for off.
 */
export function Header({ enabled, paused, onToggleEnabled, lang }: HeaderProps) {
  const state = !enabled ? 'off' : paused ? 'pausedShort' : 'on';
  const dot = !enabled ? 'bg-faint' : paused ? 'bg-hold' : 'bg-accent';

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
      <Logo className="h-[30px] w-[30px] shrink-0" />
      <div className="min-w-0 flex-1">
        <h1 id="igf-title" className="t-title text-ink">
          IGFocus
        </h1>
        <p className="t-help flex items-center gap-1.5">
          <span aria-hidden="true" className={['h-1.5 w-1.5 rounded-full', dot].join(' ')} />
          <span className="truncate">
            {t(lang, state)}
            {enabled ? <span className="text-faint"> · instagram.com</span> : null}
          </span>
        </p>
      </div>
      <Toggle checked={enabled} onChange={onToggleEnabled} labelledBy="igf-title" size="lg" />
    </header>
  );
}
