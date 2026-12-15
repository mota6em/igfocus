import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  FEATURES,
  isCounted,
  type Category,
  type FeatureValue,
  type Settings,
} from '@/src/config/features';
import {
  collapsedItem,
  enabledItem,
  firstRunDoneItem,
  journeyItem,
  langItem,
  pausedUntilItem,
  pinHintDismissedItem,
  settingsItem,
  themeItem,
  unlocksItem,
  unsendLogItem,
  withDefaults,
  type ThemeName,
} from '@/src/lib/storage';
import { dirOf, t, type LangCode } from '@/src/lib/i18n';
import { Header } from '@/src/components/Header';
import { Footer } from '@/src/components/Footer';
import { OffState } from '@/src/components/OffState';
import { TodayCard } from '@/src/components/TodayCard';
import { ReviewAsk } from '@/src/components/ReviewAsk';
import { HealthNote } from '@/src/components/HealthNote';
import { ModeTiles } from '@/src/components/ModeTiles';
import { Achievements } from '@/src/components/Achievements';
import { SettingsList } from '@/src/components/SettingsList';
import { AutoLikeMeter } from '@/src/components/AutoLikeMeter';
import { FocusMeter, useFocusDays } from '@/src/components/FocusMeter';
import { FoundersWall } from '@/src/components/FoundersWall';
import { Icons } from '@/src/components/Icons';
import { UnsendLog, UnsendSummary } from '@/src/components/UnsendLog';
import { useStats } from '@/src/components/useStats';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER } from '@/src/config/autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER, type UnsendRecord } from '@/src/config/unsend';
import { FOCUS_MASTER, dayKey, usageOf } from '@/src/config/focus';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD, MEDIA_ORIGINS } from '@/src/config/media';
import { PAUSE_MS } from '@/src/config/quiet-copy';
import { snapshotOf, streakOn } from '@/src/config/stats';
import { STATS_CHECK } from '@/src/lib/messages';
import { confetti, confettiFrom } from '@/src/lib/confetti';
import { awaitingResult, markOn, type Journey, type OnFrom } from '@/src/config/journey';
import { MODE_BY_ID, setMode } from '@/src/config/modes';
import { readJourney, updateJourney } from '@/src/lib/journey';
import { openInstagram } from '@/src/lib/open-instagram';

function checkAchievements() {
  browser.runtime.sendMessage({ type: STATS_CHECK }).catch(() => undefined);
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeName>('dark');
  const [lang, setLang] = useState<LangCode>('en');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [pausedUntil, setPausedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState('');
  const [unsent, setUnsent] = useState<UnsendRecord[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [needsDownloads, setNeedsDownloads] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const { daily, totals, unlocks, loaded } = useStats();
  const { days: focusDays, now: clock } = useFocusDays();
  const celebrated = useRef(false);
  const [pinHint, setPinHint] = useState(false);
  const [journey, setJourney] = useState<Journey | null>(null);

  useEffect(() => {
    void readJourney().then(setJourney);
    return journeyItem.watch((value) => setJourney(value));
  }, []);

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

  // Settings sync between browsers; a permission granted on one does not
  // follow them. A save switch that arrives here already on — from another
  // machine, or from before downloads became optional — has no grant in this
  // browser, and every save would fail until it is asked for here.
  useEffect(() => {
    if (!ready || !SAVE_FEATURES.some((id) => settings[id] === true)) {
      setNeedsDownloads(false);
      return undefined;
    }
    let live = true;
    void hasDownloads().then((granted) => {
      if (live) setNeedsDownloads(!granted);
    });
    return () => {
      live = false;
    };
  }, [ready, settings]);

  useEffect(() => {
    if (ready) checkAchievements();
  }, [ready]);

  useEffect(() => {
    const action = browser.action as unknown as
      | { getUserSettings?: () => Promise<{ isOnToolbar?: boolean }> }
      | undefined;
    if (!action?.getUserSettings) return;
    void Promise.all([action.getUserSettings(), pinHintDismissedItem.getValue()])
      .then(([user, dismissed]) => setPinHint(user?.isOnToolbar === false && !dismissed))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!loaded || celebrated.current) return;
    const fresh = Object.entries(unlocks).filter(([, unlock]) => unlock && unlock.seen !== true);
    if (fresh.length === 0) return;
    celebrated.current = true;
    const burst = setTimeout(() => confetti(window.innerWidth / 2, 150, 90, 1.4), 250);
    const settle = setTimeout(() => {
      void unlocksItem.getValue().then((current) => {
        const next = { ...current };
        for (const [id] of fresh) {
          const unlock = next[id as keyof typeof next];
          if (unlock) next[id as keyof typeof next] = { ...unlock, seen: true };
        }
        return unlocksItem.setValue(next);
      });
    }, 4000);
    return () => {
      clearTimeout(burst);
      clearTimeout(settle);
    };
  }, [loaded, unlocks]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  useEffect(() => {
    document.documentElement.dir = dirOf(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  function commitSettings(next: Settings, from: OnFrom = 'popup') {
    setNotice('');
    setSettings(next);
    void settingsItem.setValue(next).then(checkAchievements);
    void firstRunDoneItem.setValue(true);
    if (FEATURES.some((feature) => isCounted(feature, next))) {
      void updateJourney((current) => markOn(current, from, Date.now()));
    }
  }

  function changeMode(next: Settings, origin: HTMLElement | null, from: OnFrom = 'popup') {
    void updateSettings(next, from).then((done) => {
      if (done && origin) confettiFrom(origin);
    });
  }

  // Every path that turns a save switch on — a mode, a section, the MP3
  // extractor — asks for downloads here, inside the click that threw it.
  function updateSettings(next: Settings, from: OnFrom = 'popup'): Promise<boolean> {
    if (!SAVE_FEATURES.some((id) => settings[id] !== true && next[id] === true)) {
      commitSettings(next, from);
      return Promise.resolve(true);
    }
    return grantAccess({ permissions: ['downloads'] }).then((granted) => {
      if (granted) commitSettings(next, from);
      else setNotice(t(lang, 'downloadPermission'));
      return granted;
    });
  }

  function updateFeature(id: string, value: FeatureValue) {
    if (id === MEDIA_AUDIO && value === true) {
      void grantAccess({ permissions: ['downloads'], origins: [...MEDIA_ORIGINS] }).then(
        (granted) => {
          commitSettings({ ...settings, [id]: granted });
          if (!granted) setNotice(t(lang, 'mediaPermission'));
        },
      );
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
      if (!UNSEND_AVAILABLE) return undefined;
      return (
        <UnsendSummary
          records={unsent}
          armed={settings[UNSEND_MASTER] === true}
          lang={lang}
          onOpen={() => setLogOpen(true)}
        />
      );
    }
    if (category.id !== 'autolike' || !AUTOLIKE_AVAILABLE) return undefined;
    return settings[AUTOLIKE_MASTER] === true ? <AutoLikeMeter lang={lang} /> : undefined;
  }

  if (!ready) return <div className="h-[600px]" aria-busy="true" />;

  const paused = pausedUntil > now;
  const today = dayKey(clock);
  const snapshot = snapshotOf(settings, daily, totals, focusDays, today);

  return (
    <div className="relative flex h-[600px] flex-col bg-surface">
      <Header enabled={enabled} paused={paused} onToggleEnabled={toggleEnabled} lang={lang} />

      {!enabled ? (
        <OffState onTurnOn={toggleEnabled} lang={lang} />
      ) : (
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
          <TodayCard
            settings={settings}
            lang={lang}
            pausedUntil={pausedUntil}
            now={now}
            today={today}
            daily={daily}
            focus={focusDays}
            streak={streakOn(daily, focusDays, today)}
            awaiting={journey !== null && awaitingResult(journey, FEATURES.some((f) => isCounted(f, settings)))}
            onPause={() => setPause(Date.now() + PAUSE_MS)}
            onResume={() => setPause(0)}
            onQuiet={(origin) => changeMode(setMode(settings, MODE_BY_ID.quiet, true), origin, 'suggest')}
            onOpenInstagram={() => void openInstagram().then(() => window.close())}
          />

          <HealthNote lang={lang} />

          <ReviewAsk
            lang={lang}
            anythingOn={FEATURES.some((f) => isCounted(f, settings))}
            wins={Object.keys(unlocks).length}
          />

          {pinHint && FEATURES.some((f) => isCounted(f, settings)) ? (
            <section className="mx-4 mt-2 flex items-center gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-2.5">
              <span aria-hidden="true" className="shrink-0 text-[15px] leading-none">
                📌
              </span>
              <p className="t-help min-w-0 flex-1 text-ink/80">{t(lang, 'pinHint')}</p>
              <button
                type="button"
                onClick={() => {
                  setPinHint(false);
                  void pinHintDismissedItem.setValue(true);
                }}
                aria-label={t(lang, 'close')}
                className="shrink-0 rounded p-0.5 text-faint transition-colors duration-150 ease-out hover:text-ink"
              >
                <Icons.close className="h-[13px] w-[13px]" />
              </button>
            </section>
          ) : null}

          {needsDownloads ? (
            <section className="mx-4 mt-2 flex items-center gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-2.5">
              <span className="shrink-0 text-accent">
                <Icons.save className="h-[15px] w-[15px]" />
              </span>
              <p className="t-help min-w-0 flex-1 text-ink/80">{t(lang, 'downloadGrantHint')}</p>
              <button
                type="button"
                onClick={() => {
                  void grantAccess({ permissions: ['downloads'] }).then((granted) =>
                    setNeedsDownloads(!granted),
                  );
                }}
                className="t-help shrink-0 whitespace-nowrap rounded-lg bg-accent px-2.5 py-1.5 font-medium text-accent-ink transition-opacity duration-150 ease-out hover:opacity-90"
              >
                {t(lang, 'downloadGrant')}
              </button>
            </section>
          ) : null}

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

          <ModeTiles
            settings={settings}
            onChange={changeMode}
            lang={lang}
            today={daily[today] ?? {}}
            focusMs={usageOf(focusDays, today).ms}
          />

          <Achievements lang={lang} snapshot={snapshot} unlocks={unlocks} />

          <SettingsList
            settings={settings}
            onChange={updateFeature}
            onReset={() => void updateSettings({ ...DEFAULT_SETTINGS })}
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

const SAVE_FEATURES = [MEDIA_DOWNLOAD, MEDIA_AUDIO, MEDIA_BATCH];

/* Where the permissions API is missing, there is nothing to ask for — so say yes. */
async function hasDownloads(): Promise<boolean> {
  try {
    return await browser.permissions.contains({ permissions: ['downloads'] });
  } catch {
    return true;
  }
}

async function grantAccess(
  permissions: Parameters<typeof browser.permissions.request>[0],
): Promise<boolean> {
  try {
    // Straight to request: it answers true without a prompt when already
    // granted, and an await before it can cost Chrome the click it needs.
    return await browser.permissions.request(permissions);
  } catch {
    return false;
  }
}
