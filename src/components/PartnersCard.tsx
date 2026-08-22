import { PARTNERS, PARTNER_SEATS, formatUsd, partnerUrl } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icons } from './Icons';

/**
 * شركاء IGFocus — the board of the three largest supporters.
 *
 * Pinned along the bottom of the popup rather than parked in the scroll: the
 * board only does its job if it is seen, and something you have to scroll to
 * is something most people never reach. A band of accent light crosses the
 * strip every few seconds for the same reason: it has to catch an eye that
 * came here to flip a switch.
 *
 * Three seats side by side, whether or not anyone is sitting in them — an
 * empty numbered throne says "this is claimable" in a way a hidden section
 * can't. Handles link out to the real profile, which is the entire reward.
 */
export function PartnersCard({ lang }: { lang: LangCode }) {
  // Sorted here rather than trusted from the config: the board's whole claim
  // is that seat 1 is the largest supporter, and a hand-edited list is exactly
  // the kind of thing that ends up out of order.
  const ranked = [...PARTNERS].sort((a, b) => b.usd - a.usd);
  const seats = Array.from({ length: PARTNER_SEATS }, (_, index) => ranked[index] ?? null);

  return (
    <section className="igf-aura shrink-0 border-t border-line bg-raised px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="text-accent">
          <Icons.crown className="h-[15px] w-[15px]" />
        </span>
        <span className="t-section shrink-0 text-ink">{t(lang, 'partners')}</span>
        <span className="t-meta shrink-0 rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
          {t(lang, 'partnersTop', { n: PARTNER_SEATS })}
        </span>
        {/* The long version is the tooltip; the strip has one line to spend. */}
        <span className="t-help ms-auto min-w-0 truncate" title={t(lang, 'partnersHow')}>
          {t(lang, 'partnersClaim')}
        </span>
      </div>

      <ol className="grid grid-cols-3 gap-1.5">
        {seats.map((partner, index) => (
          <li key={index} className="min-w-0">
            {partner ? (
              <a
                href={partnerUrl(partner.handle)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 transition-colors duration-150 ease-out hover:border-accent/50"
              >
                <Rank index={index} />
                <span className="min-w-0 flex-1">
                  <span className="t-label block truncate text-ink" dir="ltr">
                    @{partner.handle}
                  </span>
                  {partner.note ? (
                    // The note is whatever the donor wrote, in whatever script:
                    // `auto` keeps it from being truncated at the wrong end.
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
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-line px-2 py-1.5">
                <Rank index={index} empty />
                <span className="min-w-0 flex-1">
                  <span className="t-label block truncate text-muted">
                    {t(lang, 'partnerEmpty')}
                  </span>
                  <span className="t-help block truncate">{t(lang, 'partnerEmptyHint')}</span>
                </span>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 1 · 2 · 3, with the top seat wearing the accent. */
function Rank({ index, empty }: { index: number; empty?: boolean }) {
  return (
    <span
      className={[
        't-meta grid h-6 w-6 shrink-0 place-items-center rounded-full border',
        empty
          ? 'border-dashed border-line text-faint'
          : index === 0
            ? 'border-accent bg-accent/12 text-accent'
            : 'border-line text-muted',
      ].join(' ')}
    >
      {index + 1}
    </span>
  );
}
