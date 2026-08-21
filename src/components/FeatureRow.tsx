import { useId } from 'react';
import type { Feature, FeatureValue } from '@/src/config/features';
import type { LangCode } from '@/src/lib/storage';
import { t, tr } from '@/src/lib/i18n';
import { Toggle } from './Toggle';
import { InfoTip } from './InfoTip';

interface FeatureRowProps {
  feature: Feature;
  value: FeatureValue;
  onChange: (value: FeatureValue) => void;
  lang: LangCode;
  /** Set on a row that belongs to a switch that is currently off. */
  gated?: boolean;
}

/**
 * One row for every control type. New control types get a branch here and
 * nothing else in the tree changes.
 */
export function FeatureRow({ feature, value, onChange, lang, gated }: FeatureRowProps) {
  const labelId = useId();
  const tipId = useId();
  const label = tr(lang, `feature.${feature.id}`, feature.label);
  // A feature under patch is inert for the same reason a gated one is, so the
  // two share one flag from here down — only the badge tells them apart.
  const locked = gated === true || feature.comingSoon === true;

  const control = (() => {
    switch (feature.type) {
      case 'toggle':
        return (
          <Toggle
            checked={value === true}
            onChange={onChange}
            labelledBy={labelId}
            describedBy={feature.description ? tipId : undefined}
            disabled={locked}
          />
        );
      case 'select':
        return (
          <select
            aria-labelledby={labelId}
            value={String(value)}
            onChange={(event) => onChange(event.target.value)}
            // A gated row's control is inert, not just faded: the dropdown
            // under a switch that is off used to still be changeable, which
            // wrote a setting nothing was reading.
            disabled={locked}
            className="t-label max-w-[132px] rounded-lg border border-line bg-surface px-2 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50 disabled:cursor-not-allowed"
          >
            {feature.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );
      case 'color':
        return (
          <span className="flex items-center gap-1.5">
            {value ? (
              <button
                type="button"
                onClick={() => onChange('')}
                className="t-help rounded px-1 hover:text-ink"
              >
                {t(lang, 'default')}
              </button>
            ) : null}
            <input
              type="color"
              aria-labelledby={labelId}
              value={String(value) || '#7C3AED'}
              onChange={(event) => onChange(event.target.value)}
              disabled={locked}
              className="h-[26px] w-[38px] cursor-pointer rounded-lg border border-line bg-surface p-[3px] disabled:cursor-not-allowed"
            />
          </span>
        );
    }
  })();

  return (
    <div
      className={[
        'flex items-center justify-between gap-3 py-[7px]',
        // Kept legible rather than greyed to nothing: a gated row still has to
        // say what it would do once the switch above it is on.
        locked ? 'opacity-55' : '',
      ].join(' ')}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span id={labelId} className="t-label truncate text-ink">
          {label}
        </span>
        {feature.comingSoon ? (
          <span className="t-meta shrink-0 rounded border border-accent/40 bg-accent/10 px-1 py-[1px] leading-[14px] text-accent">
            {t(lang, 'comingSoon')}
          </span>
        ) : feature.experimental ? (
          <span className="t-meta shrink-0 rounded border border-line px-1 py-[1px] leading-[14px]">
            {t(lang, 'experimental')}
          </span>
        ) : null}
        {feature.description ? <InfoTip id={tipId} text={feature.description} /> : null}
      </span>
      {control}
    </div>
  );
}
