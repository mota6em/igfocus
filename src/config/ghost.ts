
export interface GhostSignal {
  id: string;
  urlFilters: string[];
  urlPatterns?: RegExp[];
  bodyPatterns: RegExp[];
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
      /fb_api_req_friendly_name=[^&]*(reel|stor(y|ies))[^&]*seen/i,
      /fb_api_req_friendly_name=[^&]*seen[^&]*(reel|stor(y|ies))/i,
    ],
    bodyPatterns: [
      /(reel|reels|story|stories)\w*seen\w*mutation/i,
      /seen\w*(reel|reels|story|stories)\w*mutation/i,
      /fb_api_req_friendly_name=[^&\s"]*(reel|stor(y|ies))[^&\s"]*seen/i,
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
      /mark_?threads?_?as_?read/i,
      /mark_?threads?_?read/i,
      /mark_?threads?_?seen/i,
      /mark_?chat_?as_?read/i,
      /mark_?message_?as_?read/i,
      /mark_?seen_?mutation/i,
      /direct\w*(markseen|markasread|markthreadseen|markread)/i,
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
export const NEVER_BLOCK: RegExp[] = [
  /send(message|mediamessage|reply|reaction|media|text)\w*mutation/i,
  /lssendmessage/i,
  /"?send_message_request"?/i,
  /"?message_text"?\s*:/i,
  /\/broadcast\/(text|media|link|reel_share|story_share|profile)/i,
  /unsend\w*mutation/i,
  /mark_?threads?_?as_?unread/i,
  /mark_?threads?_?unread/i,
];
export const GHOST_MASTER = 'ghostMode';

export const GHOST_FEATURE_IDS = [GHOST_MASTER, ...GHOST_SIGNALS.map((s) => s.id)];
export const GHOST_CACHE_KEY = '__igfocus_ghost_signals__';
export const GHOST_CHANNEL = 'igfocus:ghost';
// The page-world interceptor announces itself, the isolated world answers with
// the signals to block. See src/config/harvest.ts for how the nonce is used.
export const GHOST_READY = 'igfocus:ghost:ready';
export const GHOST_CONFIG = 'igfocus:ghost:config';
/**
 * Posted by the page world each time a receipt is stopped, so the popup can
 * say how much Ghost Mode has actually done. A count and nothing else: no
 * URL, no body, no thread — the number is the whole of what leaves the page.
 */
export const GHOST_BLOCKED = 'igfocus:ghost:blocked';
export function isGhostSignal(featureId: string): boolean {
  return GHOST_SIGNALS.some((signal) => signal.id === featureId);
}
export function activeGhostSignals(
  enabled: boolean,
  settings: Record<string, unknown>,
): GhostSignal[] {
  if (!enabled || settings[GHOST_MASTER] !== true) return [];
  return GHOST_SIGNALS.filter((signal) => settings[signal.id] === true);
}
export function urlFilterToRegExp(filter: string): RegExp {
  const escaped = filter.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(escaped, 'i');
}
export const SHARED_ENDPOINTS =
  /\/(api\/)?graphql|\/graphql\/query|\/api\/v1\/|\/async\/|\/ajax\/|\/logging_client_events|\/direct_v2\/|\/stories\/reel\/seen/i;

export interface SerializedSignal {
  id: string;
  urls: string[];
  bodies: string[];
}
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
