import { useEffect, useState } from 'react';
import { reviewDue, reviewUrl } from '@/src/config/support';
import { installedAtItem, reviewAskedItem } from '@/src/lib/storage';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';

/**
 * One request for a review, a week in, and never again.
 *
 * There is no analytics in this product, so reviews are the only thing that
 * tells the store — and the next person deciding whether to install — that it
 * works. The ask waits until it has earned one: a week since install and
 * something switched on. Either answer puts it away for good, and the whole
 * of what it remembers is a date and a yes.
 */
export function ReviewAsk({ lang, anythingOn, wins }: { lang: LangCode; anythingOn: boolean; wins: number }) {
  const [installedAt, setInstalledAt] = useState(0);
  const [asked, setAsked] = useState(true);

  useEffect(() => {
    void Promise.all([installedAtItem.getValue(), reviewAskedItem.getValue()]).then(
      ([at, done]) => {
        setInstalledAt(at);
        setAsked(done);
      },
    );
  }, []);

  if (!reviewDue(installedAt, asked, anythingOn, Date.now(), wins)) return null;

  function settle() {
    setAsked(true);
    void reviewAskedItem.setValue(true);
  }

  return (
    <section className="mx-4 mt-2 flex items-center gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-2.5">
      <span className="shrink-0 text-accent">
        <Icons.heart className="h-[15px] w-[15px]" />
      </span>
      <p className="t-help min-w-0 flex-1 text-ink/80">{t(lang, 'reviewAsk')}</p>
      <a
        href={reviewUrl(import.meta.env.BROWSER)}
        target="_blank"
        rel="noreferrer"
        onClick={settle}
        className="t-help shrink-0 whitespace-nowrap rounded-lg bg-accent px-2.5 py-1.5 font-medium text-accent-ink transition-opacity duration-150 ease-out hover:opacity-90"
      >
        {t(lang, 'reviewCta')}
      </a>
      <button
        type="button"
        onClick={settle}
        aria-label={t(lang, 'notNow')}
        title={t(lang, 'notNow')}
        className="shrink-0 rounded p-0.5 text-faint transition-colors duration-150 ease-out hover:text-ink"
      >
        <Icons.close className="h-[13px] w-[13px]" />
      </button>
    </section>
  );
}
