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
import { activeOn, receipts, sumDays, type Daily } from '@/src/config/stats';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icon, Icons } from './Icons';
import { MODE_BY_ID } from '@/src/config/modes';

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
  /** Switched on but IGFocus has not done anything on Instagram yet. */
  awaiting: boolean;
  onPause: () => void;
  onResume: () => void;
  onQuiet: (origin: HTMLElement) => void;
  onOpenInstagram: () => void;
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
  awaiting,
  onPause,
  onResume,
  onQuiet,
  onOpenInstagram,
}: TodayCardProps) {
  const anything = FEATURES.some((feature) => isCounted(feature, settings));

  // Nothing on yet: one button, the mode most people install IGFocus for.
  if (!anything) {
    return (
      <section className="igf-ig mx-4 mt-3 rounded-2xl p-[1.5px]" aria-labelledby="igf-suggest" data-card="suggest">
        <div className="rounded-[15px] bg-surface px-3.5 py-3">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="igf-ig grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white">
              <Icon name={MODE_BY_ID.quiet.icon} className="h-[17px] w-[17px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p id="igf-suggest" className="t-section igf-ig-text">
                {t(lang, 'suggestTitle')}
              </p>
              <p className="t-help mt-0.5">{t(lang, 'suggestBody')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={(event) => onQuiet(event.currentTarget)}
            className="igf-ig mt-2.5 w-full rounded-xl px-3 py-2 text-[13px] font-semibold text-white transition-opacity duration-150 ease-out hover:opacity-90"
          >
            {t(lang, 'suggestCta')}
          </button>
          <p className="t-help mt-1.5 text-center">{t(lang, 'suggestOr')}</p>
        </div>
      </section>
    );
  }

  // Switched on, nothing to show yet: the result is on Instagram, not here.
  if (awaiting && !(pausedUntil > now)) {
    return (
      <section
        className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/[0.06] px-3.5 py-3"
        aria-labelledby="igf-bridge"
        data-card="bridge"
      >
        <span aria-hidden="true" className="text-[20px] leading-none">
          👉
        </span>
        <div className="min-w-0 flex-1">
          <p id="igf-bridge" className="t-section text-ink">
            {t(lang, 'bridgeTitle')}
          </p>
          <p className="t-help mt-0.5">{t(lang, 'bridgeBody')}</p>
        </div>
        <button
          type="button"
          onClick={onOpenInstagram}
          className="igf-ig t-label shrink-0 rounded-lg px-2.5 py-1.5 font-semibold text-white transition-opacity duration-150 ease-out hover:opacity-90"
        >
          {t(lang, 'bridgeCta')}
        </button>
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

  // Measured time saved leads; without it, what IGFocus did this week.
  const line = savedLine(settings, focus, today, lang) || weekLine(settings, daily, focus, today, lang);
  const week = daysUpTo(today, WEEK_DAYS).map((key) => activeOn(daily, focus, key));
  const activeDays = week.filter(Boolean).length;

  return (
    <section className="mx-4 mt-3 rounded-2xl border border-line bg-raised px-3 py-2" data-card="week">
    <div className="flex items-center gap-2.5">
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
    </div>
      <div className="mt-1.5 flex items-center gap-2 border-t border-line pt-1.5">
        <span className="flex shrink-0 items-center gap-[3px]" aria-hidden="true">
          {week.map((on, index) => (
            <span
              key={index}
              data-day={on ? 'on' : 'off'}
              className={[
                'h-[7px] w-[7px] rounded-full',
                on ? 'igf-ig' : 'bg-track',
                index === week.length - 1 ? 'ring-1 ring-ink/30 ring-offset-1 ring-offset-raised' : '',
              ].join(' ')}
            />
          ))}
        </span>
        <span className="t-help min-w-0 flex-1 truncate">{t(lang, 'weekStrip', { n: activeDays })}</span>
      </div>
      {settings[FOCUS_MASTER] !== true ? <p className="t-help mt-1 text-faint">{t(lang, 'weekTimeHint')}</p> : null}
    </section>
  );
}

/**
 * Time saved, only where it was measured: Time mode on, a full week before
 * this one to compare with, and less of it this week. Nothing is estimated —
 * with Time off there is no number, and the card says how to get one.
 */
export function savedLine(settings: Settings, focus: FocusDays, today: string, lang: LangCode): string {
  if (settings[FOCUS_MASTER] !== true) return '';
  const { thisWeek, lastWeek } = compareWeeks(focus, today);
  const less = lastWeek - thisWeek;
  if (lastWeek <= 0 || less < 60_000) return '';
  return t(lang, 'timeSaved', { time: formatDuration(less, lang) });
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
