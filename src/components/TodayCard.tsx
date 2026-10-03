import { FEATURES, isCounted, type Settings } from '@/src/config/features';
import {
  FOCUS_MASTER,
  WEEK_DAYS,
  compareWeeks,
  daysUpTo,
  formatDays,
  formatDuration,
  type FocusDays,
} from '@/src/config/focus';
import { receipts, sumDays, type Daily } from '@/src/config/stats';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';

const PAUSED_BY = new Set(['feed', 'stories', 'messages', 'social', 'appearance', 'data']);

export function hidingOn(settings: Settings): boolean {
  return FEATURES.some((feature) => PAUSED_BY.has(feature.category) && isCounted(feature, settings));
}

interface TodayCardProps {
  settings: Settings;
  lang: LangCode;
  pausedUntil: number;
  now: number;
  today: string;
  daily: Daily;
  focus: FocusDays;
  streak: number;
  onPause: () => void;
  onResume: () => void;
}

export function TodayCard({
  settings,
  lang,
  pausedUntil,
  now,
  today,
  daily,
  focus,
  streak,
  onPause,
  onResume,
}: TodayCardProps) {
  const anything = FEATURES.some((feature) => isCounted(feature, settings));

  if (!anything) {
    return (
      <section className="igf-ig mx-4 mt-3 rounded-2xl p-[1.5px]">
        <div className="flex items-center gap-3 rounded-[15px] bg-surface px-3.5 py-3">
          <span aria-hidden="true" className="igf-float text-[22px] leading-none">
            ✨
          </span>
          <div className="min-w-0 flex-1">
            <p className="t-section igf-ig-text">{t(lang, 'startTitle')}</p>
            <p className="t-help mt-0.5">{t(lang, 'startBody')}</p>
          </div>
        </div>
      </section>
    );
  }

  if (pausedUntil > now) {
    return (
      <section className="mx-4 mt-3 rounded-2xl border border-hold/40 bg-hold/[0.07] px-3.5 py-3">
        <div className="flex items-center gap-3">
          <span className="text-hold">
            <Icons.pause className="h-[17px] w-[17px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="t-section text-ink">
              {t(lang, 'pausedFor', { time: countdown(pausedUntil - now) })}
            </p>
            <p className="t-help">{t(lang, 'pausedNote')}</p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="t-label shrink-0 rounded-lg bg-ink px-2.5 py-1.5 font-medium text-surface transition-opacity duration-150 ease-out hover:opacity-85"
          >
            {t(lang, 'resume')}
          </button>
        </div>
      </section>
    );
  }

  const line = weekLine(settings, daily, focus, today, lang);

  return (
    <section className="mx-4 mt-3 flex items-center gap-2.5 rounded-2xl border border-line bg-raised px-3 py-2">
      {streak > 0 ? (
        <span
          title={t(lang, 'streakTip', { days: formatDays(streak, lang) })}
          className="igf-streak flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-bold tabular-nums text-white"
        >
          <span aria-hidden="true">🔥</span>
          {streak}
          <span className="sr-only">{t(lang, 'streakTip', { days: formatDays(streak, lang) })}</span>
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="t-section block text-ink">{t(lang, 'focusToday')}</span>
        {line ? <span className="t-help block truncate">{line}</span> : null}
      </span>
      {hidingOn(settings) ? (
        <button
          type="button"
          onClick={onPause}
          title={t(lang, 'pausedNote')}
          className="t-help flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
        >
          <Icons.pause className="h-[12px] w-[12px]" />
          {t(lang, 'pause15')}
        </button>
      ) : null}
    </section>
  );
}

function weekLine(settings: Settings, daily: Daily, focus: FocusDays, today: string, lang: LangCode): string {
  if (settings[FOCUS_MASTER] === true) {
    const { thisWeek, change } = compareWeeks(focus, today);
    if (thisWeek > 0) {
      const time = formatDuration(thisWeek, lang);
      if (change === null) return t(lang, 'weekOnly', { time });
      const pct = Math.round(Math.abs(change) * 100);
      if (pct === 0) return t(lang, 'weekSame', { time });
      return t(lang, change < 0 ? 'weekLess' : 'weekMore', { time, pct });
    }
  }
  const week = sumDays(daily, daysUpTo(today, WEEK_DAYS));
  const parts: string[] = [];
  if (week.hidden > 0) parts.push(t(lang, 'weekHidden', { n: week.hidden }));
  if (receipts(week) > 0) parts.push(t(lang, 'weekGhost', { n: receipts(week) }));
  if (week.saved > 0) parts.push(t(lang, 'weekSaved', { n: week.saved }));
  return parts.join(' · ');
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
