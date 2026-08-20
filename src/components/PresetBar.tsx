import { FEATURES, isActive, type Settings } from '@/src/config/features';
import { PRESETS, applyPreset, matchesPreset } from '@/src/config/presets';
import type { LangCode } from '@/src/lib/storage';
import { t, tr } from '@/src/lib/i18n';

/**
 * So a first run isn't 17 hand-thrown switches. Selecting a preset replaces
 * the whole settings object, which is also what makes "Custom" detectable.
 */
export function PresetBar({
  settings,
  onApply,
  lang,
}: {
  settings: Settings;
  onApply: (next: Settings) => void;
  lang: LangCode;
}) {
  const current = PRESETS.find((preset) => matchesPreset(settings, preset));
  // At defaults nothing is configured yet, so "Custom" would be a lie.
  const touched = FEATURES.some((feature) => isActive(feature, settings[feature.id]));

  return (
    <div className="shrink-0 px-3 pt-3">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="t-meta">{t(lang, 'presets')}</span>
        {!current && touched ? (
          <span className="t-meta text-accent">{t(lang, 'custom')}</span>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {PRESETS.map((preset) => {
          const selected = current?.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              title={preset.description}
              aria-pressed={selected}
              onClick={() => onApply(applyPreset(preset))}
              className={[
                'min-w-0 rounded-lg border px-2 py-[7px] text-[12px] font-medium leading-tight transition-colors duration-150 ease-out',
                selected
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-raised text-muted hover:border-accent/40 hover:text-ink',
              ].join(' ')}
            >
              {tr(lang, `preset.${preset.id}`, preset.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
