import type { LangCode } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';
import { Icons } from './Icons';

/** Pinned above the list — it stops being optional somewhere around feature 18. */
export function SearchBar({
  value,
  onChange,
  lang,
}: {
  value: string;
  onChange: (value: string) => void;
  lang: LangCode;
}) {
  return (
    <div className="relative shrink-0 px-3 pb-2.5 pt-2.5">
      <span className="pointer-events-none absolute start-[22px] top-1/2 -translate-y-1/2 text-faint">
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
          className="absolute end-[22px] top-1/2 -translate-y-1/2 rounded text-faint transition-colors duration-150 ease-out hover:text-ink"
        >
          <Icons.close className="h-[14px] w-[14px]" />
        </button>
      ) : null}
    </div>
  );
}
