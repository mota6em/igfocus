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
  gated?: boolean;
}
export function FeatureRow({ feature, value, onChange, lang, gated }: FeatureRowProps) {
  const labelId = useId();
  const tipId = useId();
  const label = tr(lang, `feature.${feature.id}`, feature.label);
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
            disabled={locked}
            className="t-label max-w-[132px] rounded-lg border border-line bg-surface px-2 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50 disabled:cursor-not-allowed"
          >
            {feature.options.map((option) => (
              <option key={option.value} value={option.value}>
                {tr(lang, `option.${feature.id}.${option.value || 'none'}`, option.label)}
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
        {/* This one takes the page with it. Better said here than discovered. */}
        {feature.reloadOnEnable ? (
          <span
            title={t(lang, 'reloadsHint')}
            className="t-meta shrink-0 rounded border border-line px-1 py-[1px] leading-[14px]"
          >
            {t(lang, 'reloads')}
          </span>
        ) : null}
        {feature.description ? <InfoTip id={tipId} text={feature.description} /> : null}
      </span>
      {control}
    </div>
  );
}
