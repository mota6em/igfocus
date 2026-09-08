import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  FEATURES,
  activeCount,
  featuresIn,
  isCounted,
  type ColumnId,
  type FeatureValue,
  type Settings,
} from '@/src/config/features';
import {
  collapsedItem,
  enabledItem,
  hintSeenItem,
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
import { FocusMeter } from '@/src/components/FocusMeter';
import { PartnersCard } from '@/src/components/PartnersCard';
import { Icons } from '@/src/components/Icons';
import { UnsendLog, UnsendSummary } from '@/src/components/UnsendLog';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER } from '@/src/config/autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER, type UnsendRecord } from '@/src/config/unsend';
import { EXPORT_AVAILABLE } from '@/src/config/chat';
import { FOCUS_MASTER } from '@/src/config/focus';
import { MEDIA_AUDIO, MEDIA_ORIGINS } from '@/src/config/media';

export default function App() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [lang, setLang] = useState<LangCode>('en');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [unsent, setUnsent] = useState<UnsendRecord[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [hintSeen, setHintSeen] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue(),
      themeItem.getValue(),
      langItem.getValue(),
      collapsedItem.getValue(),
      hintSeenItem.getValue(),
    ]).then(([savedEnabled, savedSettings, savedTheme, savedLang, savedCollapsed, savedHint]) => {
      setEnabled(savedEnabled);
      setSettings(withDefaults(savedSettings));
      setTheme(savedTheme);
      setLang(savedLang);
      setCollapsed(savedCollapsed);
      setHintSeen(savedHint);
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
  const dismissHint = useCallback(() => {
    setHintSeen(true);
    void hintSeenItem.setValue(true);
  }, []);

  function setCollapsedIds(next: string[]) {
    setCollapsed(next);
    void collapsedItem.setValue(next);
  }

  function toggleCategory(id: string) {
    dismissHint();
    setCollapsedIds(
      collapsed.includes(id) ? collapsed.filter((value) => value !== id) : [...collapsed, id],
    );
  }

  /** Open or shut a whole column at once, leaving the other one alone. */
  function toggleColumn(column: ColumnId, open: boolean) {
    dismissHint();
    const ids: string[] = CATEGORIES.filter((category) => category.column === column).map(
      (category) => category.id,
    );
    setCollapsedIds(
      open ? collapsed.filter((id) => !ids.includes(id)) : [...new Set([...collapsed, ...ids])],
    );
  }
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return CATEGORIES.map((category) => {
      const categoryName = tr(lang, `category.${category.id}`, category.label);
      const features = FEATURES.filter((feature) => {
        if (feature.category !== category.id) return false;
        if (onlyActive && !isCounted(feature, settings)) return false;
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
  }, [query, lang, onlyActive, settings]);

  const searching = query.trim().length > 0;
  const filtering = searching || onlyActive;
  const matches = filtered.reduce((total, group) => total + group.features.length, 0);
  const activeTotal = activeCount(FEATURES, settings);
  const isDefault = FEATURES.every((f) => settings[f.id] === DEFAULT_SETTINGS[f.id]);

  /*
   * A popup is a small window with one text field in it, so the two keys that
   * matter are the two a search box owns everywhere else: "/" to get to it and
   * Escape to get out. Escape would otherwise shut the whole popup, which is a
   * surprising amount to lose for clearing a search.
   */
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (event.key === 'Escape') {
        if (logOpen) {
          event.preventDefault();
          setLogOpen(false);
        } else if (query) {
          event.preventDefault();
          setQuery('');
        }
        return;
      }
      if (typing) return;
      if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [logOpen, query]);
  function cardFooter(categoryId: string) {
    if (categoryId === 'focus') {
      return settings[FOCUS_MASTER] === true ? (
        <FocusMeter settings={settings} lang={lang} />
      ) : (
        <p className="t-help mt-1">{t(lang, 'focusOff')}</p>
      );
    }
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
    const openable = groups.some((group) => collapsed.includes(group.category.id));

    return (
      <Column
        className={className}
        title={t(lang, primary ? 'columnPrimary' : 'columnUnique')}
        hint={t(lang, primary ? 'columnPrimaryHint' : 'columnUniqueHint')}
        active={activeCount(featuresIn(column), settings)}
        lang={lang}
        empty={groups.length === 0}
        allOpen={!openable}
        onToggleAll={filtering ? undefined : () => toggleColumn(column, openable)}
      >
        {groups.map(({ category, features }) => (
          <CategoryCard
            key={category.id}
            category={category}
            features={features}
            settings={settings}
            open={filtering || !collapsed.includes(category.id)}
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
          <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
            <SearchBar
              value={query}
              onChange={setQuery}
              lang={lang}
              inputRef={searchRef}
              className="w-[216px]"
            />
            <ActiveFilter
              on={onlyActive}
              count={activeTotal}
              lang={lang}
              onToggle={() => {
                dismissHint();
                setOnlyActive((value) => !value);
              }}
            />
            <PresetBar
              settings={settings}
              onApply={(next) => {
                dismissHint();
                updateSettings(next);
              }}
              lang={lang}
              className="ms-auto"
            />
          </div>

          {/* Search is a filter, not a page: say out loud what it left. */}
          <p aria-live="polite" className="sr-only">
            {filtering ? t(lang, 'nMatches', { n: matches }) : ''}
          </p>

          {notice ? (
            <p className="t-help shrink-0 border-b border-line bg-accent/[0.07] px-3 py-2 text-ink/80">
              {notice}
            </p>
          ) : null}

          {!hintSeen && !filtering ? (
            <p className="t-help flex shrink-0 items-center gap-2 border-b border-line px-3 py-1.5">
              <span className="min-w-0 flex-1 truncate text-ink/75">{t(lang, 'firstRunHint')}</span>
              <button
                type="button"
                onClick={dismissHint}
                aria-label={t(lang, 'close')}
                className="shrink-0 rounded p-0.5 text-faint transition-colors duration-150 ease-out hover:text-ink"
              >
                <Icons.close className="h-[13px] w-[13px]" />
              </button>
            </p>
          ) : null}

          {filtered.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-3 text-center">
              <p className="t-section mb-1 text-ink">
                {searching ? `${t(lang, 'noResults')} “${query.trim()}”` : t(lang, 'noneActive')}
              </p>
              <p className="t-help mb-3">
                {searching ? t(lang, 'noResultsHint') : t(lang, 'noneActiveHint')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setOnlyActive(false);
                }}
                className="t-label rounded-lg border border-line px-3 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
              >
                {t(lang, searching ? 'clearSearch' : 'showAll')}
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

/**
 * "Show me only what is on."
 *
 * With every card shut on the first open, the one question the popup could not
 * answer without opening all eleven of them was which switches are already
 * thrown. This is that answer, next to the count it belongs to.
 */
function ActiveFilter({
  on,
  count,
  lang,
  onToggle,
}: {
  on: boolean;
  count: number;
  lang: LangCode;
  onToggle: () => void;
}) {
  const label = t(lang, on ? 'showAll' : 'showActive');
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={label}
      aria-label={label}
      className={[
        'flex shrink-0 items-center gap-1 rounded-lg border px-2 py-[7px] transition-colors duration-150 ease-out',
        on
          ? 'border-accent bg-accent text-accent-ink'
          : 'border-line bg-raised text-muted hover:border-accent/40 hover:text-ink',
      ].join(' ')}
    >
      <Icons.check className="h-[14px] w-[14px]" />
      <span className="text-[12px] font-medium leading-tight tabular-nums">{count}</span>
    </button>
  );
}
