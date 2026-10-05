
import { GHOST_MASTER, GHOST_SIGNALS } from './ghost';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER, AUTOLIKE_RATE } from './autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER } from './unsend';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD } from './media';
import { EXPORT_AVAILABLE, EXPORT_MASTER } from './chat';
import { FOCUS_ACTION, FOCUS_COUNTER, FOCUS_LIMIT, FOCUS_MASTER } from './focus';
import { VIDEO_CONTROLS } from './video';

export type CategoryId =
  | 'focus'
  | 'feed'
  | 'stories'
  | 'messages'
  | 'privacy'
  | 'unsend'
  | 'archive'
  | 'media'
  | 'autolike'
  | 'social'
  | 'appearance'
  | 'data'
  | 'feedback';
export type FeatureValue = boolean | string;

interface BaseFeature {
  id: string;
  label: string;
  category: CategoryId;
  description?: string;
  experimental?: boolean;
  reloadOnEnable?: boolean;
  comingSoon?: boolean;
}

export interface ToggleFeature extends BaseFeature {
  type: 'toggle';
  default: boolean;
}

export interface SelectFeature extends BaseFeature {
  type: 'select';
  default: string;
  options: { value: string; label: string }[];
}

export interface ColorFeature extends BaseFeature {
  type: 'color';
  default: string;
}

export type Feature = ToggleFeature | SelectFeature | ColorFeature;

export interface Category {
  id: CategoryId;
  label: string;
  icon: string;
}

/*
 * The twelve categories, as the content script and the storage keys know
 * them. The popup groups these under six headings in `sections.ts`; the ids
 * here are load-bearing and the order is the order rows appear in.
 */
export const CATEGORIES: Category[] = [
  { id: 'focus', label: 'Focus & Screen Time', icon: 'timer' },
  { id: 'feed', label: 'Feed & Discovery', icon: 'compass' },
  { id: 'stories', label: 'Stories', icon: 'circle' },
  { id: 'messages', label: 'Messages & Navigation', icon: 'message' },
  { id: 'data', label: 'Data & Performance', icon: 'gauge' },
  { id: 'privacy', label: 'Ghost Mode', icon: 'ghost' },
  { id: 'unsend', label: 'Anti-Unsend', icon: 'rewind' },
  { id: 'archive', label: 'Chat Archive', icon: 'book' },
  { id: 'media', label: 'Media & Archiving', icon: 'save' },
  { id: 'autolike', label: 'Story Auto-Liker', icon: 'spark' },
  { id: 'social', label: 'Social Signals', icon: 'heart' },
  { id: 'appearance', label: 'Appearance', icon: 'palette' },
  { id: 'feedback', label: 'Notes & counters', icon: 'spark' },
];

export const FEATURES: Feature[] = [
  {
    id: FOCUS_MASTER,
    type: 'toggle',
    default: false,
    category: 'focus',
    label: 'Count my time on Instagram',
    description:
      'Counts the minutes you actually spend here — only while the tab is in front of you and something has moved in the last minute. Two open tabs cost one minute a minute, not two. The count is kept in this browser and is never sent anywhere.',
  },
  {
    id: FOCUS_LIMIT,
    type: 'select',
    default: '',
    category: 'focus',
    label: 'Daily limit',
    description:
      'How much of the day you want to give Instagram. Reaching it does whatever you pick below — and five more minutes is always one click away, as many times as you want them.',
    options: [
      { value: '', label: 'No limit' },
      { value: '15', label: '15 min' },
      { value: '30', label: '30 min' },
      { value: '45', label: '45 min' },
      { value: '60', label: '1 h' },
      { value: '90', label: '1 h 30' },
      { value: '120', label: '2 h' },
    ],
  },
  {
    id: FOCUS_ACTION,
    type: 'select',
    default: 'fade',
    category: 'focus',
    label: 'When you reach it',
    description:
      'The clock alone turns red and nothing else changes. Fading drains Instagram of colour and leaves every button working. Stopping puts a card over the page, with the way past it written on the card.',
    options: [
      { value: 'nudge', label: 'Turn the clock red' },
      { value: 'fade', label: 'Drain the colour' },
      { value: 'curtain', label: 'Stop the page' },
    ],
  },
  {
    id: FOCUS_COUNTER,
    type: 'toggle',
    default: false,
    category: 'focus',
    label: 'Show a small clock on the page',
    description:
      'A quiet pill in the corner of Instagram with today’s total in it. Click it to open IGFocus.',
  },
  {
    id: 'disableFeed',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide the home feed',
    description:
      'Hides the posts on the home page and keeps the stories above them. Messages, search and profiles keep working.',
    experimental: true,
  },
  {
    id: 'disableRecommendations',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide suggested posts',
    description:
      'Removes "Suggested for you" posts from the feed, leaving posts from people you actually follow.',
  },
  {
    id: 'hideSuggestedRail',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide the “Suggested for you” sidebar',
    description:
      'Removes the account-suggestion rail beside the feed, without touching the feed itself.',
  },
  {
    id: 'disableExplore',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide Explore',
    description:
      'Hides the Explore entry in the sidebar, and the Explore page itself shows a short note instead of the grid.',
  },
  {
    id: 'disableReels',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide Reels',
    description:
      'Hides the Reels tab and any Reel inline in the feed; the Reels page shows a short note instead.',
  },
  {
    id: 'hideStoriesHome',
    type: 'toggle',
    default: false,
    category: 'stories',
    label: 'Hide the Stories tray at home',
    description:
      'Removes the Stories tray from the home page only. Stories stay reachable from profiles. Instagram reloads once so the tray never gets a chance to paint.',
    reloadOnEnable: true,
  },
  {
    id: 'disableStoriesEverywhere',
    type: 'toggle',
    default: false,
    category: 'stories',
    label: 'Hide Stories everywhere',
    description: 'Removes the Stories tray, story rings on avatars, and the story viewer site-wide.',
  },

  {
    id: 'autoLikeStories',
    type: 'toggle',
    default: false,
    category: 'autolike',
    label: 'Auto-Like Stories (Safe Mode)',
    description:
      'Likes some of the stories you actually watch, after a human-length pause. Never all of them, never faster than 25 an hour or 120 a day, and never a sponsored one. Currently under patch: the click path is being rebuilt against Instagram’s new story player, and the switch is locked until it is safe.',
    experimental: true,
    comingSoon: !AUTOLIKE_AVAILABLE,
  },
  {
    id: 'autoLikeRate',
    type: 'select',
    default: 'natural',
    category: 'autolike',
    label: 'How often it likes',
    description:
      'The share of watched stories that get a like. The exact figure is re-drawn inside the band each session, so your ratio is never identical twice.',
    options: [
      { value: 'cautious', label: 'Cautious (~40%)' },
      { value: 'natural', label: 'Natural (~70%)' },
      { value: 'generous', label: 'Generous (~85%)' },
    ],
    comingSoon: !AUTOLIKE_AVAILABLE,
  },
  {
    id: 'grayNewMessages',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Gray out unread badges',
    description: 'Keeps the unread counts but drains their red so they stop pulling your eye.',
  },
  {
    id: 'disableNewMessages',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Hide unread badges',
    description: 'Removes unread counts and the red dot itself. Overrides the gray-out option.',
  },
  {
    id: 'jumpToDirect',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Open Instagram in the inbox',
    description:
      'Opening instagram.com lands you in your inbox instead of the feed. Going home from there still works. Instagram reloads once so you land there immediately.',
    reloadOnEnable: true,
  },
  {
    id: 'hideThreads',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Hide the Threads button',
    description: 'Removes the Threads cross-promo from the navigation menu.',
  },
  {
    id: 'ghostMode',
    type: 'toggle',
    default: false,
    category: 'privacy',
    label: 'Ghost Mode',
    description:
      'Stops Instagram reporting your activity back: story views, DM read receipts, typing indicators and live-viewer joins. Everything below is part of it. Instagram reloads once when you switch it on, so your inbox is covered from the first message.',
    reloadOnEnable: true,
  },
  {
    id: 'blockStorySeen',
    type: 'toggle',
    default: true,
    category: 'privacy',
    label: 'Block story view receipts',
    description:
      'Watch stories without appearing in the viewer list. The story still plays normally for you.',
  },
  {
    id: 'blockDmSeen',
    type: 'toggle',
    default: true,
    category: 'privacy',
    label: 'Block DM read receipts',
    description:
      'Read messages without sending a "Seen" back. Your own unread badges stay accurate.',
  },
  {
    id: 'blockTyping',
    type: 'toggle',
    default: true,
    category: 'privacy',
    label: 'Block typing indicators',
    description: 'The other side never sees the three dots while you write.',
  },
  {
    id: 'blockLiveJoin',
    type: 'toggle',
    default: true,
    category: 'privacy',
    label: 'Block live join notifications',
    description:
      'Watch a live broadcast without announcing your arrival. The viewer count may stop updating.',
    experimental: true,
  },
  {
    id: UNSEND_MASTER,
    type: 'toggle',
    default: false,
    category: 'unsend',
    label: 'Anti-Unsend Logger',
    description:
      'Keeps a private copy of the messages in a chat while you have it open. Anything the other person unsends is put straight back into the conversation, in red, in the place it was said — and kept in the log below. Local to this browser — nothing is uploaded, and Instagram is never told.',
    experimental: true,
    comingSoon: !UNSEND_AVAILABLE,
  },
  {
    id: EXPORT_MASTER,
    type: 'toggle',
    default: false,
    category: 'archive',
    label: 'Export a chat as a web page',
    description:
      'Puts an export button in any DM. It writes the thread to a single dark-mode web page — searchable, filterable by person, jump-to-day — that opens offline in any browser and carries no link to anything outside itself. Scroll the conversation up first: it can only save what has loaded. Currently under patch: the reader is being rebuilt against Instagram’s current Direct payloads, and the switch is locked until it is reliable.',
    experimental: true,
    comingSoon: !EXPORT_AVAILABLE,
  },
  {
    id: VIDEO_CONTROLS,
    type: 'toggle',
    default: true,
    category: 'media',
    label: 'Video controls',
    description:
      'Hover a video or Reel for a seek bar, its length and a speed button. ← and → skip 5 seconds, and the speed you pick stays for the next video.',
  },
  {
    id: MEDIA_DOWNLOAD,
    type: 'toggle',
    default: false,
    category: 'media',
    label: 'Save button on photos, videos & Reels',
    description:
      'Hover a photo, video or Reel and a save button appears. It downloads the full-resolution file Instagram itself fetched, not the re-encode sized for your screen. Profile pictures get their own pair: view one full size, or save it.',
    experimental: true,
  },
  {
    id: MEDIA_AUDIO,
    type: 'toggle',
    default: false,
    category: 'media',
    label: 'MP3 audio extractor',
    description:
      'Adds a second button on anything with a soundtrack: the audio is decoded and encoded to MP3 in your own browser. Switching it on asks for read access to Instagram’s media host, which is the only way to get at the bytes.',
    experimental: true,
  },
  {
    id: MEDIA_BATCH,
    type: 'toggle',
    default: false,
    category: 'media',
    label: 'Save a whole story or highlight',
    description:
      'A "save all" button in the story viewer takes the whole timeline — or an entire highlight — in one click, in the order it was posted.',
    experimental: true,
  },
  {
    id: 'disableCounts',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Hide like & follower counts',
    description: 'Hides the numbers on posts and profiles. The actions themselves still work.',
  },
  {
    id: 'disableComments',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Hide comments',
    description: 'Hides comment threads and the comment composer under posts.',
    experimental: true,
  },
  {
    id: 'disableNotes',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Hide Notes',
    description: 'Removes the Notes bubbles above your inbox list.',
    experimental: true,
  },
  {
    id: 'grayscale',
    type: 'toggle',
    default: false,
    category: 'appearance',
    label: 'Grayscale',
    description: 'Drains all color from Instagram. Photos stay legible, but far less pull.',
    experimental: true,
  },
  {
    id: 'squareCorners',
    type: 'toggle',
    default: false,
    category: 'appearance',
    label: 'Square corners & avatars',
    description: 'Removes every border radius, including the circular crop on profile pictures.',
  },
  {
    id: 'fontOverride',
    type: 'select',
    default: '',
    category: 'appearance',
    label: 'Site-wide font',
    description: 'Replaces Instagram’s typeface with one of your own.',
    options: [
      { value: '', label: 'Instagram default' },
      { value: 'Noto Sans', label: 'Noto Sans' },
      { value: 'Inter', label: 'Inter' },
      { value: 'Georgia', label: 'Georgia' },
      { value: 'system-ui', label: 'System UI' },
      { value: 'ui-monospace, SFMono-Regular, Menlo, monospace', label: 'Monospace' },
    ],
  },
  {
    id: 'accentColor',
    type: 'color',
    default: '',
    category: 'appearance',
    label: 'Accent color',
    description: 'Recolors links, buttons and the active navigation state.',
  },
  {
    id: 'renameTab',
    type: 'toggle',
    default: true,
    category: 'appearance',
    label: 'Name the tab “IGFocus”',
    description:
      'The tab reads “IGFocus” instead of announcing Instagram every time you glance at the tab bar.',
  },
  {
    id: 'toolbarBadge',
    type: 'toggle',
    default: true,
    category: 'feedback',
    label: 'Live counter',
    description:
      'The IGFocus icon in your toolbar, and its row in Instagram’s menu, show how many distractions and “Seen” receipts it has stopped on that tab.',
  },
  {
    id: 'pageNotes',
    type: 'toggle',
    default: true,
    category: 'feedback',
    label: 'Notes on Instagram',
    description:
      'A small note in the corner when Ghost Mode stops a “Seen”, when you unlock an achievement, and once a week with your week in numbers.',
  },
  {
    id: 'blockVideos',
    type: 'toggle',
    default: false,
    category: 'data',
    label: 'Block all videos',
    description: 'Stops video elements from loading or playing anywhere on the site.',
  },
  {
    id: 'blockImages',
    type: 'toggle',
    default: false,
    category: 'data',
    label: 'Block all images',
    description: 'Stops photos from loading. Heavy-handed, but the fastest Instagram there is.',
  },
];

export const FEATURES_BY_ID: Record<string, Feature> = Object.fromEntries(
  FEATURES.map((f) => [f.id, f]),
);

export type Settings = Record<string, FeatureValue>;

export const DEFAULT_SETTINGS: Settings = Object.fromEntries(
  FEATURES.map((f) => [f.id, f.default]),
);
export const RELOAD_ON_ENABLE: string[] = FEATURES.filter((f) => f.reloadOnEnable).map(
  (f) => f.id,
);
export function isActive(feature: Feature, value: FeatureValue | undefined): boolean {
  if (value === undefined) return false;
  return value !== feature.default;
}

const GHOST_SIGNAL_IDS = new Set(GHOST_SIGNALS.map((signal) => signal.id));
export function isAutoLikeOption(featureId: string): boolean {
  return featureId === AUTOLIKE_RATE;
}
const FOCUS_OPTION_IDS = new Set([FOCUS_LIMIT, FOCUS_ACTION, FOCUS_COUNTER]);

/** The settings under the timer, which mean nothing until it is running. */
export function isFocusOption(featureId: string): boolean {
  return FOCUS_OPTION_IDS.has(featureId);
}
/**
 * Whether a feature is doing something right now.
 *
 * Not the same question as "is it set to something other than its default":
 * a Ghost Mode signal is on out of the box and does nothing at all until Ghost
 * Mode itself is on, and the same is true of the settings under the timer and
 * the auto-liker. This is the one place that knows the difference, so the
 * count in the footer and the filter beside the search always agree.
 */
export function isCounted(feature: Feature, settings: Settings): boolean {
  if (feature.comingSoon) return false;
  if (GHOST_SIGNAL_IDS.has(feature.id)) {
    return settings[GHOST_MASTER] === true && settings[feature.id] === true;
  }
  if (isAutoLikeOption(feature.id)) {
    return settings[AUTOLIKE_MASTER] === true && isActive(feature, settings[feature.id]);
  }
  if (isFocusOption(feature.id)) {
    return settings[FOCUS_MASTER] === true && isActive(feature, settings[feature.id]);
  }
  return isActive(feature, settings[feature.id]);
}

export function activeCount(features: Feature[], settings: Settings): number {
  return features.filter((feature) => isCounted(feature, settings)).length;
}
