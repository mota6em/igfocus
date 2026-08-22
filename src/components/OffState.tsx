import type { LangCode } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';
import { Icons } from './Icons';

/**
 * The original leaves a power icon floating in an empty popup with no way
 * back in except a small header control. This is the same space treated as
 * an invitation: what's true right now, and the one action worth taking.
 */
export function OffState({ onTurnOn, lang }: { onTurnOn: () => void; lang: LangCode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-9 text-center">
      <span className="mb-3 grid h-11 w-11 place-items-center rounded-full border border-line text-faint">
        <Icons.power className="h-5 w-5" />
      </span>
      <h2 className="t-title mb-1 text-ink">{t(lang, 'offTitle')}</h2>
      <p className="t-help mb-4 max-w-[260px]">{t(lang, 'offBody')}</p>
      <button
        type="button"
        onClick={onTurnOn}
        className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition-opacity duration-150 ease-out hover:opacity-90"
      >
        {t(lang, 'turnOn')}
      </button>
    </div>
  );
}
