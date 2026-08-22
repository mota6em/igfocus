import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';

interface ColumnProps {
  title: string;
  hint: string;
  /** How many features in this column are doing work right now. */
  active: number;
  lang: LangCode;
  /** True when a search is running and nothing on this side matched. */
  empty: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * One side of the popup: a heading that says what this half is for, then a
 * list that scrolls on its own.
 *
 * The two columns scroll independently on purpose — a shared scrollbar would
 * mean reaching Ghost Mode by paging past the feed switches, which is exactly
 * the arrangement the split exists to undo.
 */
export function Column({ title, hint, active, lang, empty, children, className }: ColumnProps) {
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
        </div>
        <p className="t-help truncate">{hint}</p>
      </div>

      <div className="scroll-area min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {empty ? <p className="t-help px-1 py-4">{t(lang, 'columnNoMatch')}</p> : children}
      </div>
    </div>
  );
}
