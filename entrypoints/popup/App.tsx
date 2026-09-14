import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  RELOAD_ON_ENABLE,
  type Category,
  type FeatureValue,
  type Settings,
} from '@/src/config/features';
import {
  collapsedItem,
  enabledItem,
  langItem,
  pausedUntilItem,
  settingsItem,
  themeItem,
  unsendLogItem,
  withDefaults,
  type ThemeName,
} from '@/src/lib/storage';
import { dirOf, t, type LangCode } from '@/src/lib/i18n';
import { Header } from '@/src/components/Header';
import { Footer } from '@/src/components/Footer';
import { OffState } from '@/src/components/OffState';
import { StatusCard } from '@/src/components/StatusCard';
import { ModeList } from '@/src/components/ModeList';
import { SettingsList } from '@/src/components/SettingsList';
import { AutoLikeMeter } from '@/src/components/AutoLikeMeter';
import { FocusMeter } from '@/src/components/FocusMeter';
import { FoundersWall } from '@/src/components/FoundersWall';
import { Icons } from '@/src/components/Icons';
import { UnsendLog, UnsendSummary } from '@/src/components/UnsendLog';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER } from '@/src/config/autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER, type UnsendRecord } from '@/src/config/unsend';
import { EXPORT_AVAILABLE } from '@/src/config/chat';
import { FOCUS_MASTER } from '@/src/config/focus';
import { MEDIA_AUDIO, MEDIA_ORIGINS } from '@/src/config/media';
import { PAUSE_MS } from '@/src/config/quiet-copy';

/*
 * The popup, top to bottom: is it on, what is it doing, the three modes,
 * every switch under six headings, the founders' row, and the footer. One
 * column, because a control panel that needs two is a control panel with too
 * much in it — and the first question it has to answer is "what is happening
 * to my Instagram right now", which no grid of switches answers.
 */
export default function App() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [lang, setLang] = useState<LangCode>('en');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [pausedUntil, setPausedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState('');
  const [unsent, setUnsent] = useState<UnsendRecord[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      enabledItem.getValue(),
      settingsItem.getValue(),
      themeItem.getValue(),
      langItem.getValue(),
      collapsedItem.getValue(),
      pausedUntilItem.getValue(),
    ]).then(([savedEnabled, savedSettings, savedTheme, savedLang, savedCollapsed, savedPause]) => {
      setEnabled(savedEnabled);
      setSettings(withDefaults(savedSettings));
      setTheme(savedTheme);
      setLang(savedLang);
      setCollapsed(savedCollapsed);
      setPausedUntil(savedPause);
      setReady(true);
    });
  }, []);
  useEffect(() => {
    void unsendLogItem.getValue().then(setUnsent);
    return unsendLogItem.watch((value) => setUnsent(value ?? []));
  }, []);
  // A pause taken on the page itself shows up here, and counts down here.
  useEffect(() => pausedUntilItem.watch((value) => setPausedUntil(value ?? 0)), []);
  useEffect(() => {
    if (pausedUntil <= now) return undefined;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [pausedUntil, now]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  useEffect(() => {
    document.documentElement.dir = dirOf(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  function updateSettings(next: Settings) {
    setNotice('');
    if (RELOAD_ON_ENABLE.some((id) => settings[id] !== true && next[id] === true)) {
      setNotice(t(lang, 'reloadsHint'));
    }
    setSettings(next);
    void settingsItem.setValue(next);
  }

  function updateFeature(id: string, value: FeatureValue) {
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

  function setPause(until: number) {
    setPausedUntil(until);
    setNow(Date.now());
    void pausedUntilItem.setValue(until);
  }

  function toggleSection(id: string) {
    const next = collapsed.includes(id)
      ? collapsed.filter((value) => value !== id)
      : [...collapsed, id];
    setCollapsed(next);
    void collapsedItem.setValue(next);
  }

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

  function footerFor(category: Category) {
    if (category.id === 'focus') {
      return settings[FOCUS_MASTER] === true ? (
        <FocusMeter settings={settings} lang={lang} />
      ) : (
        <p className="t-help mt-1 pb-1">{t(lang, 'focusOff')}</p>
      );
    }
    if (category.id === 'unsend') {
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
    if (category.id === 'archive') {
      return EXPORT_AVAILABLE ? undefined : <PatchNote text={t(lang, 'chatPatch')} />;
    }
    if (category.id !== 'autolike') return undefined;
    if (!AUTOLIKE_AVAILABLE) return <PatchNote text={t(lang, 'autoLikePatch')} />;
    return settings[AUTOLIKE_MASTER] === true ? <AutoLikeMeter lang={lang} /> : undefined;
  }

  if (!ready) return <div className="h-[600px]" aria-busy="true" />;

  const paused = pausedUntil > now;

  return (
    <div className="relative flex h-[600px] flex-col bg-surface">
      <Header enabled={enabled} paused={paused} onToggleEnabled={toggleEnabled} lang={lang} />

      {!enabled ? (
        <OffState onTurnOn={toggleEnabled} lang={lang} />
      ) : (
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
          <StatusCard
            settings={settings}
            lang={lang}
            pausedUntil={pausedUntil}
            now={now}
            onPause={() => setPause(Date.now() + PAUSE_MS)}
            onResume={() => setPause(0)}
          />

          {notice ? (
            <p className="t-help mx-4 mt-2 flex items-start gap-2 rounded-lg bg-accent/[0.07] px-3 py-2 text-ink/80">
              <span className="mt-[1px] shrink-0 text-accent">
                <Icons.info className="h-[13px] w-[13px]" />
              </span>
              <span className="min-w-0 flex-1">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice('')}
                aria-label={t(lang, 'close')}
                className="shrink-0 rounded p-0.5 text-faint transition-colors duration-150 ease-out hover:text-ink"
              >
                <Icons.close className="h-[13px] w-[13px]" />
              </button>
            </p>
          ) : null}

          <ModeList settings={settings} onChange={updateSettings} lang={lang} />

          <SettingsList
            settings={settings}
            onChange={updateFeature}
            onReset={() => updateSettings({ ...DEFAULT_SETTINGS })}
            lang={lang}
            collapsed={collapsed}
            onToggleSection={toggleSection}
            query={query}
            onQuery={setQuery}
            inputRef={searchRef}
            footerFor={footerFor}
          />
        </div>
      )}

      <FoundersWall lang={lang} />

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

      <Footer lang={lang} onSelectLang={selectLang} theme={theme} onToggleTheme={toggleTheme} />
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
    <div className="mb-1 mt-1 flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/[0.07] px-2.5 py-2">
      <span className="mt-[1px] shrink-0 text-accent">
        <Icons.wrench className="h-[14px] w-[14px]" />
      </span>
      <p className="t-help text-ink/80">{text}</p>
    </div>
  );
}
