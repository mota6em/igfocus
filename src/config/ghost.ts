/**
 * The signal catalogue behind Ghost Mode.
 *
 * Instagram reports "you saw this" over four different transports, so one
 * definition here feeds all of them:
 *
 *   `urlFilters`   → declarativeNetRequest rules, built in the background
 *   `bodyPatterns` → the page-world interceptor, for the batched calls that
 *                    share one URL (`/api/graphql`) and can only be told
 *                    apart by their payload — including the ones Instagram
 *                    sends from inside its SharedWorker
 *   `socketPatterns` → outgoing realtime frames, same idea
 *
 * Each `id` is also the feature id in `features.ts`, which is what ties a
 * toggle in the popup to the rules it switches on.
 *
 * On the names below: Instagram's web client does *not* prefix its direct
 * mutations with "Direct". The two that carry a read receipt are
 * `useIGDMarkThreadAsReadMutation` (main thread, fired when a conversation is
 * opened) and `useIGDMarkThreadAsReadValidationMutation` (its confirmation,
 * sent from the `IGDAWMainWebWorkerBundle` SharedWorker). Story views go out as
 * `PolarisStoriesV3SeenMutation`. Patterns that assume a "Direct" prefix match
 * neither, which is why this file matches on shape rather than on one literal.
 */

export interface GhostSignal {
  id: string;
  /**
   * declarativeNetRequest `urlFilter` values. `*` is a wildcard; every rule is
   * additionally scoped to instagram.com, so these only need the path.
   */
  urlFilters: string[];
  /**
   * Full regular expressions for the same job, used for the requests that can
   * only be recognised by their query string. These become DNR `regexFilter`
   * rules and are also tested by the interceptor.
   */
  urlPatterns?: RegExp[];
  /**
   * Tested against the request body of anything posted to an API endpoint.
   * Deliberately narrow: a false positive here drops a message someone is
   * trying to send, which is far worse than a receipt slipping through.
   */
  bodyPatterns: RegExp[];
  /** Tested against outgoing WebSocket frames, text or binary. */
  socketPatterns: RegExp[];
}

export const GHOST_SIGNALS: GhostSignal[] = [
  {
    id: 'blockStorySeen',
    urlFilters: [
      '*/api/v1/stories/reel/seen*',
      '*/stories/reel/seen*',
      '*/api/v1/media/seen*',
      '*/api/v1/stories/reel/media_seen*',
    ],
    urlPatterns: [
      // The friendly name occasionally rides in the query string rather than
      // the body — which is the only place declarativeNetRequest can see it.
      /fb_api_req_friendly_name=[^&]*(reel|stor(y|ies))[^&]*seen/i,
      /fb_api_req_friendly_name=[^&]*seen[^&]*(reel|stor(y|ies))/i,
    ],
    bodyPatterns: [
      // `PolarisStoriesV3SeenMutation`, `PolarisAPIReelSeenMutation`, and
      // whatever the next revision of the same call is called. The story word
      // is required so this can never swallow "mark notifications seen".
      //
      // No `\b` anywhere in this file: these names arrive glued into camel
      // case (`useIGDMarkThreadAsReadMutation`), where every "boundary" sits
      // between two word characters and the anchor simply never matches. That
      // one character is what kept Ghost Mode from ever firing.
      /(reel|reels|story|stories)\w*seen\w*mutation/i,
      /seen\w*(reel|reels|story|stories)\w*mutation/i,
      /fb_api_req_friendly_name=[^&\s"]*(reel|stor(y|ies))[^&\s"]*seen/i,
      // Field names, for the REST form of the same receipt.
      /(^|[^\w])(reel_seen|reels_seen|story_seen|stories_seen|media_seen)([^\w]|$)/i,
      /reelMediaId=/,
      /viewSeenAt/,
      /mark_(reel|story|stories)_seen/i,
    ],
    socketPatterns: [
      /(^|[^\w])reel_seen/i,
      /(^|[^\w])story_seen/i,
      /(^|[^\w])stories_seen/i,
      /(^|[^\w])reel_media_seen/i,
    ],
  },
  {
    id: 'blockDmSeen',
    urlFilters: [
      '*/api/v1/direct_v2/threads/*/items/*/seen*',
      '*/api/v1/direct_v2/visual_threads/*/item_seen*',
      '*/api/v1/direct_v2/threads/*/mark_seen*',
      '*/api/v1/direct_v2/threads/*/mark_visual_item_seen*',
      '*/direct_v2/seen*',
      '*/api/v1/direct_v2/visual_action/*',
    ],
    urlPatterns: [
      /fb_api_req_friendly_name=[^&]*mark(thread|threads|chat|message|item)?s?_?as?_?read/i,
      /fb_api_req_friendly_name=[^&]*mark_?(thread_)?seen/i,
    ],
    bodyPatterns: [
      // `useIGDMarkThreadAsReadMutation`, its `…ValidationMutation` twin, and
      // the older `DirectThreadMarkSeenMutation` family. Spelled out rather
      // than generalised: `\w*read\w*` would also match *Un*read — and
      // "Thread" contains "read" — so anything looser blocks the Mark as
      // unread button the user pressed on purpose.
      /mark_?threads?_?as_?read/i,
      /mark_?threads?_?read/i,
      /mark_?threads?_?seen/i,
      /mark_?chat_?as_?read/i,
      /mark_?message_?as_?read/i,
      /mark_?seen_?mutation/i,
      /direct\w*(markseen|markasread|markthreadseen|markread)/i,
      // Field names, for the REST and Lightspeed forms.
      /(^|[^\w])mark_(thread_)?(seen|read|as_read)([^\w]|$)/i,
      /(^|[^\w])(item_seen|thread_seen|visual_item_seen)([^\w]|$)/i,
      /(^|[^\w])last_read_watermark_(ts|timestamp)([^\w]|$)/i,
    ],
    socketPatterns: [
      /mark_thread_read/i,
      /mark_seen/i,
      /mark_read/i,
      /thread_seen/i,
      /read_receipt/i,
      /last_read_watermark/i,
    ],
  },
  {
    id: 'blockTyping',
    urlFilters: [
      '*/api/v1/direct_v2/threads/*/activity_status_indicator*',
      '*/direct_v2/*/activity_status*',
      '*/api/v1/direct_v2/threads/*/typing*',
    ],
    bodyPatterns: [
      /"?activity_status(_indicator)?"?/i,
      /typing_?indicator/i,
      /"?indicate_activity"?/i,
      /typing_?activity/i,
      /send_?typing/i,
    ],
    // The typing beacon is a realtime frame far more often than an HTTP call,
    // which is the whole reason the socket patch exists.
    socketPatterns: [
      /activity_status/i,
      /indicate_activity/i,
      /typing_activity/i,
      /ig_typing_indicator/i,
      /"typing"\s*:\s*(1|true)/i,
    ],
  },
  {
    id: 'blockLiveJoin',
    urlFilters: [
      '*/api/v1/live/*/heartbeat_and_get_viewer_count*',
      '*/api/v1/live/*/join*',
      '*/api/v1/live/*/viewer_list*',
    ],
    bodyPatterns: [
      /"?(join_request|live_heartbeat|broadcast_join)"?/i,
      /live_?join\w*mutation/i,
    ],
    socketPatterns: [/broadcast_join/i],
  },
];

/**
 * The escape hatch, checked before any body pattern.
 *
 * Instagram's newer direct stack batches several actions into one request, so
 * a payload can carry a read receipt *and* the message the user just typed. A
 * body that looks like it is sending something is never dropped, whatever else
 * it happens to contain — a receipt slipping through is a privacy miss, a
 * message that silently never sends is a broken app.
 */
export const NEVER_BLOCK: RegExp[] = [
  /send(message|mediamessage|reply|reaction|media|text)\w*mutation/i,
  /lssendmessage/i,
  /"?send_message_request"?/i,
  /"?message_text"?\s*:/i,
  /\/broadcast\/(text|media|link|reel_share|story_share|profile)/i,
  /unsend\w*mutation/i,
  // Marking a thread *unread* is a button the user pressed; never eat it.
  /mark_?threads?_?as_?unread/i,
  /mark_?threads?_?unread/i,
];

/** The master switch. When it's off, none of the signals above are armed. */
export const GHOST_MASTER = 'ghostMode';

export const GHOST_FEATURE_IDS = [GHOST_MASTER, ...GHOST_SIGNALS.map((s) => s.id)];

/**
 * Where the isolated world parks the armed signal list so the page-world half
 * can read it *synchronously* at `document_start`.
 *
 * The two scripts talk over `postMessage`, which needs a round trip, and the
 * isolated world has to wait on `chrome.storage` before it can answer. That
 * gap used to leave every patch disarmed for the first few milliseconds of a
 * page — and, worse, left the worker shim unable to decide whether to install
 * itself at all. `localStorage` is shared between the two worlds and is
 * readable with no await, so the previous answer is on hand immediately and
 * the round trip only ever corrects it.
 */
export const GHOST_CACHE_KEY = '__igfocus_ghost_signals__';

/**
 * Broadcast channel used to push settings changes into Instagram's workers,
 * which have no storage access and no `window` to post to.
 */
export const GHOST_CHANNEL = 'igfocus:ghost';

/** True for the four signals that sit under the master switch, not for the switch itself. */
export function isGhostSignal(featureId: string): boolean {
  return GHOST_SIGNALS.some((signal) => signal.id === featureId);
}

/**
 * Which signals are live right now.
 *
 * Gated three deep on purpose: the extension has to be on, Ghost Mode has to
 * be on, and the individual signal has to be on. Nothing here should ever
 * block a request because a value was missing.
 */
export function activeGhostSignals(
  enabled: boolean,
  settings: Record<string, unknown>,
): GhostSignal[] {
  if (!enabled || settings[GHOST_MASTER] !== true) return [];
  return GHOST_SIGNALS.filter((signal) => settings[signal.id] === true);
}

/**
 * The same `urlFilter` strings, as regular expressions.
 *
 * declarativeNetRequest only runs when its permission was granted and only
 * sees requests the browser routes through the network stack, so the page-world
 * interceptor re-checks the identical patterns rather than trusting that the
 * rules are in place.
 */
export function urlFilterToRegExp(filter: string): RegExp {
  const escaped = filter.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(escaped, 'i');
}

/**
 * Endpoints whose bodies are worth reading.
 *
 * Broad on purpose — it covers every Instagram API surface and excludes the
 * CDN, which is where the volume is. Narrowing it to `/api/graphql` was how
 * receipts posted to `/async/…` and `/api/v1/stories/…` used to get through.
 */
export const SHARED_ENDPOINTS =
  /\/(api\/)?graphql|\/graphql\/query|\/api\/v1\/|\/async\/|\/ajax\/|\/logging_client_events|\/direct_v2\/|\/stories\/reel\/seen/i;

/* ── Serialisation ───────────────────────────────────────────────────────
   Instagram's SharedWorker runs its own copy of the interceptor, built from
   a blob, so the patterns have to survive a trip through JSON.            */

export interface SerializedSignal {
  id: string;
  urls: string[];
  bodies: string[];
}

/** The signal table in a form a worker can rebuild with `new RegExp`. */
export function serializeSignals(): SerializedSignal[] {
  return GHOST_SIGNALS.map((signal) => ({
    id: signal.id,
    urls: [
      ...signal.urlFilters.map((filter) => urlFilterToRegExp(filter).source),
      ...(signal.urlPatterns ?? []).map((pattern) => pattern.source),
    ],
    bodies: signal.bodyPatterns.map((pattern) => pattern.source),
  }));
}

export const SERIALIZED_GUARDS = {
  shared: SHARED_ENDPOINTS.source,
  never: NEVER_BLOCK.map((pattern) => pattern.source),
};
