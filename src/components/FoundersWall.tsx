import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DONATION_METHODS,
  PARTNERS,
  PARTNER_SEATS,
  formatUsd,
  isAvatarUrl,
  openSeat,
  partnerImages,
  partnerInitial,
  partnerUrl,
  topSeatUsd,
  type Partner,
} from '@/src/config/support';
import { PARTNER_AVATAR, type AvatarReply } from '@/src/lib/messages';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icon, Icons } from './Icons';

/**
 * Three seats, numbered, and the way onto whichever one is next.
 *
 * What was here before was two separate asks: a board of names, and a "Fuel
 * the rebellion" button in the footer that opened a list of payment links. The
 * board was the interesting half and the button was the part nobody wants to
 * be shown, so the popup ended on a donation prompt.
 *
 * This is one thing instead. The seats are the product — numbered, ranked, and
 * open ones labelled as open — and the payment methods live behind the seat
 * that is next, so the ask is attached to the thing it buys rather than
 * standing on its own. Nothing about the money is hidden; it is just no longer
 * the headline.
 */
export function FoundersWall({ lang }: { lang: LangCode }) {
  const ranked = useMemo(() => [...PARTNERS].sort((a, b) => b.usd - a.usd), []);
  const seats = Array.from({ length: PARTNER_SEATS }, (_, index) => ranked[index] ?? null);
  const next = openSeat(ranked);
  const top = topSeatUsd(ranked);

  const [claiming, setClaiming] = useState(false);
  const wrapRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!claiming) return;
    function onPointerDown(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setClaiming(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setClaiming(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [claiming]);

  /* "Claim seat 2" while a seat is open; once all three are gone the only thing
     left to take is the top one, so the button says so. */
  const claimLabel = next === null ? t(lang, 'claimCrown') : t(lang, 'donateCta', { n: next });

  return (
    /* The aura sweeps the content, so it cannot be the element the sheet is
       positioned inside: it clips its overflow. */
    <section ref={wrapRef} className="relative shrink-0 border-t border-line bg-raised">
      <div className="igf-aura px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-2">
          <span className="text-accent">
            <Icons.crown className="h-[15px] w-[15px]" />
          </span>
          <span className="t-section shrink-0 text-ink" title={t(lang, 'partnersHow')}>
            {t(lang, 'partners')}
          </span>
          <span className="t-meta shrink-0 rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
            {t(lang, 'partnersTop', { n: PARTNER_SEATS })}
          </span>

          <button
            type="button"
            onClick={() => setClaiming((value) => !value)}
            aria-haspopup="menu"
            aria-expanded={claiming}
            className={[
              'ms-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-[7px]',
              'bg-accent text-accent-ink transition-transform duration-150 ease-out',
              'hover:brightness-110 active:scale-[0.98]',
            ].join(' ')}
          >
            <Icons.crown className="h-[14px] w-[14px]" />
            <span className="t-section">{claimLabel}</span>
          </button>
        </div>

        <ol className="grid grid-cols-3 gap-1.5">
          {seats.map((partner, index) =>
            partner ? (
              <Seat key={index} partner={partner} rank={index + 1} />
            ) : (
              <OpenSeat
                key={index}
                rank={index + 1}
                lang={lang}
                onClaim={() => setClaiming(true)}
              />
            ),
          )}
        </ol>

        <p className="t-help mt-1.5">
          {t(lang, 'partnersClaim')} {t(lang, 'partnersRefresh')}
        </p>
      </div>

      {claiming ? (
        <ClaimSheet
          lang={lang}
          title={claimLabel}
          top={top}
          onPick={() => setClaiming(false)}
        />
      ) : null}
    </section>
  );
}

/** A seat with somebody in it: their picture, their handle, what they put in. */
function Seat({ partner, rank }: { partner: Partner; rank: number }) {
  return (
    <li className="min-w-0">
      <a
        href={partnerUrl(partner.handle)}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 transition-colors duration-150 ease-out hover:border-accent/50"
      >
        <span className="relative shrink-0">
          <Avatar partner={partner} />
          {/* The top seat wears the thing the button offers, so what is being
              competed for is visible without reading a word. */}
          <span
            className="t-meta absolute -bottom-[3px] -end-[3px] grid h-[15px] w-[15px] place-items-center rounded-full border border-surface bg-accent text-[9px] leading-none text-accent-ink"
            dir="ltr"
          >
            {rank === 1 ? <Icons.crown className="h-[9px] w-[9px]" /> : rank}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="t-label block truncate text-ink" dir="ltr">
            @{partner.handle}
          </span>
          {partner.note ? (
            <span className="t-help block truncate" dir="auto">
              {partner.note}
            </span>
          ) : null}
        </span>
        <span
          className="t-meta shrink-0 rounded-full bg-accent/12 px-1.5 py-[2px] text-accent"
          dir="ltr"
        >
          {formatUsd(partner.usd)}
        </span>
      </a>
    </li>
  );
}

/**
 * A seat with nobody in it.
 *
 * The old board printed "This seat is empty. It could be you." and left it at
 * that, which is a fact rather than a door. This one is the door: the whole
 * seat is the button that opens the claim sheet, and it says which seat it is,
 * because "seat 2" is a thing a person can picture having.
 */
function OpenSeat({
  rank,
  lang,
  onClaim,
}: {
  rank: number;
  lang: LangCode;
  onClaim: () => void;
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onClaim}
        className="group flex w-full items-center gap-2 rounded-lg border border-dashed border-line px-2 py-1.5 text-start transition-colors duration-150 ease-out hover:border-accent hover:bg-accent/[0.06]"
      >
        <span className="relative shrink-0">
          <span className="grid h-7 w-7 place-items-center rounded-full border border-dashed border-line text-faint transition-colors duration-150 ease-out group-hover:border-accent group-hover:text-accent">
            <Icons.plus className="h-[13px] w-[13px]" />
          </span>
          <span
            className="t-meta absolute -bottom-[3px] -end-[3px] grid h-[15px] w-[15px] place-items-center rounded-full border border-raised bg-line text-[9px] leading-none text-muted transition-colors duration-150 ease-out group-hover:bg-accent group-hover:text-accent-ink"
            dir="ltr"
          >
            {rank}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="t-label block truncate text-muted transition-colors duration-150 ease-out group-hover:text-ink">
            {t(lang, 'partnerEmpty', { n: rank })}
          </span>
          <span className="t-help block truncate" dir="auto">
            {t(lang, 'partnerEmptyHint')}
          </span>
        </span>
      </button>
    </li>
  );
}

/** How a seat is actually taken. Three links, and what to write in the note. */
function ClaimSheet({
  lang,
  title,
  top,
  onPick,
}: {
  lang: LangCode;
  title: string;
  top: number;
  onPick: () => void;
}) {
  return (
    <div
      role="menu"
      aria-label={title}
      className="absolute bottom-[calc(100%+8px)] end-3 z-30 w-[300px] rounded-xl border border-line bg-surface p-1.5 shadow-xl"
    >
      <p className="t-section px-1.5 pt-1 text-ink">{title}</p>
      <p className="t-help px-1.5 pb-1.5 pt-1">{t(lang, 'donateBlurb')}</p>

      {DONATION_METHODS.map((method) => (
        <a
          key={method.id}
          role="menuitem"
          href={method.url}
          target="_blank"
          rel="noreferrer"
          onClick={onPick}
          className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-ink transition-colors duration-150 ease-out hover:bg-raised"
        >
          <span className="text-accent">
            <Icon name={method.icon} className="h-[17px] w-[17px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="t-label block truncate">{method.label}</span>
            <span className="t-help block truncate" dir="ltr">
              {method.handle}
            </span>
          </span>
        </a>
      ))}

      <p className="t-help mt-1 rounded-lg bg-accent/8 px-2 py-1.5 text-accent">
        {t(lang, 'donateHandleHint')}
      </p>
      {top > 0 ? (
        <p className="t-help px-2 pb-0.5 pt-1.5">
          {t(lang, 'claimBeat', { amount: formatUsd(top) })}
        </p>
      ) : null}
    </div>
  );
}

function Avatar({ partner }: { partner: Partner }) {
  const sources = useMemo(() => {
    const listed = partner.avatar && isAvatarUrl(partner.avatar) ? [partner.avatar] : [];
    return [...listed, ...partnerImages(partner.handle)];
  }, [partner.avatar, partner.handle]);

  const [step, setStep] = useState(0);
  const [remote, setRemote] = useState('');
  const [failed, setFailed] = useState(false);
  const asked = useRef(false);

  const url = step < sources.length ? sources[step] : remote;

  async function askInstagram() {
    if (asked.current) {
      setFailed(true);
      return;
    }
    asked.current = true;
    try {
      const reply = (await browser.runtime.sendMessage({
        type: PARTNER_AVATAR,
        handle: partner.handle,
      })) as AvatarReply | undefined;
      const found = reply?.url ?? '';
      if (found && isAvatarUrl(found)) setRemote(found);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }

  function onError() {
    const next = step + 1;
    setStep(next);
    if (next >= sources.length) void askInstagram();
  }

  const shown = url !== '' && !failed;

  return (
    <span className="relative grid h-7 w-7 place-items-center overflow-hidden rounded-full border border-accent/40 bg-accent/12">
      {shown ? (
        <img
          key={url}
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={onError}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span className="t-meta text-accent" dir="ltr">
          {partnerInitial(partner.handle)}
        </span>
      )}
    </span>
  );
}
