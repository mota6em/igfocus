import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  FEATURES,
  activeCount,
  featuresIn,
  type ColumnId,
  type FeatureValue,
  type Settings,
} from '@/src/config/features';
import {
  collapsedItem,
  enabledItem,
  langItem,
  settingsItem,
  themeItem,
  withDefaults,
  type ThemeName,
} from '@/src/lib/storage';
import { dirOf, t, tr, type LangCode } from '@/src/lib/i18n';
import { Header } from '@/src/components/Header';
import { Footer } from '@/src/components/Footer';
import { OffState } from '@/src/components/OffState';
import { PresetBar } from '@/src/components/PresetBar';
import { SearchBar } from '@/src/components/SearchBar';
import { Column } from '@/src/components/Column';
import { CategoryCard } from '@/src/components/CategoryCard';
import { AutoLikeMeter } from '@/src/components/AutoLikeMeter';
import { PartnersCard } from '@/src/components/PartnersCard';
import { Icons } from '@/src/components/Icons';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER } from '@/src/config/autolike';

export default function App() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [lang, setLang] = useState<LangCode>('en');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue(),
      themeItem.getValue(),
      langItem.getValue(),
      collapsedItem.getValue(),
    ]).then(([savedEnabled, savedSettings, savedTheme, savedLang, savedCollapsed]) => {
      setEnabled(savedEnabled);
      setSettings(withDefaults(savedSettings));
      setTheme(savedTheme);
      setLang(savedLang);
      setCollapsed(savedCollapsed);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Arabic needs the whole popup mirrored, not just its strings swapped.
  useEffect(() => {
    document.documentElement.dir = dirOf(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  /* Writes go straight to storage; the content script watches the same keys. */

  function updateSettings(next: Settings) {
    setSettings(next);
    void settingsItem.setValue(next);
  }

  function updateFeature(id: string, value: FeatureValue) {
    updateSettings({ ...settings, [id]: value });
  }

  function toggleEnabled() {
    const next = !enabled;
    setEnabled(next);
    void enabledItem.setValue(next);
  }

  function toggleTheme() {
    const next: ThemeName = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void themeItem.setValue(next);
  }

  function selectLang(next: LangCode) {
    setLang(next);
    void langItem.setValue(next);
  }

  function toggleCategory(id: string) {
    const next = collapsed.includes(id)
      ? collapsed.filter((value) => value !== id)
      : [...collapsed, id];
    setCollapsed(next);
    void collapsedItem.setValue(next);
  }

  /* Search matches the label, the description, and the category name, in
     whichever language is on screen. It runs across both columns at once —
     you shouldn't have to know which side a feature lives on to find it. */
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return CATEGORIES.map((category) => {
      const categoryName = tr(lang, `category.${category.id}`, category.label);
      const features = FEATURES.filter((feature) => {
        if (feature.category !== category.id) return false;
        if (!needle) return true;
        const haystack = [
          tr(lang, `feature.${feature.id}`, feature.label),
          feature.label,
          feature.description ?? '',
          categoryName,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
      return { category, features };
    }).filter((group) => group.features.length > 0);
  }, [query, lang]);

  const searching = query.trim().length > 0;
  const activeTotal = activeCount(FEATURES, settings);
  const isDefault = FEATURES.every((f) => settings[f.id] === DEFAULT_SETTINGS[f.id]);

  function renderColumn(column: ColumnId, className?: string) {
    const groups = filtered.filter((group) => group.category.column === column);
    const primary = column === 'primary';

    return (
      <Column
        className={className}
        title={t(lang, primary ? 'columnPrimary' : 'columnUnique')}
        hint={t(lang, primary ? 'columnPrimaryHint' : 'columnUniqueHint')}
        active={activeCount(featuresIn(column), settings)}
        lang={lang}
        empty={groups.length === 0}
      >
        {groups.map(({ category, features }) => (
          <CategoryCard
            key={category.id}
            category={category}
            features={features}
            settings={settings}
            // A search is a request to see the matches, not to go hunting
            // for them behind collapsed headers.
            open={searching || !collapsed.includes(category.id)}
            onToggleOpen={() => toggleCategory(category.id)}
            onChange={updateFeature}
            lang={lang}
            footer={
              category.id !== 'autolike'
                ? undefined
                : // While Auto-Like is under patch the meter would only
                  // ever read zero, so the card says why instead.
                  !AUTOLIKE_AVAILABLE
                  ? <PatchNote text={t(lang, 'autoLikePatch')} />
                  : settings[AUTOLIKE_MASTER] === true
                    ? <AutoLikeMeter lang={lang} />
                    : undefined
            }
          />
        ))}
      </Column>
    );
  }

  // Chrome caps popups at 600px tall. Taking the whole budget rather than
  // growing into it keeps the two columns the same height as each other, which
  // is the only reason a split layout reads as one thing.
  if (!ready) return <div className="h-[600px]" aria-busy="true" />;

  return (
    <div className="flex h-[600px] flex-col bg-surface">
      <Header
        enabled={enabled}
        onToggleEnabled={toggleEnabled}
        theme={theme}
        onToggleTheme={toggleTheme}
        lang={lang}
        onSelectLang={selectLang}
      />

      {!enabled ? (
        <OffState onTurnOn={toggleEnabled} lang={lang} />
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-2.5">
            <SearchBar value={query} onChange={setQuery} lang={lang} className="w-[236px]" />
            <PresetBar
              settings={settings}
              onApply={updateSettings}
              lang={lang}
              className="ms-auto"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-3 text-center">
              <p className="t-section mb-1 text-ink">
                {t(lang, 'noResults')} “{query.trim()}”
              </p>
              <p className="t-help mb-3">{t(lang, 'noResultsHint')}</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="t-label rounded-lg border border-line px-3 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
              >
                {t(lang, 'clearSearch')}
              </button>
            </div>
          ) : (
            /* The split: the everyday switches on one side, the things only
               IGFocus does on the other. A hairline, not a gap — they are two
               halves of one panel, not two panels. */
            <div className="grid min-h-0 flex-1 grid-cols-2">
              {renderColumn('primary')}
              {renderColumn('unique', 'border-s border-line')}
            </div>
          )}
        </>
      )}

      {/* Always, whatever else is on screen — including while IGFocus is off. */}
      <PartnersCard lang={lang} />

      <Footer
        lang={lang}
        status={
          enabled
            ? {
                active: activeTotal,
                total: FEATURES.length,
                isDefault,
                onReset: () => updateSettings({ ...DEFAULT_SETTINGS }),
              }
            : undefined
        }
      />
    </div>
  );
}

/** The note a card carries while one of its features is offline for a patch. */
function PatchNote({ text }: { text: string }) {
  return (
    <div className="mt-1 flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/[0.07] px-2.5 py-2">
      <span className="mt-[1px] shrink-0 text-accent">
        <Icons.wrench className="h-[14px] w-[14px]" />
      </span>
      <p className="t-help text-ink/80">{text}</p>
    </div>
  );
}
