import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DONATION_METHODS,
  LINKS,
  PARTNERS,
  PARTNER_SEATS,
  entryUsd,
  formatSince,
  formatUsd,
  isAvatarUrl,
  openSeat,
  partnerImages,
  partnerInitial,
  partnerUrl,
  rankPartners,
  topSeatUsd,
  wallVersion,
  type Partner,
} from '@/src/config/support';
import { PARTNER_AVATAR, type AvatarReply } from '@/src/lib/messages';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icon, Icons } from './Icons';

/**
 * Three seats, in one line.
 *
 * The wall used to be a block of the popup — three cards, a solid button and
 * a band of light crossing it every few seconds — which made a donation ask
 * the most visible thing in a product whose first job is to be calm. It is
 * still seen by everyone who opens IGFocus, which is what a seat is worth;
 * it is just one quiet row now, above the footer, with the way onto it
 * written as a link rather than shouted from a button.
 *
 * What makes a seat worth having is that it can be trusted: the order is a
 * rule anyone can check (most given, then earliest in), the wall says which
 * version it was drawn for, and the list it is drawn from is a public file.
 * All of that is in the sheet the link opens.
 */
export function FoundersWall({ lang }: { lang: LangCode }) {
  const ranked = useMemo(() => rankPartners(PARTNERS), []);
  const seats = Array.from({ length: PARTNER_SEATS }, (_, index) => ranked[index] ?? null);
  const next = openSeat(ranked);
  const top = topSeatUsd(ranked);
  const entry = entryUsd(ranked);
  const version = useMemo(wallVersion, []);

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

  /* "Claim a seat" while one is open; once all three are gone the only thing
     left to take is the top one, so the link says so. */
  const claimLabel = next === null ? t(lang, 'claimCrown') : t(lang, 'donateCta');
  const summary = [
    t(lang, 'partnersClaim'),
    t(lang, 'partnersRanked'),
    version ? t(lang, 'partnersAsOf', { version }) : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      ref={wrapRef}
      aria-label={t(lang, 'partners')}
      className="relative flex shrink-0 items-center gap-2 border-t border-line bg-raised px-4 py-2"
    >
      <span className="text-accent" title={t(lang, 'partnersHow')}>
        <Icons.crown className="h-[14px] w-[14px]" />
      </span>
      <span className="t-meta shrink-0 text-muted" title={summary}>
        {t(lang, 'partners')}
      </span>

      <ol className="flex min-w-0 flex-1 items-center gap-1.5">
        {seats.map((partner, index) =>
          partner ? (
            <Seat key={index} partner={partner} rank={index + 1} lang={lang} />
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

      <button
        type="button"
        onClick={() => setClaiming((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={claiming}
        className="t-help shrink-0 whitespace-nowrap rounded px-1 py-0.5 font-medium text-accent transition-colors duration-150 ease-out hover:text-ink"
      >
        {claimLabel}
      </button>

      {claiming ? (
        <ClaimSheet
          lang={lang}
          title={claimLabel}
          top={top}
          entry={entry}
          onPick={() => setClaiming(false)}
        />
      ) : null}
    </section>
  );
}

/**
 * A seat with somebody in it: their picture and handle, with the rank, the
 * amount and the date in the tooltip. The top seat wears the crown.
 */
function Seat({ partner, rank, lang }: { partner: Partner; rank: number; lang: LangCode }) {
  const crowned = rank === 1;
  const date = formatSince(partner.since, lang);
  const amount = formatUsd(partner.usd);
  return (
    <li className="min-w-0">
      <a
        href={partnerUrl(partner.handle)}
        target="_blank"
        rel="noreferrer"
        title={t(lang, 'seatTitle', { n: rank, handle: partner.handle, amount, date })}
        className={[
          'flex items-center gap-1.5 rounded-full border py-[2px] pe-2 ps-[2px] transition-colors duration-150 ease-out',
          crowned
            ? 'border-accent/50 bg-accent/[0.07] hover:border-accent'
            : 'border-line bg-surface hover:border-accent/50',
        ].join(' ')}
      >
        <span className="relative shrink-0">
          <Avatar partner={partner} />
          <span
            className="t-meta absolute -bottom-[2px] -end-[2px] grid h-[13px] w-[13px] place-items-center rounded-full border border-surface bg-accent text-[8px] leading-none text-accent-ink"
            dir="ltr"
          >
            {crowned ? <Icons.crown className="h-[8px] w-[8px]" /> : rank}
          </span>
        </span>
        <span className="t-help min-w-0 truncate font-medium text-ink" dir="ltr">
          @{partner.handle}
        </span>
      </a>
    </li>
  );
}

/** A seat with nobody in it: a numbered ring that opens the claim sheet. */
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
    <li className="shrink-0">
      <button
        type="button"
        onClick={onClaim}
        title={t(lang, 'partnerEmpty', { n: rank })}
        aria-label={t(lang, 'partnerEmpty', { n: rank })}
        className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-line text-[9px] font-semibold text-faint transition-colors duration-150 ease-out hover:border-accent hover:text-accent"
        dir="ltr"
      >
        {rank}
      </button>
    </li>
  );
}

/**
 * How a seat is actually taken. Three links, what to write in the note, and
 * the rules — all of them, in the order a person about to pay would ask:
 * what orders the seats, what it takes to get on, what it takes to be first,
 * and where to check that any of this is real.
 */
function ClaimSheet({
  lang,
  title,
  top,
  entry,
  onPick,
}: {
  lang: LangCode;
  title: string;
  top: number;
  entry: number;
  onPick: () => void;
}) {
  /* An amount inside a right-to-left sentence would otherwise come out as
     "460$": the isolates keep "$460" in one piece whichever way the text runs. */
  const money = (usd: number) => `\u2066${formatUsd(usd)}\u2069`;
  return (
    <div
      role="menu"
      aria-label={title}
      className="absolute bottom-[calc(100%+8px)] end-3 z-30 w-[336px] rounded-xl border border-line bg-surface p-1.5 shadow-xl"
    >
      <p className="t-section flex items-center gap-1.5 px-1.5 pt-1 text-ink">
        <span className="text-accent">
          <Icons.crown className="h-[14px] w-[14px]" />
        </span>
        {title}
      </p>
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

      <ul className="t-help mt-1.5 space-y-1 px-2 pb-1">
        <li className="flex gap-1.5">
          <Rule />
          <span>{t(lang, 'claimRule')}</span>
        </li>
        {entry > 0 ? (
          <li className="flex gap-1.5">
            <Rule />
            <span>{t(lang, 'claimEntry', { n: PARTNER_SEATS, amount: money(entry) })}</span>
          </li>
        ) : null}
        {top > 0 ? (
          <li className="flex gap-1.5">
            <Rule />
            <span>{t(lang, 'claimBeat', { amount: money(top) })}</span>
          </li>
        ) : null}
        <li className="flex gap-1.5">
          <Rule />
          <span>
            {t(lang, 'claimLedger')}{' '}
            <a
              href={LINKS.ledger}
              target="_blank"
              rel="noreferrer"
              onClick={onPick}
              className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
            >
              {t(lang, 'claimLedgerLink')}
            </a>
          </span>
        </li>
      </ul>
    </div>
  );
}

/** The dot in front of a rule. */
function Rule() {
  return <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-accent/60" aria-hidden="true" />;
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
    <span className="relative grid h-[22px] w-[22px] place-items-center overflow-hidden rounded-full border border-accent/40 bg-accent/12">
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
        <span className="text-[9px] font-semibold text-accent" dir="ltr">
          {partnerInitial(partner.handle)}
        </span>
      )}
    </span>
  );
}
