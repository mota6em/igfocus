import { useEffect, useState } from 'react';
import {
  FOCUS_LIMIT,
  dayKey,
  formatDays,
  formatDistance,
  formatDuration,
  limitMsOf,
  longDayLabel,
  overLimit,
  percentOf,
  recentDays,
  streakOf,
  usageOf,
  weekdayLabel,
  type FocusDays,
} from '@/src/config/focus';
import type { Settings } from '@/src/config/features';
import { focusDaysItem, focusStateItem, type LangCode } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';
import { Icons } from './Icons';

const CHART_HEIGHT = 46;
const CONFIRM_MS = 4000;

/**
 * The week, at the size of a card footer.
 *
 * Everything here is read from storage and re-read as the worker writes it, so
 * a popup left open while you scroll counts up in front of you.
 */
/** Sixty days of minutes, kept current as the worker writes them. */
export function useFocusDays(): { days: FocusDays; setDays: (days: FocusDays) => void; now: number } {
  const [days, setDays] = useState<FocusDays>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void focusDaysItem.getValue().then(setDays);
    const unwatch = focusDaysItem.watch((value) => setDays(value ?? {}));
    const tick = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      unwatch();
      clearInterval(tick);
    };
  }, []);

  return { days, setDays, now };
}

export function FocusMeter({ settings, lang }: { settings: Settings; lang: LangCode }) {
  const { days, setDays, now } = useFocusDays();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return undefined;
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  const today = dayKey(now);
  const week = recentDays(days, today);
  const limit = limitMsOf(settings[FOCUS_LIMIT]);
  const usage = usageOf(days, today);
  const over = overLimit(usage.ms, limit);
  const streak = streakOf(days, today, limit);
  const busiest = Math.max(...week.map((day) => day.ms), limit, 1);
  const seen = week.some((day) => day.ms > 0);

  async function forget() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setDays({});
    await Promise.all([focusDaysItem.setValue({}), focusStateItem.removeValue()]);
  }

  return (
    <div className="mt-1 rounded-lg border border-line bg-surface px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="t-label text-ink">{t(lang, 'focusToday')}</span>
        <span className={['t-label tabular-nums', over ? 'text-warn' : 'text-ink'].join(' ')}>
          {limit > 0
            ? t(lang, 'focusOfLimit', {
                time: formatDuration(usage.ms, lang),
                limit: formatDuration(limit, lang),
              })
            : formatDuration(usage.ms, lang)}
        </span>
      </div>

      {limit > 0 ? (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-track">
          <div
            className={[
              'h-full rounded-full transition-[width] duration-500 ease-out',
              over ? 'bg-warn' : 'bg-accent',
            ].join(' ')}
            style={{ width: `${percentOf(usage.ms, limit)}%` }}
          />
        </div>
      ) : null}

      <div
        role="img"
        aria-label={`${t(lang, 'focusWeek')}: ${week
          .map((day) => `${longDayLabel(day.key, lang)} ${formatDuration(day.ms, lang)}`)
          .join(', ')}`}
        className="relative mt-2.5 flex items-end justify-between gap-1"
        style={{ height: `${CHART_HEIGHT}px` }}
      >
        {limit > 0 ? (
          /* Where the line you drew falls across the week. */
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-warn/45"
            style={{ bottom: `${Math.min(100, (limit / busiest) * 100)}%` }}
          />
        ) : null}

        {week.map((day) => {
          const share = (day.ms / busiest) * 100;
          const height = day.ms === 0 ? 2 : Math.max(3, (share / 100) * CHART_HEIGHT);
          const past = limit > 0 && day.ms > limit;
          return (
            <span
              key={day.key}
              title={`${longDayLabel(day.key, lang)} · ${formatDuration(day.ms, lang)}`}
              className="flex min-w-0 flex-1 justify-center"
            >
              <span
                className={[
                  'w-full rounded-[3px] transition-[height] duration-500 ease-out',
                  day.ms === 0
                    ? 'bg-line'
                    : past
                      ? 'bg-warn/80'
                      : day.today
                        ? 'bg-accent'
                        : // Dark mode needs more of the accent to read as a bar
                          // at all against the raised surface behind it.
                          'bg-accent/35 dark:bg-accent/55',
                ].join(' ')}
                style={{ height: `${height}px` }}
              />
            </span>
          );
        })}
      </div>

      <div aria-hidden="true" className="mt-1 flex justify-between gap-1">
        {week.map((day) => (
          <span
            key={day.key}
            className={[
              't-meta min-w-0 flex-1 text-center normal-case tracking-normal',
              day.today ? 'text-ink' : '',
            ].join(' ')}
          >
            {weekdayLabel(day.key, lang)}
          </span>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-1.5">
        <span className="t-help min-w-0 truncate">
          {seen
            ? t(lang, 'focusScrolled', { distance: formatDistance(usage.px, lang) })
            : t(lang, 'focusNothingYet')}
        </span>
        <button
          type="button"
          onClick={() => void forget()}
          className={[
            't-help shrink-0 rounded px-1 py-0.5 transition-colors duration-150 ease-out',
            confirming ? 'text-warn' : 'hover:text-ink',
          ].join(' ')}
        >
          {t(lang, confirming ? 'focusForgetSure' : 'focusForget')}
        </button>
      </div>

      {streak > 1 ? (
        <p className="t-help mt-1 flex items-center gap-1 text-accent">
          <Icons.flame className="h-[12px] w-[12px] shrink-0" />
          {t(lang, 'focusStreak', { days: formatDays(streak, lang) })}
        </p>
      ) : limit === 0 ? (
        <p className="t-help mt-1">{t(lang, 'focusSetLimit')}</p>
      ) : null}
    </div>
  );
}
