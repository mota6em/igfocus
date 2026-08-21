import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  FEATURES,
  activeCount,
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
     whichever language is on screen. */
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

  if (!ready) return <div className="h-[320px]" aria-busy="true" />;

  return (
    // Chrome caps popups at 600px tall — the shell owns that budget and the
    // feature list absorbs whatever is left over.
    <div className="flex max-h-[600px] min-h-[320px] flex-col bg-surface">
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
          <PresetBar settings={settings} onApply={updateSettings} lang={lang} />
          <SearchBar value={query} onChange={setQuery} lang={lang} />

          <div className="scroll-area min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
            {filtered.length === 0 ? (
              <div className="px-3 py-10 text-center">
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
              filtered.map(({ category, features }) => (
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
                    category.id !== 'stories'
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
              ))
            )}
            {/* Only when the list is whole: a search is a request for matches,
                and the partners board isn't one of them. */}
            {searching ? null : <PartnersCard lang={lang} />}
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-line px-3 py-2">
            <span className="t-help">
              {t(lang, 'nActiveOfM', { n: activeTotal, m: FEATURES.length })}
            </span>
            <button
              type="button"
              disabled={isDefault}
              onClick={() => updateSettings({ ...DEFAULT_SETTINGS })}
              className="t-help flex items-center gap-1 rounded px-1 py-0.5 transition-colors duration-150 ease-out hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
            >
              <Icons.undo className="h-[13px] w-[13px]" />
              {t(lang, 'reset')}
            </button>
          </div>
        </>
      )}

      <Footer lang={lang} />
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
