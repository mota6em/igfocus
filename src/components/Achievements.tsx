import { useEffect, useState } from 'react';
import {
  ACHIEVEMENTS,
  nextGoals,
  progressOf,
  type Achievement,
  type Snapshot,
  type Unlocks,
} from '@/src/config/stats';
import { achievementHint, achievementTitle } from '@/src/config/achievement-copy';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';

function Medal({
  achievement,
  earned,
  progress,
  fresh,
  size = 'sm',
}: {
  achievement: Achievement;
  earned: boolean;
  progress: number;
  fresh?: boolean;
  size?: 'sm' | 'lg';
}) {
  const box = size === 'lg' ? 'h-12 w-12 text-[22px]' : 'h-7 w-7 text-[14px]';
  const ring = size === 'lg' ? 2.5 : 2;
  const deg = Math.round(progress * 360);
  return (
    <span
      aria-hidden="true"
      className={[
        'relative grid shrink-0 place-items-center rounded-full',
        box,
        earned ? 'igf-ig' : '',
        fresh ? 'igf-medal-new' : '',
      ].join(' ')}
      style={
        earned
          ? undefined
          : { background: `conic-gradient(rgb(var(--igf-accent)) ${deg}deg, rgb(var(--igf-line)) ${deg}deg)` }
      }
    >
      <span
        className={['grid h-full w-full place-items-center rounded-full leading-none', earned ? '' : 'bg-raised'].join(' ')}
        style={{ margin: earned ? 0 : ring, width: earned ? '100%' : `calc(100% - ${ring * 2}px)`, height: earned ? '100%' : `calc(100% - ${ring * 2}px)` }}
      >
        <span className={earned ? '' : 'opacity-35 grayscale'}>{achievement.emoji}</span>
      </span>
    </span>
  );
}

export function Achievements({
  lang,
  snapshot,
  unlocks,
}: {
  lang: LangCode;
  snapshot: Snapshot;
  unlocks: Unlocks;
}) {
  const [open, setOpen] = useState(false);
  const earned = ACHIEVEMENTS.filter((achievement) => unlocks[achievement.id]).sort(
    (a, b) => (unlocks[b.id]?.at ?? 0) - (unlocks[a.id]?.at ?? 0),
  );
  const next = nextGoals(snapshot, unlocks, 1)[0];
  const fresh = earned.some((achievement) => unlocks[achievement.id]?.seen !== true);

  return (
    <section
      className={[
        'mx-4 mt-3 rounded-2xl border bg-raised px-3 py-2.5 transition-colors duration-300',
        fresh ? 'igf-glow border-transparent' : 'border-line',
      ].join(' ')}
      aria-labelledby="igf-ach"
    >
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 text-start">
        <span aria-hidden="true" className="text-[15px] leading-none">
          🏆
        </span>
        <h2 id="igf-ach" className="t-section text-ink">
          {t(lang, 'achievements')}
        </h2>
        <span className="t-meta">{t(lang, 'achCount', { n: earned.length, total: ACHIEVEMENTS.length })}</span>
        <span className="ms-auto flex items-center -space-x-1.5 rtl:space-x-reverse">
          {earned.slice(0, 5).map((achievement) => (
            <span key={achievement.id} className="rounded-full ring-2 ring-raised">
              <Medal
                achievement={achievement}
                earned
                progress={1}
                fresh={unlocks[achievement.id]?.seen !== true}
              />
            </span>
          ))}
        </span>
        <span className="shrink-0 -rotate-90 text-faint rtl:rotate-90">
          <Icons.chevron className="h-4 w-4" />
        </span>
      </button>

      {next ? (
        <div className="mt-2 flex items-center gap-2.5 border-t border-line pt-2">
          <Medal achievement={next} earned={false} progress={progressOf(next, snapshot)} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="t-label truncate text-ink">
                <span className="text-faint">{t(lang, 'achNext')} · </span>
                {achievementTitle(lang, next.id)}
              </span>
              <span className="t-meta shrink-0 tabular-nums normal-case tracking-normal">
                {Math.min(next.metric(snapshot), next.goal).toLocaleString(lang)}/{next.goal.toLocaleString(lang)}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-track">
              <div
                className="igf-ig h-full rounded-full transition-[width] duration-700 ease-out"
                style={{ width: `${Math.max(4, progressOf(next, snapshot) * 100)}%` }}
              />
            </div>
            <p className="t-help mt-0.5 truncate">{achievementHint(lang, next.id)}</p>
          </div>
        </div>
      ) : null}

      {open ? <AchievementSheet lang={lang} snapshot={snapshot} unlocks={unlocks} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

function AchievementSheet({
  lang,
  snapshot,
  unlocks,
  onClose,
}: {
  lang: LangCode;
  snapshot: Snapshot;
  unlocks: Unlocks;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const ordered = [...ACHIEVEMENTS].sort((a, b) => {
    const ea = unlocks[a.id] ? 1 : 0;
    const eb = unlocks[b.id] ? 1 : 0;
    if (ea !== eb) return eb - ea;
    return progressOf(b, snapshot) - progressOf(a, snapshot);
  });
  const count = ACHIEVEMENTS.filter((achievement) => unlocks[achievement.id]).length;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="igf-ach-sheet" className="absolute inset-0 z-30 flex flex-col bg-surface">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
        <span aria-hidden="true" className="text-[16px] leading-none">
          🏆
        </span>
        <span id="igf-ach-sheet" className="t-section text-ink">
          {t(lang, 'achievements')}
        </span>
        <span className="t-meta rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
          {t(lang, 'achCount', { n: count, total: ACHIEVEMENTS.length })}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(lang, 'close')}
          className="ms-auto rounded-lg border border-line p-1.5 text-muted transition-colors duration-150 ease-out hover:border-accent/50 hover:text-ink"
        >
          <Icons.close className="h-4 w-4" />
        </button>
      </div>
      <ul className="scroll-area grid min-h-0 flex-1 grid-cols-3 content-start gap-2 overflow-y-auto px-3 py-3">
        {ordered.map((achievement) => {
          const unlocked = unlocks[achievement.id];
          const progress = progressOf(achievement, snapshot);
          return (
            <li
              key={achievement.id}
              className={[
                'flex flex-col items-center rounded-xl border px-1.5 pb-2 pt-2.5 text-center',
                unlocked ? 'border-accent/30 bg-accent/[0.05]' : 'border-line bg-raised',
              ].join(' ')}
            >
              <Medal
                achievement={achievement}
                earned={Boolean(unlocked)}
                progress={progress}
                fresh={Boolean(unlocked) && unlocked?.seen !== true}
                size="lg"
              />
              <span className={['t-label mt-1.5 font-semibold leading-tight', unlocked ? 'text-ink' : 'text-muted'].join(' ')}>
                {achievementTitle(lang, achievement.id)}
              </span>
              <span className="t-help mt-0.5 leading-snug">{achievementHint(lang, achievement.id)}</span>
              {unlocked ? (
                <span className="t-meta mt-1 normal-case tracking-normal text-accent">
                  {unlocked.seen !== true ? t(lang, 'achNew') : formatDate(unlocked.at, lang)}
                </span>
              ) : (
                <span className="t-meta mt-1 tabular-nums normal-case tracking-normal">
                  {Math.round(progress * 100)}%
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatDate(at: number, lang: LangCode): string {
  try {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(new Date(at));
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}
