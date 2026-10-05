/*
 * Noticing when Instagram's markup has moved out from under a switch.
 *
 * The home page is looked at once it has settled. A verdict that the feed
 * switch failed has to come twice in a row on the same version before the
 * popup says so; one good look clears it.
 */

export const HEALTH_DELAY_MS = 8000;
export const HEALTH_STRIKES = 2;
export const ISSUES_URL = 'https://github.com/mota6em/igfocus/issues/new';

/** `feedShown`: posts still showing. `noPosts`: a long page with no <article> in it. `storiesGone`: the tray hidden with the feed. */
export type HealthReason = 'feedShown' | 'noPosts' | 'storiesGone';
export type Verdict = HealthReason | 'ok' | null;

export interface HomeSample {
  feedOn: boolean;
  storiesOn: boolean;
  articles: number;
  shownArticles: number;
  mainHeight: number;
  viewport: number;
  trayFound: boolean;
  trayShown: boolean;
}

export function homeVerdict(sample: HomeSample): Verdict {
  if (!sample.feedOn) return null;
  let verdict: Verdict = null;
  if (sample.articles > 0) verdict = sample.shownArticles > 0 ? 'feedShown' : 'ok';
  else if (sample.viewport > 0 && sample.mainHeight > sample.viewport * 2.5) verdict = 'noPosts';
  if (verdict !== 'feedShown' && verdict !== 'noPosts' && !sample.storiesOn && sample.trayFound) {
    verdict = sample.trayShown ? (verdict ?? 'ok') : 'storiesGone';
  }
  return verdict;
}

export interface Strike {
  reason: HealthReason;
  count: number;
  version: string;
}
export type Health = Record<string, Strike>;

export function nextHealth(health: Health, feature: string, verdict: Verdict, version: string): Health {
  if (verdict === null) return health;
  const { [feature]: before, ...rest } = health;
  if (verdict === 'ok') return rest;
  const count = before && before.version === version && before.reason === verdict ? before.count + 1 : 1;
  return { ...rest, [feature]: { reason: verdict, count, version } };
}

/** The switches to warn about: struck out on this version, and not waved away on it. */
export function brokenFeatures(health: Health, version: string, dismissed: Record<string, string>): string[] {
  return Object.entries(health)
    .filter(([feature, strike]) => strike.count >= HEALTH_STRIKES && strike.version === version && dismissed[feature] !== version)
    .map(([feature]) => feature);
}

export function reportUrl(feature: string, strike: Strike, lang: string, browserName: string): string {
  const params = new URLSearchParams({
    title: `${feature} stopped working (${strike.reason})`,
    body: [
      `IGFocus ${strike.version} noticed that "${feature}" is on but Instagram's page no longer matches it.`,
      '',
      `- What it saw: ${strike.reason}`,
      `- IGFocus language: ${lang}`,
      `- Browser: ${browserName}`,
      '',
      'Anything else you noticed:',
    ].join('\n'),
  });
  return `${ISSUES_URL}?${params.toString()}`;
}
