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
  unsendLogItem,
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
import { UnsendLog, UnsendSummary } from '@/src/components/UnsendLog';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER } from '@/src/config/autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER, type UnsendRecord } from '@/src/config/unsend';
import { EXPORT_AVAILABLE } from '@/src/config/chat';
import { MEDIA_AUDIO, MEDIA_ORIGINS } from '@/src/config/media';

export default function App() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [lang, setLang] = useState<LangCode>('en');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [unsent, setUnsent] = useState<UnsendRecord[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [notice, setNotice] = useState('');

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
    void unsendLogItem.getValue().then(setUnsent);
    return unsendLogItem.watch((value) => setUnsent(value ?? []));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  useEffect(() => {
    document.documentElement.dir = dirOf(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  function updateSettings(next: Settings) {
    setSettings(next);
    void settingsItem.setValue(next);
  }

  function updateFeature(id: string, value: FeatureValue) {
    setNotice('');
    if (id === MEDIA_AUDIO && value === true) {
      void grantMediaAccess().then((granted) => {
        updateSettings({ ...settings, [id]: granted });
        if (!granted) setNotice(t(lang, 'mediaPermission'));
      });
      return;
    }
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
  function cardFooter(categoryId: string) {
    if (categoryId === 'unsend') {
      if (!UNSEND_AVAILABLE) return <PatchNote text={t(lang, 'unsendPatch')} />;
      return (
        <UnsendSummary
          records={unsent}
          armed={settings[UNSEND_MASTER] === true}
          lang={lang}
          onOpen={() => setLogOpen(true)}
        />
      );
    }
    if (categoryId === 'archive') {
      return EXPORT_AVAILABLE ? undefined : <PatchNote text={t(lang, 'chatPatch')} />;
    }
    if (categoryId !== 'autolike') return undefined;
    if (!AUTOLIKE_AVAILABLE) return <PatchNote text={t(lang, 'autoLikePatch')} />;
    return settings[AUTOLIKE_MASTER] === true ? <AutoLikeMeter lang={lang} /> : undefined;
  }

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
            open={searching || !collapsed.includes(category.id)}
            onToggleOpen={() => toggleCategory(category.id)}
            onChange={updateFeature}
            lang={lang}
            footer={cardFooter(category.id)}
          />
        ))}
      </Column>
    );
  }
  if (!ready) return <div className="h-[600px]" aria-busy="true" />;

  return (
    <div className="relative flex h-[600px] flex-col bg-surface">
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

          {notice ? (
            <p className="t-help shrink-0 border-b border-line bg-accent/[0.07] px-3 py-2 text-ink/80">
              {notice}
            </p>
          ) : null}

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
            <div className="grid min-h-0 flex-1 grid-cols-2">
              {renderColumn('primary')}
              {renderColumn('unique', 'border-s border-line')}
            </div>
          )}
        </>
      )}
      <PartnersCard lang={lang} />

      {logOpen ? (
        <UnsendLog
          records={unsent}
          lang={lang}
          onClear={() => {
            setUnsent([]);
            void unsendLogItem.setValue([]);
          }}
          onClose={() => setLogOpen(false)}
        />
      ) : null}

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
async function grantMediaAccess(): Promise<boolean> {
  try {
    const permissions = { origins: [...MEDIA_ORIGINS] };
    if (await browser.permissions.contains(permissions)) return true;
    return await browser.permissions.request(permissions);
  } catch {
    return false;
  }
}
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
