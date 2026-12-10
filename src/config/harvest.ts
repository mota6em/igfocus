
/*
 * The handshake between the isolated content script and the page-world
 * harvester in `entrypoints/media.content.ts`.
 *
 * That script sits on top of `fetch` and `XMLHttpRequest` in the page's own
 * world, where anything else on the page can reach it. So it starts inert: it
 * announces itself with HARVEST_READY and reads nothing — no response clones,
 * no `JSON.parse` — until the isolated world answers with a config naming the
 * harvesters the user has actually switched on.
 *
 * The page cannot switch one on itself. The isolated world mints a nonce per
 * frame per load and carries it in every config it sends; the page-world script
 * pins the first nonce it accepts and drops every later config that does not
 * carry it. A page script that wants in has to win a race it cannot see the
 * start of, rather than post one message.
 */

export const HARVEST_CONFIG = 'igfocus:harvest:config';
export const HARVEST_READY = 'igfocus:harvest:ready';

export type HarvestKind = 'media' | 'chat';

const KINDS: HarvestKind[] = ['media', 'chat'];

export interface HarvestConfig {
  source: typeof HARVEST_CONFIG;
  nonce: string;
  kinds: HarvestKind[];
}

/** The kinds named in a message, keeping only the ones we know. */
export function harvestKinds(value: unknown): HarvestKind[] {
  if (!Array.isArray(value)) return [];
  return KINDS.filter((kind) => value.includes(kind));
}

/**
 * A target origin for `window.postMessage` that never leaves the frame.
 *
 * `location.origin` is the origin in every frame we run in but one: a sandboxed
 * or `data:` frame has an opaque origin, where it reads `"null"` and
 * `postMessage` would throw on it. `"/"` means "only if the target still has my
 * origin", which is the same promise and holds there too.
 */
export const SAME_ORIGIN =
  typeof location !== 'undefined' && location.origin && location.origin !== 'null'
    ? location.origin
    : '/';

/** One unguessable value per frame, per load. */
export function pageNonce(): string {
  try {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  }
}
