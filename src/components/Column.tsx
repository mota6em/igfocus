import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icons } from './Icons';

interface ColumnProps {
  title: string;
  hint: string;
  active: number;
  lang: LangCode;
  empty: boolean;
  children: React.ReactNode;
  className?: string;
  /** Whether every card in this column is already open. */
  allOpen?: boolean;
  /** Opens or shuts the whole column. Absent while a filter is deciding that. */
  onToggleAll?: () => void;
}
export function Column({
  title,
  hint,
  active,
  lang,
  empty,
  children,
  className,
  allOpen,
  onToggleAll,
}: ColumnProps) {
  const label = t(lang, allOpen ? 'collapseAll' : 'expandAll');

  return (
    <div className={['flex min-h-0 min-w-0 flex-col', className ?? ''].join(' ')}>
      <div className="shrink-0 px-3 pb-1.5 pt-2.5">
        <div className="flex items-center gap-2">
          <span className="t-section min-w-0 truncate text-ink">{title}</span>
          {active > 0 ? (
            <span className="t-meta shrink-0 rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
              {active} {t(lang, 'active')}
            </span>
          ) : null}
          {onToggleAll ? (
            <button
              type="button"
              onClick={onToggleAll}
              title={label}
              aria-label={label}
              className="ms-auto grid h-5 w-5 shrink-0 place-items-center rounded text-faint transition-colors duration-150 ease-out hover:text-ink"
            >
              <Icons.chevron
                className={[
                  'h-[14px] w-[14px] transition-transform duration-200 ease-out',
                  allOpen ? 'rotate-180' : 'rotate-0',
                ].join(' ')}
              />
            </button>
          ) : null}
        </div>
        <p className="t-help truncate">{hint}</p>
      </div>

      <div className="scroll-area min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {empty ? <p className="t-help px-1 py-4">{t(lang, 'columnNoMatch')}</p> : children}
      </div>
    </div>
  );
}
