import { DEFAULT_SETTINGS, FEATURES, isActive, type Settings } from '@/src/config/features';
import { PRESETS, applyPreset, matchesPreset } from '@/src/config/presets';
import type { LangCode } from '@/src/lib/storage';
import { t, tr } from '@/src/lib/i18n';

/**
 * So a first run isn't 17 hand-thrown switches. Selecting a preset replaces
 * the whole settings object, which is also what makes "Custom" detectable.
 *
 * The buttons behave like the switches they stand for: pressing the one that
 * is already on turns everything it did back off. Before that, a preset could
 * only ever be swapped for another one — the only way out of Minimal was to
 * find the reset link in the footer.
 *
 * Laid out as a single row beside the search field: the popup is wide now, and
 * vertical space belongs to the two columns of controls under it.
 */
export function PresetBar({
  settings,
  onApply,
  lang,
  className,
}: {
  settings: Settings;
  onApply: (next: Settings) => void;
  lang: LangCode;
  className?: string;
}) {
  const current = PRESETS.find((preset) => matchesPreset(settings, preset));
  // At defaults nothing is configured yet, so "Custom" would be a lie.
  const touched = FEATURES.some((feature) => isActive(feature, settings[feature.id]));

  return (
    <div className={['flex items-center gap-1.5', className ?? ''].join(' ')}>
      <span className="t-meta shrink-0">
        {current || !touched ? t(lang, 'presets') : t(lang, 'custom')}
      </span>
      {PRESETS.map((preset) => {
        const selected = current?.id === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            title={preset.description}
            aria-pressed={selected}
            onClick={() => onApply(selected ? { ...DEFAULT_SETTINGS } : applyPreset(preset))}
            className={[
              'shrink-0 rounded-lg border px-2.5 py-[7px] text-[12px] font-medium leading-tight transition-colors duration-150 ease-out',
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
  );
}
