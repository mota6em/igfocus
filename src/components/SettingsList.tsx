import { useMemo } from 'react';
import {
  DEFAULT_SETTINGS,
  FEATURES,
  activeCount,
  isAutoLikeOption,
  isCounted,
  isFocusOption,
  type Category,
  type Feature,
  type FeatureValue,
  type Settings,
} from '@/src/config/features';
import { SECTIONS, sectionCategories, type Section } from '@/src/config/sections';
import { GHOST_MASTER, isGhostSignal } from '@/src/config/ghost';
import { AUTOLIKE_MASTER } from '@/src/config/autolike';
import { FOCUS_MASTER } from '@/src/config/focus';
import { t, tr, type LangCode } from '@/src/lib/i18n';
import { Icon, Icons } from './Icons';
import { FeatureRow } from './FeatureRow';
import { SearchBar } from './SearchBar';

interface SettingsListProps {
  settings: Settings;
  onChange: (id: string, value: FeatureValue) => void;
  onReset: () => void;
  lang: LangCode;
  collapsed: string[];
  onToggleSection: (id: string) => void;
  query: string;
  onQuery: (value: string) => void;
  inputRef?: React.RefObject<HTMLInputElement>;
  /** Anything a section shows under its rows: the week chart, the unsend log. */
  footerFor: (category: Category) => React.ReactNode;
}

/**
 * Every switch in the product, under six headings, shut until asked for.
 *
 * The modes above do the usual set; this is the rest, for the person who
 * wants the feed but not the comments, or the clock but no limit. Search
 * flattens it: type and the headings stand open showing only what matched.
 */
export function SettingsList({
  settings,
  onChange,
  onReset,
  lang,
  collapsed,
  onToggleSection,
  query,
  onQuery,
  inputRef,
  footerFor,
}: SettingsListProps) {
  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;

  const groups = useMemo(() => {
    return SECTIONS.map((section) => {
      const categories = sectionCategories(section)
        .map((category) => {
          const categoryName = tr(lang, `category.${category.id}`, category.label);
          const features = FEATURES.filter((feature) => {
            if (feature.category !== category.id) return false;
            if (!needle) return true;
            const haystack = [
              tr(lang, `feature.${feature.id}`, feature.label),
              feature.label,
              feature.description ?? '',
              categoryName,
              tr(lang, `section.${section.id}`, section.label),
            ]
              .join(' ')
              .toLowerCase();
            return haystack.includes(needle);
          });
          return { category, features };
        })
        .filter((group) => group.features.length > 0);
      return { section, categories };
    }).filter((group) => group.categories.length > 0);
  }, [needle, lang]);

  const matches = groups.reduce(
    (total, group) =>
      total + group.categories.reduce((sum, category) => sum + category.features.length, 0),
    0,
  );
  const onCount = activeCount(FEATURES, settings);
  const isDefault = FEATURES.every((f) => settings[f.id] === DEFAULT_SETTINGS[f.id]);

  return (
    <section className="mt-5 px-4 pb-4" aria-labelledby="igf-settings">
      <div className="flex items-center gap-2 px-0.5">
        <h2 id="igf-settings" className="t-section text-ink">
          {t(lang, 'allSettings')}
        </h2>
        {onCount > 0 ? (
          <span className="t-meta rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
            {t(lang, 'nOn', { n: onCount })}
          </span>
        ) : null}
        <button
          type="button"
          disabled={isDefault}
          onClick={onReset}
          className="t-help ms-auto flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
        >
          <Icons.undo className="h-[13px] w-[13px]" />
          {t(lang, 'reset')}
        </button>
      </div>

      <SearchBar value={query} onChange={onQuery} lang={lang} inputRef={inputRef} className="mt-2" />

      {/* Search is a filter, not a page: say out loud what it left. */}
      <p aria-live="polite" className="sr-only">
        {searching ? t(lang, 'nMatches', { n: matches }) : ''}
      </p>

      {groups.length === 0 ? (
        <div className="px-1 py-6 text-center">
          <p className="t-section mb-1 text-ink">
            {t(lang, 'noResults')} “{query.trim()}”
          </p>
          <p className="t-help mb-3">{t(lang, 'noResultsHint')}</p>
          <button
            type="button"
            onClick={() => onQuery('')}
            className="t-label rounded-lg border border-line px-3 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
          >
            {t(lang, 'clearSearch')}
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          {groups.map(({ section, categories }) => (
            <SectionCard
              key={section.id}
              section={section}
              categories={categories}
              settings={settings}
              open={searching || !collapsed.includes(section.id)}
              onToggleOpen={() => onToggleSection(section.id)}
              onChange={onChange}
              lang={lang}
              footerFor={footerFor}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SectionCard({
  section,
  categories,
  settings,
  open,
  onToggleOpen,
  onChange,
  lang,
  footerFor,
}: {
  section: Section;
  categories: { category: Category; features: Feature[] }[];
  settings: Settings;
  open: boolean;
  onToggleOpen: () => void;
  onChange: (id: string, value: FeatureValue) => void;
  lang: LangCode;
  footerFor: (category: Category) => React.ReactNode;
}) {
  const features = categories.flatMap((group) => group.features);
  const on = features.filter((feature) => isCounted(feature, settings)).length;
  const ghosting = settings[GHOST_MASTER] === true;
  const liking = settings[AUTOLIKE_MASTER] === true;
  const counting = settings[FOCUS_MASTER] === true;
  const panelId = `igf-section-${section.id}`;
  const soon = section.id === 'soon';

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-raised">
      <h3>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-start transition-colors duration-150 ease-out hover:bg-line/40"
        >
          <span className={on > 0 ? 'text-accent' : soon ? 'text-faint' : 'text-muted'}>
            <Icon name={section.icon} className="h-[17px] w-[17px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className={['t-section block truncate', soon ? 'text-muted' : 'text-ink'].join(' ')}>
              {tr(lang, `section.${section.id}`, section.label)}
            </span>
            <span className="t-help block truncate">
              {tr(lang, `section.${section.id}.hint`, section.hint)}
            </span>
          </span>
          {on > 0 ? (
            <span className="t-meta shrink-0 rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
              {t(lang, 'nOn', { n: on })}
            </span>
          ) : null}
          <span
            className={[
              'shrink-0 text-faint transition-transform duration-200 ease-out',
              open ? 'rotate-180' : 'rotate-0',
            ].join(' ')}
          >
            <Icons.chevron className="h-4 w-4" />
          </span>
        </button>
      </h3>

      <div id={panelId} hidden={!open} className="border-t border-line px-3 pb-2 pt-1">
        {soon ? (
          /* Nothing here can be switched, so nothing here is a switch: the
             names, and the word that says why. */
          <ul>
            {categories.map(({ category }) => (
              <li key={category.id} className="flex items-center gap-2.5 py-2">
                <span className="text-faint">
                  <Icon name={category.icon} className="h-[15px] w-[15px]" />
                </span>
                <span className="t-label min-w-0 flex-1 truncate text-muted">
                  {tr(lang, `category.${category.id}`, category.label)}
                </span>
                <span className="t-meta shrink-0 rounded border border-line px-1 py-[1px] leading-[14px]">
                  {t(lang, 'comingSoon')}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {!soon && categories.map(({ category, features: rows }, index) => (
          <div key={category.id} className={index > 0 ? 'mt-1 border-t border-line pt-1' : ''}>
            {categories.length > 1 ? (
              <p className="t-meta pt-1.5">{tr(lang, `category.${category.id}`, category.label)}</p>
            ) : null}
            {rows.map((feature) => (
              <FeatureRow
                key={feature.id}
                feature={feature}
                value={settings[feature.id]}
                onChange={(value) => onChange(feature.id, value)}
                lang={lang}
                gated={
                  (isGhostSignal(feature.id) && !ghosting) ||
                  (isAutoLikeOption(feature.id) && !liking) ||
                  (isFocusOption(feature.id) && !counting)
                }
              />
            ))}
            {footerFor(category)}
          </div>
        ))}
      </div>
    </section>
  );
}
