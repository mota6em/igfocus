import { PARTNERS, PARTNER_SEATS, formatUsd, partnerUrl } from '@/src/config/support';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icons } from './Icons';

/**
 * شركاء IGFocus — the board of the three largest supporters.
 *
 * Always three seats, whether or not anyone is sitting in them: an empty
 * numbered throne says "this is claimable" in a way a hidden section can't.
 * Handles link out to the real profile, which is the entire reward.
 */
export function PartnersCard({ lang }: { lang: LangCode }) {
  // Sorted here rather than trusted from the config: the board's whole claim
  // is that seat 1 is the largest supporter, and a hand-edited list is exactly
  // the kind of thing that ends up out of order.
  const ranked = [...PARTNERS].sort((a, b) => b.usd - a.usd);
  const seats = Array.from({ length: PARTNER_SEATS }, (_, index) => ranked[index] ?? null);

  return (
    <section className="overflow-hidden rounded-xl border border-accent/30 bg-raised">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <span className="text-accent">
          <Icons.crown className="h-[17px] w-[17px]" />
        </span>
        <span className="t-section min-w-0 flex-1 truncate text-ink">
          {t(lang, 'partners')}
        </span>
        <span className="t-meta rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
          {t(lang, 'partnersTop', { n: PARTNER_SEATS })}
        </span>
      </div>

      <ol className="px-1.5 py-1.5">
        {seats.map((partner, index) => (
          <li key={index}>
            {partner ? (
              <a
                href={partnerUrl(partner.handle)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors duration-150 ease-out hover:bg-line/40"
              >
                <Rank index={index} />
                <span className="min-w-0 flex-1">
                  <span className="t-label block truncate text-ink" dir="ltr">
                    @{partner.handle}
                  </span>
                  {partner.note ? (
                    <span className="t-help block truncate">{partner.note}</span>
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
              <div className="flex items-center gap-2.5 px-1.5 py-1.5">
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

      <p className="t-help border-t border-line px-3 py-2">{t(lang, 'partnersHow')}</p>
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
