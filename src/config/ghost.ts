/**
 * The signal catalogue behind Ghost Mode.
 *
 * Instagram reports "you saw this" over three different transports, so one
 * definition here feeds all three blockers:
 *
 *   `urlFilters`   → declarativeNetRequest rules, built in the background
 *   `bodyPatterns` → the page-world interceptor, for the batched calls that
 *                    share one URL (`/api/graphql`) and can only be told
 *                    apart by their payload
 *   `socketPatterns` → outgoing realtime frames, same idea
 *
 * Each `id` is also the feature id in `features.ts`, which is what ties a
 * toggle in the popup to the rules it switches on.
 */

export interface GhostSignal {
  id: string;
  /**
   * declarativeNetRequest `urlFilter` values. `*` is a wildcard; every rule is
   * additionally scoped to instagram.com, so these only need the path.
   */
  urlFilters: string[];
  /**
   * Tested against the request body of anything posted to a shared endpoint.
   * Deliberately narrow: a false positive here drops a message someone is
   * trying to send, which is far worse than a receipt slipping through.
   */
  bodyPatterns: RegExp[];
  /** Tested against outgoing WebSocket frames that are readable as text. */
  socketPatterns: RegExp[];
}

export const GHOST_SIGNALS: GhostSignal[] = [
  {
    id: 'blockStorySeen',
    urlFilters: [
      '*/api/v1/stories/reel/seen*',
      '*/stories/reel/seen*',
      '*/api/v1/media/seen*',
    ],
    bodyPatterns: [
      /"?(reel_seen|stories_seen|story_seen)"?/i,
      /PolarisStories\w*Seen\w*Mutation/i,
      /\b\w*Reel\w*SeenMutation\b/i,
    ],
    socketPatterns: [/reel_seen/i, /story_seen/i],
  },
  {
    id: 'blockDmSeen',
    urlFilters: [
      '*/api/v1/direct_v2/threads/*/items/*/seen*',
      '*/api/v1/direct_v2/visual_threads/*/item_seen*',
      '*/api/v1/direct_v2/threads/*/mark_seen*',
      '*/direct_v2/seen*',
      '*/api/v1/direct_v2/visual_action/*',
    ],
    bodyPatterns: [
      /Direct\w*(MarkSeen|MarkAsRead|MarkThreadSeen)\w*/i,
      /"?mark_(thread_)?(seen|as_read)"?/i,
      /"?(item_seen|thread_seen|read_state)"?\s*:/i,
    ],
    socketPatterns: [/mark_seen/i, /"op"\s*:\s*"replace".*read_state/i],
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
      /Direct\w*TypingIndicator\w*/i,
      /"?indicate_activity"?/i,
    ],
    // The typing beacon is a realtime frame far more often than an HTTP call,
    // which is the whole reason the socket patch exists.
    socketPatterns: [/activity_status/i, /indicate_activity/i, /"typing"\s*:\s*(1|true)/i],
  },
  {
    id: 'blockLiveJoin',
    urlFilters: [
      '*/api/v1/live/*/heartbeat_and_get_viewer_count*',
      '*/api/v1/live/*/join*',
      '*/api/v1/live/*/viewer_list*',
    ],
    bodyPatterns: [/"?(join_request|live_heartbeat|broadcast_join)"?/i],
    socketPatterns: [/broadcast_join/i],
  },
];

/** The master switch. When it's off, none of the signals above are armed. */
export const GHOST_MASTER = 'ghostMode';

export const GHOST_FEATURE_IDS = [GHOST_MASTER, ...GHOST_SIGNALS.map((s) => s.id)];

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

/** Endpoints that carry many different actions and can only be told apart by payload. */
export const SHARED_ENDPOINTS =
  /\/(api\/)?graphql|\/graphql\/query|\/api\/v1\/direct_v2\/|\/ajax\/bulk-route-definitions|\/logging_client_events/i;
