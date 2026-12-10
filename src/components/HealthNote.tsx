import { useEffect, useState } from 'react';
import { brokenFeatures, reportUrl, type Health } from '@/src/config/health';
import { FEATURES_BY_ID } from '@/src/config/features';
import { healthDismissedItem, healthItem } from '@/src/lib/storage';
import { t, tr, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';

/** Says so when a switch that is on no longer finds its part of Instagram, with a one-click report. */
export function HealthNote({ lang }: { lang: LangCode }) {
  const [health, setHealth] = useState<Health>({});
  const [dismissed, setDismissed] = useState<Record<string, string>>({});
  const version = browser.runtime.getManifest().version;

  useEffect(() => {
    void Promise.all([healthItem.getValue(), healthDismissedItem.getValue()]).then(([h, d]) => {
      setHealth(h ?? {});
      setDismissed(d ?? {});
    });
    return healthItem.watch((h) => setHealth(h ?? {}));
  }, []);

  const feature = brokenFeatures(health, version, dismissed)[0];
  if (!feature) return null;
  const name = tr(lang, `feature.${feature}`, FEATURES_BY_ID[feature]?.label ?? feature);

  function dismiss() {
    const next = { ...dismissed, [feature]: version };
    setDismissed(next);
    void healthDismissedItem.setValue(next);
  }

  return (
    <section
      role="status"
      className="mx-4 mt-2 flex items-center gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-2.5"
    >
      <span aria-hidden="true" className="shrink-0 text-[15px] leading-none">
        🛠️
      </span>
      <p className="t-help min-w-0 flex-1 text-ink/80">{t(lang, 'healthBroken', { feature: name })}</p>
      <a
        href={reportUrl(feature, health[feature], lang, import.meta.env.BROWSER)}
        target="_blank"
        rel="noreferrer"
        onClick={dismiss}
        className="t-help shrink-0 whitespace-nowrap rounded-lg bg-accent px-2.5 py-1.5 font-medium text-accent-ink transition-opacity duration-150 ease-out hover:opacity-90"
      >
        {t(lang, 'healthReport')}
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t(lang, 'notNow')}
        title={t(lang, 'notNow')}
        className="shrink-0 rounded p-0.5 text-faint transition-colors duration-150 ease-out hover:text-ink"
      >
        <Icons.close className="h-[13px] w-[13px]" />
      </button>
    </section>
  );
}
