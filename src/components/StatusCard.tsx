import { FEATURES, isCounted, type Settings } from '@/src/config/features';
import { FOCUS_LIMIT, FOCUS_MASTER, dayKey, formatDuration, limitMsOf, overLimit, usageOf } from '@/src/config/focus';
import { GHOST_MASTER } from '@/src/config/ghost';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD } from '@/src/config/media';
import { SECTIONS, sectionFeatures } from '@/src/config/sections';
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

/**
 * The second question, answered in one line: what is IGFocus doing right now?
 *
 * Not a count of switches — "5 of 37 active" says nothing a person can act on
 * — but the three or four facts that matter: how much is hidden, whether
 * Ghost Mode is armed, where today's minutes stand, whether the save buttons
 * are out. And beside them the one temporary control the product has: a
 * quarter of an hour of Instagram exactly as Instagram made it, with Ghost
 * Mode and the timer left running, because those are not what anybody
 * pausing wants back.
 */
export function StatusCard({ settings, lang, pausedUntil, now, onPause, onResume }: StatusCardProps) {
  const { days } = useFocusDays();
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

  const today = dayKey(now);
  const usage = usageOf(days, today);
  const limit = limitMsOf(settings[FOCUS_LIMIT]);
  const over = overLimit(usage.ms, limit);
  const timeText =
    limit > 0
      ? t(lang, 'focusOfLimit', {
          time: formatDuration(usage.ms, lang),
          limit: formatDuration(limit, lang),
        })
      : formatDuration(usage.ms, lang);

  return (
    <section
      className={[
        'mx-4 mt-3 rounded-xl border px-3.5 py-3',
        paused ? 'border-hold/40 bg-hold/[0.07]' : 'border-accent/25 bg-accent/[0.05]',
      ].join(' ')}
    >
      {paused ? (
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
      ) : (
        <div className="flex items-center gap-3">
          <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            {hidden > 0 ? (
              <Fact icon={<Icons.eyeOff className="h-[14px] w-[14px]" />} text={t(lang, 'nHidden', { n: hidden })} />
            ) : null}
            {ghost ? (
              <Fact icon={<Icons.ghost className="h-[14px] w-[14px]" />} text={t(lang, 'ghostArmed')} />
            ) : null}
            {timing ? (
              <Fact
                icon={<Icons.timer className="h-[14px] w-[14px]" />}
                text={timeText}
                tone={over ? 'warn' : undefined}
              />
            ) : null}
            {saving ? (
              <Fact icon={<Icons.save className="h-[14px] w-[14px]" />} text={t(lang, 'savingOn')} />
            ) : null}
          </ul>
          {hidden > 0 ? (
            <button
              type="button"
              onClick={onPause}
              title={t(lang, 'pausedNote')}
              className="t-help flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-ink transition-colors duration-150 ease-out hover:border-accent/50"
            >
              <Icons.pause className="h-[13px] w-[13px]" />
              {t(lang, 'pause15')}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

function Fact({ icon, text, tone }: { icon: React.ReactNode; text: string; tone?: 'warn' }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={tone === 'warn' ? 'text-warn' : 'text-accent'}>{icon}</span>
      <span
        className={['t-label tabular-nums', tone === 'warn' ? 'text-warn' : 'text-ink'].join(' ')}
      >
        {text}
      </span>
    </li>
  );
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
