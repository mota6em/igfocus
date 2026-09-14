import { useId } from 'react';
import type { Settings } from '@/src/config/features';
import { MODES, modeState, setMode, type Mode } from '@/src/config/modes';
import { t, tr, type LangCode } from '@/src/lib/i18n';
import { Icon } from './Icons';
import { Toggle } from './Toggle';

interface ModeListProps {
  settings: Settings;
  onChange: (next: Settings) => void;
  lang: LangCode;
}

/**
 * The three starting points, as three rows.
 *
 * Rows rather than tiles because a first-time reader needs the sentence under
 * each name more than they need a picture, and a switch rather than a button
 * because a switch says which way it is without a second glance. Where a mode
 * is only partly on — somebody opened the sections and turned one of its
 * switches off by hand — the row says so, and one tap completes it.
 */
export function ModeList({ settings, onChange, lang }: ModeListProps) {
  return (
    <section className="mt-4 px-4" aria-labelledby="igf-modes">
      <div className="flex items-baseline gap-2 px-0.5">
        <h2 id="igf-modes" className="t-section text-ink">
          {t(lang, 'modes')}
        </h2>
        <p className="t-help truncate">{t(lang, 'modesHint')}</p>
      </div>
      <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-raised">
        {MODES.map((mode) => (
          <ModeRow
            key={mode.id}
            mode={mode}
            state={modeState(settings, mode)}
            lang={lang}
            onSet={(on) => onChange(setMode(settings, mode, on))}
          />
        ))}
      </ul>
    </section>
  );
}

function ModeRow({
  mode,
  state,
  lang,
  onSet,
}: {
  mode: Mode;
  state: 'on' | 'off' | 'partial';
  lang: LangCode;
  onSet: (on: boolean) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  const on = state === 'on';

  return (
    <li className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0">
      <span
        className={[
          'grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors duration-200 ease-out',
          on ? 'bg-accent text-accent-ink' : 'bg-line/60 text-muted',
        ].join(' ')}
      >
        <Icon name={mode.icon} className="h-[16px] w-[16px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span id={labelId} className="t-label flex items-center gap-1.5 font-medium text-ink">
          {tr(lang, `mode.${mode.id}`, mode.label)}
          {state === 'partial' ? (
            <span className="t-meta rounded border border-line px-1 py-[1px] leading-[14px]">
              {t(lang, 'partlyOn')}
            </span>
          ) : null}
        </span>
        <span id={hintId} className="t-help block">
          {tr(lang, `mode.${mode.id}.hint`, mode.hint)}
        </span>
      </span>
      <Toggle checked={on} onChange={onSet} labelledBy={labelId} describedBy={hintId} />
    </li>
  );
}
