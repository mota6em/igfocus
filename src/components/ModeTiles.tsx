import { useId, useRef } from 'react';
import type { Settings } from '@/src/config/features';
import { MODES, modeState, setMode, type Mode, type ModeState } from '@/src/config/modes';
import { FOCUS_LIMIT, formatDuration, limitMsOf, overLimit, percentOf } from '@/src/config/focus';
import { receipts, type Counts } from '@/src/config/stats';
import { t, tr, type LangCode } from '@/src/lib/i18n';
import { Icon } from './Icons';
import { CountUp } from './CountUp';

interface ModeTilesProps {
  settings: Settings;
  onChange: (next: Settings, origin: HTMLElement | null) => void;
  lang: LangCode;
  today: Counts;
  focusMs: number;
}

export function ModeTiles({ settings, onChange, lang, today, focusMs }: ModeTilesProps) {
  return (
    <section className="mt-3 px-4" aria-labelledby="igf-modes">
      <div className="flex items-baseline gap-2 px-0.5">
        <h2 id="igf-modes" className="t-section text-ink">
          {t(lang, 'modes')}
        </h2>
        <p className="t-help truncate">{t(lang, 'modesHint')}</p>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-2">
        {MODES.map((mode) => (
          <Tile
            key={mode.id}
            mode={mode}
            state={modeState(settings, mode)}
            lang={lang}
            stat={statOf(mode, settings, today, focusMs, lang)}
            onSet={(on, origin) => onChange(setMode(settings, mode, on), on ? origin : null)}
          />
        ))}
      </ul>
    </section>
  );
}

interface Stat {
  value: number;
  format?: (n: number) => string;
  label: string;
  title?: string;
  progress?: { share: number; over: boolean };
}

function statOf(mode: Mode, settings: Settings, today: Counts, focusMs: number, lang: LangCode): Stat {
  if (mode.id === 'quiet') return { value: today.hidden ?? 0, label: t(lang, 'statHidden') };
  if (mode.id === 'ghost') {
    return {
      value: receipts(today),
      label: t(lang, 'statGhost'),
      title: t(lang, 'ghostBreak', {
        story: today.story ?? 0,
        dm: today.dm ?? 0,
        typing: today.typing ?? 0,
      }),
    };
  }
  if (mode.id === 'save') return { value: today.saved ?? 0, label: t(lang, 'statSaved') };
  const limit = limitMsOf(settings[FOCUS_LIMIT]);
  return {
    value: focusMs,
    format: (n) => formatDuration(n, lang),
    label: limit > 0 ? t(lang, 'statTimeOf', { limit: formatDuration(limit, lang) }) : t(lang, 'statTime'),
    progress: limit > 0 ? { share: percentOf(focusMs, limit), over: overLimit(focusMs, limit) } : undefined,
  };
}

function Tile({
  mode,
  state,
  lang,
  stat,
  onSet,
}: {
  mode: Mode;
  state: ModeState;
  lang: LangCode;
  stat: Stat;
  onSet: (on: boolean, origin: HTMLElement | null) => void;
}) {
  const labelId = useId();
  const descId = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const on = state === 'on';

  return (
    <li className="flex" data-mode={mode.id}>
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelId}
        aria-describedby={descId}
        title={on ? stat.title : undefined}
        onClick={() => onSet(!on, ref.current)}
        className={[
          'igf-tile relative flex min-h-[104px] w-full flex-col rounded-2xl px-3 pb-2.5 pt-2.5 text-start',
          on ? 'igf-tile-on' : 'border border-line bg-raised hover:border-accent/40',
        ].join(' ')}
      >
        <span className="flex w-full items-center gap-2">
          <span
            className={[
              'grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-colors duration-200 ease-out',
              on ? 'igf-ig text-white' : 'bg-line/70 text-muted',
            ].join(' ')}
          >
            <Icon name={mode.icon} className="h-[15px] w-[15px]" />
          </span>
          <span id={labelId} className="t-label min-w-0 flex-1 truncate font-semibold text-ink">
            {tr(lang, `mode.${mode.id}`, mode.label)}
          </span>
          <span
            aria-hidden="true"
            className={[
              'relative h-[16px] w-[28px] shrink-0 rounded-full transition-colors duration-200 ease-out',
              on ? 'igf-ig' : 'bg-track',
            ].join(' ')}
          >
            <span
              className={[
                'absolute top-[2px] h-[12px] w-[12px] rounded-full bg-white shadow-sm transition-[inset-inline-start] duration-200 ease-out',
                on ? 'start-[14px]' : 'start-[2px]',
              ].join(' ')}
            />
          </span>
        </span>

        {on ? (
          <span className="mt-2.5 block w-full">
            <span className="block text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink">
              <CountUp value={stat.value} format={stat.format} />
            </span>
            <span id={descId} className="t-help mt-1 flex items-center gap-1.5">
              <span aria-hidden="true" className="igf-live shrink-0" />
              <span className="truncate">{stat.label}</span>
            </span>
            {stat.progress ? (
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-track">
                <span
                  className={[
                    'block h-full rounded-full transition-[width] duration-700 ease-out',
                    stat.progress.over ? 'bg-warn' : 'igf-ig',
                  ].join(' ')}
                  style={{ width: `${stat.progress.share}%` }}
                />
              </span>
            ) : null}
          </span>
        ) : (
          <span id={descId} className="t-help mt-2 line-clamp-3 block">
            {state === 'partial' ? (
              <span className="t-meta me-1 rounded border border-line px-1 py-[1px] leading-[14px]">
                {t(lang, 'partlyOn')}
              </span>
            ) : null}
            {tr(lang, `mode.${mode.id}.hint`, mode.hint)}
          </span>
        )}
      </button>
    </li>
  );
}
