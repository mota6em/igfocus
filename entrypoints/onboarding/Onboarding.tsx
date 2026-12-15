import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, type Settings } from '@/src/config/features';
import { MODE_BY_ID, modeState, setMode, type ModeId } from '@/src/config/modes';
import { say, type PageText } from '@/src/config/page-copy';
import { dirOf, t, tr, type LangCode } from '@/src/lib/i18n';
import {
  firstRunDoneItem,
  langItem,
  settingsItem,
  themeItem,
  withDefaults,
} from '@/src/lib/storage';
import { STATS_CHECK } from '@/src/lib/messages';
import { Logo } from '@/src/components/Logo';
import { Icons } from '@/src/components/Icons';
import { LanguageMenu } from '@/src/components/LanguageMenu';
import { confetti } from '@/src/lib/confetti';
import { markOn, markOnboarded } from '@/src/config/journey';
import { updateJourney } from '@/src/lib/journey';

// Quiet first and already ticked: the whole setup is one click on the button.
const GOALS: { id: ModeId; emoji: string; title: keyof PageText }[] = [
  { id: 'quiet', emoji: '🙈', title: 'goalQuiet' },
  { id: 'ghost', emoji: '👻', title: 'goalGhost' },
  { id: 'time', emoji: '⏱️', title: 'goalTime' },
  { id: 'save', emoji: '📥', title: 'goalSave' },
];
const SUGGESTED: ModeId = 'quiet';

const IG_URL = 'https://www.instagram.com/';

/* A link that names a goal (#save from the page card) picks that one; otherwise Quiet. */
function initialPick(): Set<ModeId> {
  const hash = location.hash.replace('#', '');
  return new Set([GOALS.some((goal) => goal.id === hash) ? (hash as ModeId) : SUGGESTED]);
}

export default function Onboarding() {
  const [lang, setLang] = useState<LangCode>('en');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [picked, setPicked] = useState<Set<ModeId>>(initialPick);
  const [stage, setStage] = useState<'pick' | 'done'>('pick');
  const [saveDenied, setSaveDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    void Promise.all([langItem.getValue(), settingsItem.getValue(), themeItem.getValue()]).then(
      ([savedLang, savedSettings, theme]) => {
        const loaded = withDefaults(savedSettings);
        setLang(savedLang);
        setSettings(loaded);
        document.documentElement.classList.toggle('dark', theme === 'dark');
        // Opened again after setup: show what is on, not the suggestion.
        const on = GOALS.filter((goal) => modeState(loaded, MODE_BY_ID[goal.id]) === 'on').map((goal) => goal.id);
        if (on.length > 0) setPicked((current) => new Set([...(location.hash ? current : []), ...on]));
      },
    );
  }, []);

  useEffect(() => {
    document.documentElement.dir = dirOf(lang);
    document.documentElement.lang = lang;
    document.title = `IGFocus — ${say(lang, 'firstTitle')}`;
  }, [lang]);

  useEffect(() => {
    if (stage !== 'done') return;
    titleRef.current?.focus();
    const timer = setTimeout(() => confetti(window.innerWidth / 2, window.innerHeight * 0.32, 140, 1.6), 120);
    return () => clearTimeout(timer);
  }, [stage]);

  function chooseLang(next: LangCode) {
    setLang(next);
    void langItem.setValue(next);
  }

  function toggle(id: ModeId) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function apply(grantSave: Promise<boolean> | null) {
    setBusy(true);
    const granted = grantSave ? await grantSave : false;
    let next = settings;
    for (const goal of GOALS) {
      if (!picked.has(goal.id)) continue;
      if (goal.id === 'save' && !granted) continue;
      next = setMode(next, MODE_BY_ID[goal.id], true);
    }
    await firstRunDoneItem.setValue(true);
    await settingsItem.setValue(next);
    setSettings(next);
    const now = Date.now();
    await updateJourney((journey) =>
      next === settings ? markOnboarded(journey, now) : markOn(journey, 'onboarding', now),
    );
    browser.runtime.sendMessage({ type: STATS_CHECK }).catch(() => undefined);
    setSaveDenied(picked.has('save') && !granted);
    setBusy(false);
    setStage('done');
  }

  function go() {
    if (picked.size === 0 || busy) return;
    const grantSave = picked.has('save') ? requestDownloads() : null;
    void apply(grantSave);
  }

  function retrySave() {
    void requestDownloads().then(async (granted) => {
      if (!granted) return;
      const next = setMode(settings, MODE_BY_ID.save, true);
      await settingsItem.setValue(next);
      setSettings(next);
      setSaveDenied(false);
      confetti(window.innerWidth / 2, window.innerHeight * 0.4, 60, 1.2);
    });
  }

  async function skip() {
    await updateJourney((journey) => markOnboarded(journey, Date.now()));
    await openInstagram();
  }

  const onModes = GOALS.filter((goal) => modeState(settings, MODE_BY_ID[goal.id]) === 'on');

  return (
    <div className="relative min-h-screen bg-surface text-ink">
      <div className="ob-aura" aria-hidden="true" />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[880px] flex-col px-6 pb-10 pt-6">
        <header className="flex items-center gap-3">
          <Logo className="h-9 w-9" />
          <span className="text-[17px] font-semibold tracking-[-0.01em]">IGFocus</span>
          <span className="ms-auto">
            <LanguageMenu lang={lang} onSelect={chooseLang} />
          </span>
        </header>

        {stage === 'pick' ? (
          <main className="flex flex-1 flex-col items-center pt-10 text-center">
            <p className="ob-rise inline-flex items-center gap-1.5 rounded-full border border-line bg-raised/80 px-3 py-1 text-[12px] font-semibold text-muted">
              <span className="grid h-4 w-4 place-items-center rounded-full bg-[#16a34a] text-white">
                <Icons.check className="h-[11px] w-[11px]" />
              </span>
              {t(lang, 'obInstalled')}
            </p>
            <h1
              className="ob-rise mt-5 max-w-[640px] text-[38px] font-bold leading-[1.1] tracking-[-0.025em] max-sm:text-[30px]"
              style={{ animationDelay: '60ms' }}
            >
              {t(lang, 'obTitle')}
            </h1>
            <p className="ob-rise mt-3 max-w-[520px] text-[15px] leading-relaxed text-muted" style={{ animationDelay: '120ms' }}>
              {t(lang, 'obSub')}
            </p>

            <div className="ob-rise mt-8 grid w-full max-w-[720px] grid-cols-2 gap-3 max-sm:grid-cols-1" style={{ animationDelay: '180ms' }}>
              {GOALS.map((goal) => {
                const on = picked.has(goal.id);
                return (
                  <button
                    key={goal.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(goal.id)}
                    className="ob-goal relative flex items-start gap-3.5 rounded-2xl border-[1.5px] border-line bg-surface/90 p-4 text-start"
                  >
                    <span
                      aria-hidden="true"
                      className={[
                        'ob-emoji grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[24px] leading-none',
                        on ? 'igf-ig' : 'bg-raised',
                      ].join(' ')}
                    >
                      {goal.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold leading-snug">
                        {say(lang, goal.title)}
                        {goal.id === SUGGESTED ? (
                          <span className="igf-ig rounded-full px-2 py-[1px] text-[11px] font-semibold text-white">
                            {t(lang, 'obRecommended')}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 block text-[13px] leading-snug text-muted">
                        {tr(lang, `mode.${goal.id}.hint`, MODE_BY_ID[goal.id].hint)}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={[
                        'grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors duration-150',
                        on ? 'igf-ig border-transparent text-white' : 'border-line text-transparent',
                      ].join(' ')}
                    >
                      <Icons.check className="h-[13px] w-[13px]" />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="ob-rise mt-8 flex flex-col items-center gap-3" style={{ animationDelay: '240ms' }}>
              <button
                type="button"
                onClick={go}
                disabled={picked.size === 0 || busy}
                className="ob-cta inline-flex min-w-[240px] items-center justify-center gap-2 rounded-2xl px-7 py-3.5 text-[16px] font-semibold text-white shadow-[0_18px_40px_-16px_rgba(214,41,118,0.75)]"
              >
                {picked.size === 0 ? say(lang, 'firstPick') : say(lang, 'firstGo')}
                {picked.size > 0 ? (
                  <span className="rounded-full bg-white/25 px-2 py-0.5 text-[13px] tabular-nums">{picked.size}</span>
                ) : null}
              </button>
              {picked.has('save') ? (
                <p className="max-w-[420px] text-[12.5px] leading-snug text-muted">{t(lang, 'obSaveNote')}</p>
              ) : null}
              <button type="button" onClick={() => void skip()} className="text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">
                {t(lang, 'obSkip')}
              </button>
            </div>

            <p className="mt-auto flex items-center gap-2 pt-10 text-[12.5px] text-muted">
              <Icons.check className="h-[13px] w-[13px] text-[#16a34a]" />
              {t(lang, 'obPrivacy')}
            </p>
          </main>
        ) : (
          <main className="flex flex-1 flex-col items-center pt-12 text-center">
            <span aria-hidden="true" className="ob-rise text-[52px] leading-none">
              🎉
            </span>
            <h1
              ref={titleRef}
              tabIndex={-1}
              className="ob-rise mt-4 text-[38px] font-bold leading-[1.1] tracking-[-0.025em] outline-none focus-visible:ring-0 focus-visible:ring-offset-0 max-sm:text-[30px]"
            >
              {t(lang, 'obDoneTitle')}
            </h1>
            <p className="ob-rise mt-3 max-w-[520px] text-[15px] leading-relaxed text-muted" style={{ animationDelay: '60ms' }}>
              {t(lang, 'obDoneBody')}
            </p>
            {onModes.length > 0 ? (
              <ul className="ob-rise mt-5 flex flex-wrap justify-center gap-2" style={{ animationDelay: '120ms' }}>
                {onModes.map((goal) => (
                  <li
                    key={goal.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] font-semibold"
                  >
                    <span aria-hidden="true">{goal.emoji}</span>
                    {tr(lang, `mode.${goal.id}`, MODE_BY_ID[goal.id].label)}
                  </li>
                ))}
              </ul>
            ) : null}

            {saveDenied ? (
              <div className="ob-rise mt-5 flex max-w-[520px] items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-3 text-start">
                <span aria-hidden="true" className="text-[20px]">
                  📥
                </span>
                <p className="flex-1 text-[13px] leading-snug text-muted">{t(lang, 'obSaveDenied')}</p>
                <button
                  type="button"
                  onClick={retrySave}
                  className="shrink-0 rounded-xl bg-accent px-3 py-2 text-[13px] font-semibold text-accent-ink"
                >
                  {t(lang, 'downloadGrant')}
                </button>
              </div>
            ) : null}

            <section
              className="ob-rise mt-8 w-full max-w-[560px] rounded-3xl border border-line bg-surface/90 p-5 text-start shadow-[0_24px_60px_-30px_rgba(0,0,0,0.35)]"
              style={{ animationDelay: '180ms' }}
              aria-labelledby="ob-pin"
            >
              <div className="flex items-start gap-4">
                <PinPicture />
                <div className="min-w-0 flex-1">
                  <h2 id="ob-pin" className="text-[16px] font-semibold">
                    📌 {t(lang, 'obPinTitle')}
                  </h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{t(lang, 'obPinBody')}</p>
                </div>
              </div>
            </section>

            <button
              type="button"
              onClick={() => void openInstagram()}
              className="ob-cta ob-rise mt-8 inline-flex min-w-[260px] items-center justify-center gap-2 rounded-2xl px-7 py-3.5 text-[16px] font-semibold text-white shadow-[0_18px_40px_-16px_rgba(214,41,118,0.75)]"
              style={{ animationDelay: '240ms' }}
            >
              {t(lang, 'obOpen')}
              <span aria-hidden="true" className="rtl:-scale-x-100">
                →
              </span>
            </button>
            <button
              type="button"
              onClick={() => setStage('pick')}
              className="mt-3 text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              {t(lang, 'obChange')}
            </button>
          </main>
        )}
      </div>
    </div>
  );
}

function PinPicture() {
  return (
    <div aria-hidden="true" className="w-[132px] shrink-0 rounded-2xl border border-line bg-raised p-2.5">
      <div className="flex items-center justify-end gap-1.5">
        <span className="h-2 w-8 rounded-full bg-line" />
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-line bg-surface text-[14px]">🧩</span>
      </div>
      <div className="mt-2 rounded-xl border border-line bg-surface p-1.5 shadow-sm">
        <div className="flex items-center gap-1.5 rounded-lg bg-raised px-1.5 py-1">
          <Logo className="h-4 w-4" />
          <span className="flex-1 truncate text-[10px] font-semibold">IGFocus</span>
          <span className="ob-pin grid h-5 w-5 place-items-center rounded-full igf-ig text-[10px]">📌</span>
        </div>
        <div className="mt-1 h-2 w-16 rounded-full bg-line/80" />
      </div>
    </div>
  );
}

function requestDownloads(): Promise<boolean> {
  try {
    return browser.permissions.request({ permissions: ['downloads'] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

async function openInstagram() {
  try {
    const tabs = await browser.tabs.query({ url: '*://*.instagram.com/*' });
    const tab = tabs.find((candidate) => /^https?:\/\/([\w-]+\.)*instagram\.com\//.test(candidate.url ?? ''));
    if (tab?.id !== undefined) {
      await browser.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
      const self = await browser.tabs.getCurrent();
      if (self?.id !== undefined) await browser.tabs.remove(self.id);
      return;
    }
  } catch {
  }
  location.href = IG_URL;
}
