import type { Category, Feature, FeatureValue, Settings } from '@/src/config/features';
import { activeCount as countActive, isAutoLikeOption } from '@/src/config/features';
import { GHOST_MASTER, isGhostSignal } from '@/src/config/ghost';
import { AUTOLIKE_MASTER } from '@/src/config/autolike';
import type { LangCode } from '@/src/lib/storage';
import { t, tr } from '@/src/lib/i18n';
import { Icon, Icons } from './Icons';
import { FeatureRow } from './FeatureRow';

interface CategoryCardProps {
  category: Category;
  features: Feature[];
  settings: Settings;
  open: boolean;
  onToggleOpen: () => void;
  onChange: (id: string, value: FeatureValue) => void;
  lang: LangCode;
  /** Rendered under the rows. Used for the Auto-Liker's counters. */
  footer?: React.ReactNode;
}

/**
 * Collapsed, the card still says something: icon, name, and how many of its
 * features are currently doing work.
 */
export function CategoryCard({
  category,
  features,
  settings,
  open,
  onToggleOpen,
  onChange,
  lang,
  footer,
}: CategoryCardProps) {
  const activeCount = countActive(features, settings);
  const ghosting = settings[GHOST_MASTER] === true;
  const liking = settings[AUTOLIKE_MASTER] === true;
  const panelId = `igf-panel-${category.id}`;

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-raised">
      <h3>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors duration-150 ease-out hover:bg-line/40"
        >
          <span className={activeCount > 0 ? 'text-accent' : 'text-faint'}>
            <Icon name={category.icon} className="h-[17px] w-[17px]" />
          </span>
          <span className="t-section min-w-0 flex-1 truncate text-ink">
            {tr(lang, `category.${category.id}`, category.label)}
          </span>
          {activeCount > 0 ? (
            <span className="t-meta rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
              {activeCount} {t(lang, 'active')}
            </span>
          ) : null}
          <span
            className={[
              'text-faint transition-transform duration-200 ease-out',
              open ? 'rotate-180' : 'rotate-0',
            ].join(' ')}
          >
            <Icons.chevron className="h-4 w-4" />
          </span>
        </button>
      </h3>

      <div
        id={panelId}
        hidden={!open}
        className="border-t border-line px-3 pb-2 pt-1"
      >
        {features.map((feature) => (
          <FeatureRow
            key={feature.id}
            feature={feature}
            value={settings[feature.id]}
            onChange={(value) => onChange(feature.id, value)}
            lang={lang}
            gated={
              (isGhostSignal(feature.id) && !ghosting) ||
              (isAutoLikeOption(feature.id) && !liking)
            }
          />
        ))}
        {footer}
      </div>
    </section>
  );
}
