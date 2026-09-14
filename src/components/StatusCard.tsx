import { useEffect, useState } from 'react';
import { FEATURES, isCounted, type Settings } from '@/src/config/features';
import {
  FOCUS_LIMIT,
  FOCUS_MASTER,
  compareWeeks,
  dayKey,
  formatDuration,
  limitMsOf,
  overLimit,
  usageOf,
  weekCount,
  type FocusDays,
} from '@/src/config/focus';
import { GHOST_MASTER } from '@/src/config/ghost';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD } from '@/src/config/media';
import { SECTIONS, sectionFeatures } from '@/src/config/sections';
import { ghostBlockedItem } from '@/src/lib/storage';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';
import { useFocusDays } from './FocusMeter';

interface StatusCardProps {
  settings: Settings;
  lang: LangCode;
  /** When the pause ends, or 0. */
  pausedUntil: number;
  now: number;
  onPause: () => void;
  onResume: () => void;
}

const HIDE = SECTIONS.find((section) => section.id === 'hide')!;
const LOOK = SECTIONS.find((section) => section.id === 'look')!;

/** The switches a pause stands down: everything that changes the page itself. */
export function hidingCount(settings: Settings): number {
  return [...sectionFeatures(HIDE), ...sectionFeatures(LOOK)].filter((feature) =>
    isCounted(feature, settings),
  ).length;
}

/** Receipts stopped, per day, kept current as the background counts them. */
function useGhostBlocked(): Record<string, number> {
  const [days, setDays] = useState<Record<string, number>>({});
  useEffect(() => {
    void ghostBlockedItem.getValue().then(setDays);
    return ghostBlockedItem.watch((value) => setDays(value ?? {}));
  }, []);
  return days;
}

/**
 * The second question, answered in a few lines: what is IGFocus doing right
 * now, and what has it done?
 *
 * Not a count of switches — "5 of 37 active" says nothing a person can act on
 * — but one line per thing that is on, each with the evidence under it: how
 * much is hidden, how many receipts Ghost Mode has stopped this week, where
 * today's minutes stand and how the week compares with the last. Most of
 * what the product does is invisible by design; this is where it shows.
 *
 * Beside the hiding line sits the one temporary control the product has: a
 * quarter of an hour of Instagram exactly as Instagram made it, with Ghost
 * Mode and the timer left running, because those are not what anybody
 * pausing wants back.
 */
export function StatusCard({ settings, lang, pausedUntil, now, onPause, onResume }: StatusCardProps) {
  const { days } = useFocusDays();
  const blocked = useGhostBlocked();
  const paused = pausedUntil > now;
  const hidden = hidingCount(settings);
  const ghost = settings[GHOST_MASTER] === true;
  const timing = settings[FOCUS_MASTER] === true;
  const saving = [MEDIA_DOWNLOAD, MEDIA_AUDIO, MEDIA_BATCH].some((id) => settings[id] === true);
  const anything = FEATURES.some((feature) => isCounted(feature, settings));

  if (!anything) {
    return (
      <section className="mx-4 mt-3 rounded-xl border border-dashed border-line px-3.5 py-3">
        <p className="t-section text-ink">{t(lang, 'nothingOnTitle')}</p>
        <p className="t-help mt-0.5">{t(lang, 'nothingOnBody')}</p>
      </section>
    );
  }

  if (paused) {
    return (
      <section className="mx-4 mt-3 rounded-xl border border-hold/40 bg-hold/[0.07] px-3.5 py-3">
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

  const today = dayKey(now);
  const usage = usageOf(days, today);
  const limit = limitMsOf(settings[FOCUS_LIMIT]);
  const over = overLimit(usage.ms, limit);
  const todayText =
    limit > 0
      ? t(lang, 'focusOfLimit', {
          time: formatDuration(usage.ms, lang),
          limit: formatDuration(limit, lang),
        })
      : formatDuration(usage.ms, lang);
  const stopped = weekCount(blocked, today);

  return (
    <section className="mx-4 mt-3 rounded-xl border border-accent/25 bg-accent/[0.05] px-3.5 py-2">
      <ul>
        {hidden > 0 ? (
          <Line icon={<Icons.eyeOff className="h-[14px] w-[14px]" />} text={t(lang, 'nHidden', { n: hidden })}>
            <button
              type="button"
              onClick={onPause}
              title={t(lang, 'pausedNote')}
              className="t-help flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
            >
              <Icons.pause className="h-[12px] w-[12px]" />
              {t(lang, 'pause15')}
            </button>
          </Line>
        ) : null}
        {ghost ? (
          <Line
            icon={<Icons.ghost className="h-[14px] w-[14px]" />}
            text={t(lang, 'ghostArmed')}
            note={stopped > 0 ? t(lang, 'ghostStopped', { n: stopped }) : t(lang, 'ghostIdle')}
          />
        ) : null}
        {timing ? (
          <Line
            icon={<Icons.timer className="h-[14px] w-[14px]" />}
            text={todayText}
            tone={over ? 'warn' : undefined}
            note={weekLine(days, today, lang)}
          />
        ) : null}
        {saving ? (
          <Line icon={<Icons.save className="h-[14px] w-[14px]" />} text={t(lang, 'savingOn')} />
        ) : null}
      </ul>
    </section>
  );
}

/** "3h 12m this week · 28% less than last week", or as much of that as there is to say. */
function weekLine(days: FocusDays, today: string, lang: LangCode): string {
  const { thisWeek, change } = compareWeeks(days, today);
  const time = formatDuration(thisWeek, lang);
  if (change === null) return t(lang, 'weekOnly', { time });
  const pct = Math.round(Math.abs(change) * 100);
  if (pct === 0) return t(lang, 'weekSame', { time });
  return t(lang, change < 0 ? 'weekLess' : 'weekMore', { time, pct });
}

function Line({
  icon,
  text,
  note,
  tone,
  children,
}: {
  icon: React.ReactNode;
  text: string;
  note?: string;
  tone?: 'warn';
  children?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2.5 py-1">
      <span className={['shrink-0', tone === 'warn' ? 'text-warn' : 'text-accent'].join(' ')}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={[
            't-label block truncate tabular-nums',
            tone === 'warn' ? 'text-warn' : 'text-ink',
          ].join(' ')}
        >
          {text}
        </span>
        {note ? <span className="t-help block truncate">{note}</span> : null}
      </span>
      {children}
    </li>
  );
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
