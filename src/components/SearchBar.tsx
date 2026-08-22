import type { LangCode } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';
import { Icons } from './Icons';

/**
 * Pinned above both columns — it stops being optional somewhere around
 * feature 18, and it searches the whole popup rather than one side of it.
 */
export function SearchBar({
  value,
  onChange,
  lang,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  lang: LangCode;
  className?: string;
}) {
  return (
    <div className={['relative', className ?? ''].join(' ')}>
      <span className="pointer-events-none absolute start-[10px] top-1/2 -translate-y-1/2 text-faint">
        <Icons.search className="h-[15px] w-[15px]" />
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t(lang, 'searchPlaceholder')}
        aria-label={t(lang, 'searchPlaceholder')}
        className="t-label w-full rounded-lg border border-line bg-raised py-[7px] pe-8 ps-[30px] text-ink placeholder:text-faint transition-colors duration-150 ease-out focus:border-accent/60 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={t(lang, 'clearSearch')}
          className="absolute end-[10px] top-1/2 -translate-y-1/2 rounded text-faint transition-colors duration-150 ease-out hover:text-ink"
        >
          <Icons.close className="h-[14px] w-[14px]" />
        </button>
      ) : null}
    </div>
  );
}
