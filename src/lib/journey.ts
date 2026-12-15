import { FEATURES, isCounted } from '@/src/config/features';
import { migrate, type Journey } from '@/src/config/journey';
import { EMPTY_TOTALS } from '@/src/config/stats';
import {
  firstRunDoneItem,
  installedAtItem,
  journeyItem,
  settingsItem,
  totalsItem,
  withDefaults,
} from '@/src/lib/storage';

/*
 * Reading and writing the journey from any part of the extension.
 *
 * The first read on an install that predates the journey rebuilds it from
 * what is already on the machine (see `migrate`), so an existing user is
 * never treated as new. Writes go through one read-modify-write; the fields
 * are first-time-only, so two contexts racing can only agree.
 */

export async function readJourney(now = Date.now()): Promise<Journey> {
  const [raw, installedAt, settings, totals, firstRunDone] = await Promise.all([
    journeyItem.getValue(),
    installedAtItem.getValue(),
    settingsItem.getValue().then(withDefaults),
    totalsItem.getValue(),
    firstRunDoneItem.getValue(),
  ]);
  const all = { ...EMPTY_TOTALS, ...(totals ?? {}) };
  const journey = migrate(raw, {
    installedAt,
    anyOn: FEATURES.some((feature) => isCounted(feature, settings)),
    anyResult: all.hidden + all.story + all.dm + all.live + all.typing + all.saved > 0,
    firstRunDone,
    now,
  });
  if (raw !== journey) await journeyItem.setValue(journey);
  return journey;
}

export async function updateJourney(change: (journey: Journey) => Journey, now = Date.now()): Promise<Journey> {
  const current = await readJourney(now);
  const next = change(current);
  if (next !== current) await journeyItem.setValue(next);
  return next;
}
