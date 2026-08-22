import { useEffect, useState } from 'react';
import { DAILY_CAP, HOURLY_CAP, EMPTY_STATS, normalizeStats, type AutoLikeStats } from '@/src/config/autolike';
import { autoLikeStatsItem } from '@/src/lib/storage';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';

/**
 * The Auto-Liker's dashboard: what it has spent today, what's left this hour,
 * and — the part that matters when it looks broken — why it is currently
 * doing nothing.
 */
export function AutoLikeMeter({ lang }: { lang: LangCode }) {
  const [stats, setStats] = useState<AutoLikeStats>(EMPTY_STATS);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void autoLikeStatsItem.getValue().then(setStats);
    const unwatch = autoLikeStatsItem.watch((value) => setStats(value ?? EMPTY_STATS));
    // A cooldown is a countdown; without a tick the panel would sit there
    // claiming to be paused for a window that expired minutes ago.
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      unwatch();
      clearInterval(tick);
    };
  }, []);

  const current = normalizeStats(stats, now);
  const cooling = current.cooldownUntil > now;
  const dayPct = Math.min(100, (current.dayCount / DAILY_CAP) * 100);

  return (
    <div className="mt-1 rounded-lg border border-line bg-surface px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="t-label text-ink">
          {t(lang, 'likesToday')}: {current.dayCount} / {DAILY_CAP}
        </span>
        <span className="t-meta">
          {current.hourCount} / {HOURLY_CAP} {t(lang, 'thisHour')}
        </span>
      </div>

      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-track">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${dayPct}%` }}
        />
      </div>

      <p className="t-help mt-1.5">
        {cooling
          ? t(lang, 'autoLikeCooling', { time: countdown(current.cooldownUntil - now) })
          : t(lang, 'autoLikeReady')}
      </p>
    </div>
  );
}

function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
