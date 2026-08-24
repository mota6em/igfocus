
import { GHOST_MASTER, GHOST_SIGNALS } from './ghost';
import { AUTOLIKE_AVAILABLE, AUTOLIKE_MASTER, AUTOLIKE_RATE } from './autolike';
import { UNSEND_AVAILABLE, UNSEND_MASTER } from './unsend';
import { MEDIA_AUDIO, MEDIA_BATCH, MEDIA_DOWNLOAD } from './media';
import { EXPORT_AVAILABLE, EXPORT_MASTER } from './chat';

export type CategoryId =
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
  | 'data';
export type ColumnId = 'primary' | 'unique';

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
  column: ColumnId;
}

export const CATEGORIES: Category[] = [
  { id: 'feed', label: 'Feed & Discovery', icon: 'compass', column: 'primary' },
  { id: 'stories', label: 'Stories', icon: 'circle', column: 'primary' },
  { id: 'messages', label: 'Messages & Navigation', icon: 'message', column: 'primary' },
  { id: 'data', label: 'Data & Performance', icon: 'gauge', column: 'primary' },

  { id: 'privacy', label: 'Ghost Mode', icon: 'ghost', column: 'unique' },
  { id: 'unsend', label: 'Anti-Unsend', icon: 'rewind', column: 'unique' },
  { id: 'archive', label: 'Chat Archive', icon: 'book', column: 'unique' },
  { id: 'media', label: 'Media & Archiving', icon: 'save', column: 'unique' },
  { id: 'autolike', label: 'Story Auto-Liker', icon: 'spark', column: 'unique' },
  { id: 'social', label: 'Social Signals', icon: 'heart', column: 'unique' },
  { id: 'appearance', label: 'Appearance', icon: 'palette', column: 'unique' },
];

export function categoriesIn(column: ColumnId): Category[] {
  return CATEGORIES.filter((category) => category.column === column);
}

export const FEATURES: Feature[] = [
  {
    id: 'disableFeed',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Disable Feed',
    description:
      'Hides the entire home timeline. Instagram still loads, but the main column stays empty.',
    experimental: true,
  },
  {
    id: 'disableRecommendations',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Disable suggested posts',
    description:
      'Removes "Suggested for you" posts from the feed, leaving posts from people you actually follow.',
  },
  {
    id: 'hideSuggestedRail',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Hide "Suggested for you" sidebar',
    description:
      'Removes the account-suggestion rail beside the feed, without touching the feed itself.',
  },
  {
    id: 'disableExplore',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Disable Explore page',
    description: 'Hides the Explore entry in the sidebar and blanks the Explore page itself.',
  },
  {
    id: 'disableReels',
    type: 'toggle',
    default: false,
    category: 'feed',
    label: 'Disable Reels page & Reels videos',
    description: 'Hides the Reels tab and any Reel that appears inline in the feed.',
  },
  {
    id: 'hideStoriesHome',
    type: 'toggle',
    default: false,
    category: 'stories',
    label: 'Hide Stories section',
    description:
      'Removes the Stories tray from the main page only. Stories stay reachable elsewhere. Instagram reloads so the tray never gets a chance to paint.',
    reloadOnEnable: true,
  },
  {
    id: 'disableStoriesEverywhere',
    type: 'toggle',
    default: false,
    category: 'stories',
    label: 'Disable Stories everywhere',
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
    label: 'Gray out "New messages" labels',
    description: 'Keeps unread badges visible but drains their color so they stop pulling your eye.',
  },
  {
    id: 'disableNewMessages',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Disable "New messages" labels entirely',
    description: 'Hides unread counts and badges completely. Overrides the gray-out option.',
  },
  {
    id: 'jumpToDirect',
    type: 'toggle',
    default: false,
    category: 'messages',
    label: 'Jump straight to Direct',
    description:
      'Opening instagram.com sends you to your inbox instead of the feed. Navigating back home still works. Instagram reloads on the spot so you land there immediately.',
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
      'Stops Instagram reporting your activity back: story views, DM read receipts, typing indicators and live-viewer joins. Everything below is part of it.',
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
    label: 'Interactive HTML chat exporter',
    description:
      'Puts an export button in any DM. It writes the thread to a single dark-mode web page — searchable, filterable by person, jump-to-day — that opens offline in any browser and carries no link to anything outside itself. Scroll the conversation up first: it can only save what has loaded. Currently under patch: the reader is being rebuilt against Instagram’s current Direct payloads, and the switch is locked until it is reliable.',
    experimental: true,
    comingSoon: !EXPORT_AVAILABLE,
  },
  {
    id: MEDIA_DOWNLOAD,
    type: 'toggle',
    default: false,
    category: 'media',
    label: 'One-click media downloader',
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
    label: 'Batch story & highlight saver',
    description:
      'A "save all" button in the story viewer takes the whole timeline — or an entire highlight — in one click, in the order it was posted.',
    experimental: true,
  },
  {
    id: 'disableCounts',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Disable like & follower counts',
    description: 'Hides the numbers on posts and profiles. The actions themselves still work.',
  },
  {
    id: 'disableComments',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Disable Comments',
    description: 'Hides comment threads and the comment composer under posts.',
    experimental: true,
  },
  {
    id: 'disableNotes',
    type: 'toggle',
    default: false,
    category: 'social',
    label: 'Disable Notes',
    description: 'Removes the Notes bubbles above your inbox list.',
    experimental: true,
  },
  {
    id: 'grayscale',
    type: 'toggle',
    default: false,
    category: 'appearance',
    label: 'Grayscale mode',
    description: 'Drains all color from Instagram. Photos stay legible, but far less pull.',
    experimental: true,
  },
  {
    id: 'squareCorners',
    type: 'toggle',
    default: false,
    category: 'appearance',
    label: 'Force square corners & avatars',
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
    label: 'Rename browser tab to IGFocus',
    description:
      'The tab reads "IGFocus" instead of announcing Instagram every time you glance at it.',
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

const COLUMN_BY_CATEGORY: Record<string, ColumnId> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category.column]),
);
export function featuresIn(column: ColumnId): Feature[] {
  return FEATURES.filter((feature) => COLUMN_BY_CATEGORY[feature.category] === column);
}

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
export function activeCount(features: Feature[], settings: Settings): number {
  const ghosting = settings[GHOST_MASTER] === true;
  const liking = settings[AUTOLIKE_MASTER] === true;
  return features.filter((feature) => {
    if (feature.comingSoon) return false;
    if (GHOST_SIGNAL_IDS.has(feature.id)) return ghosting && settings[feature.id] === true;
    if (isAutoLikeOption(feature.id)) return liking && isActive(feature, settings[feature.id]);
    return isActive(feature, settings[feature.id]);
  }).length;
}
