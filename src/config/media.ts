/**
 * The Media & Archiving suite's logic, with nothing in it that needs a browser.
 *
 * Everything the downloader decides — which candidate is the full-resolution
 * one, what a file ends up called, which assets belong to the page you are
 * looking at — is a pure function here, because all of it is testable and none
 * of it is observable once it has gone wrong: a filename that silently
 * collapses to `_.jpg`, a "high resolution" download that quietly saved the
 * 240px thumbnail. `npm run check:media` drives the lot.
 */

export const MEDIA_DOWNLOAD = 'mediaDownloader';
export const MEDIA_AUDIO = 'mediaAudio';
export const MEDIA_BATCH = 'mediaBatch';

export const MEDIA_CHANNEL = 'igfocus:media:assets';
export const MEDIA_READY = 'igfocus:media:ready';

/**
 * Where Instagram's media actually lives. Optional rather than required: the
 * suite only needs to *read* CDN bytes for the MP3 extractor, so the install
 * prompt shouldn't mention it until someone switches that on.
 */
export const MEDIA_ORIGINS = ['*://*.cdninstagram.com/*', '*://*.fbcdn.net/*'];

/** Ceilings, so a sniffer sitting in front of every response stays cheap. */
export const MAX_PAYLOAD = 4 * 1024 * 1024;
export const MAX_DEPTH = 24;
export const MAX_ASSETS = 400;

/** Between saves in a batch, so a highlight of 60 doesn't arrive as a flood. */
export const BATCH_GAP_MS = 400;

export type MediaKind = 'image' | 'video';

export interface MediaAsset {
  key: string;
  kind: MediaKind;
  url: string;
  width: number;
  height: number;
  owner: string;
  code: string;
  takenAt: number;
  story: boolean;
}

interface Sized {
  url: string;
  width: number;
  height: number;
}

const KNOWN_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'mp4', 'm4v', 'mov', 'webm'];

/** Keys whose contents are a story reel, whatever shape the response takes. */
const STORY_KEYS = /reels_media|reels_tray|story|stories|highlight/i;

function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function sizedList(value: unknown): Sized[] {
  if (!Array.isArray(value)) return [];
  const out: Sized[] = [];
  for (const entry of value) {
    const item = record(entry);
    const url = text(item?.url) || text(item?.src);
    if (!url) continue;
    out.push({
      url,
      width: count(item?.width) || count(item?.config_width),
      height: count(item?.height) || count(item?.config_height),
    });
  }
  return out;
}

/** The largest of Instagram's candidate list — the whole point of the feature. */
export function bestCandidate(candidates: Sized[]): Sized | null {
  let best: Sized | null = null;
  for (const candidate of candidates) {
    if (!candidate.url) continue;
    const area = candidate.width * candidate.height;
    const bestArea = best ? best.width * best.height : -1;
    if (!best || area > bestArea) best = candidate;
  }
  return best;
}

export function extensionOf(asset: Pick<MediaAsset, 'url' | 'kind'>): string {
  const path = asset.url.split(/[?#]/)[0];
  const match = path.match(/\.([A-Za-z0-9]{2,4})$/);
  const found = match ? match[1].toLowerCase() : '';
  if (KNOWN_EXTENSIONS.includes(found)) return found;
  return asset.kind === 'video' ? 'mp4' : 'jpg';
}

/**
 * A filename Chrome will accept. Everything it refuses is dropped rather than
 * substituted, but a name that empties out entirely falls back instead of
 * producing a file called `.jpg` — and non-Latin handles are kept as they are.
 */
export function safeName(value: string, fallback = 'instagram'): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.\s_]+|[.\s_]+$/g, '')
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : fallback;
}

/** Instagram sends seconds; a few endpoints send milliseconds. Both work. */
export function stampOf(takenAt: number): string {
  if (!Number.isFinite(takenAt) || takenAt <= 0) return '';
  const ms = takenAt > 1e12 ? takenAt : takenAt * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fileName(asset: MediaAsset, index = 0): string {
  const owner = safeName(asset.owner);
  const stamp = stampOf(asset.takenAt);
  const tag = safeName(asset.code || asset.key, 'media');
  const suffix = index > 0 ? `_${String(index + 1).padStart(2, '0')}` : '';
  const stem = [stamp, tag].filter(Boolean).join('_');
  return `IGFocus/${owner}/${stem}${suffix}.${extensionOf(asset)}`;
}

export function audioName(asset: MediaAsset): string {
  return fileName(asset).replace(/\.[A-Za-z0-9]+$/, '.mp3');
}

export function avatarUrl(url: string): string {
  if (!url.startsWith('http')) return '';
  try {
    const parsed = new URL(url);
    const kept = parsed.pathname
      .split('/')
      .filter((part) => !/^[sp]\d+x\d+$/.test(part) && !/^c\d+\.\d+\.\d+\.\d+a?$/.test(part));
    parsed.pathname = kept.join('/');
    return parsed.toString();
  } catch {
    return url;
  }
}

export function avatarName(owner: string, at = Date.now()): string {
  const stamp = stampOf(at > 1e12 ? at : at * 1000);
  const who = safeName(owner, 'profile');
  return `IGFocus/${who}/${[stamp, 'profile'].filter(Boolean).join('_')}.jpg`;
}

/**
 * The two questions the background asks before it downloads anything.
 *
 * A content script is the part of an extension a hostile page gets closest to,
 * and `chrome.downloads` will fetch whatever it is handed and write it wherever
 * it is told. So the URL has to be Instagram's own, and the name has to stay
 * inside the folder it claims to be in.
 */
export function isSavableUrl(url: string): boolean {
  return /^https:\/\/[^/]*(cdninstagram\.com|fbcdn\.net|instagram\.com)\//i.test(url);
}

export function isSafeFilename(name: string): boolean {
  if (name.length === 0 || name.length > 220) return false;
  if (name.startsWith('/') || name.startsWith('\\')) return false;
  if (name.includes('..')) return false;
  if (/^[A-Za-z]:/.test(name)) return false;
  return !/[\u0000-\u001f]/.test(name);
}

export function codeFromHref(href: string): string {
  const match = href.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : '';
}

export function ownerFromPath(pathname: string): string {
  const match = pathname.match(/^\/stories\/(?!highlights)([^/]+)/);
  return match ? match[1] : '';
}

export function isStoryPath(pathname: string): boolean {
  return pathname.startsWith('/stories/');
}

function username(value: unknown): string {
  const owner = record(value);
  return owner ? text(owner.username) : '';
}

/**
 * What a media node inherits from the response around it. A carousel child
 * carries neither the shortcode nor the account that posted it; a story item
 * carries neither the owner nor the fact that it is a story.
 */
interface Context {
  owner: string;
  code: string;
  takenAt: number;
  story: boolean;
}

function extend(context: Context, node: Record<string, unknown>): Context {
  return {
    owner: username(node.user) || username(node.owner) || text(node.username) || context.owner,
    code: text(node.code) || text(node.shortcode) || context.code,
    takenAt:
      count(node.taken_at) ||
      count(node.taken_at_timestamp) ||
      count(node.device_timestamp) ||
      context.takenAt,
    story: context.story || node.expiring_at !== undefined,
  };
}

/**
 * One asset per media item, video winning over its own thumbnail — a post is
 * saved as the thing it is, and the MP3 extractor wants that same URL anyway.
 */
function assetOf(node: Record<string, unknown>, context: Context): MediaAsset | null {
  const videos = sizedList(node.video_versions);
  const legacyVideo = text(node.video_url);
  const dimensions = record(node.dimensions);
  const fallbackSize = {
    width: count(dimensions?.width) || count(node.original_width),
    height: count(dimensions?.height) || count(node.original_height),
  };

  const images = [
    ...sizedList(record(node.image_versions2)?.candidates),
    ...sizedList(record(node.image_versions)?.candidates),
    ...sizedList(node.display_resources),
  ];
  const legacyImage = text(node.display_url) || text(node.thumbnail_src);

  let kind: MediaKind = 'image';
  let picked: Sized | null = null;

  if (videos.length > 0 || legacyVideo) {
    kind = 'video';
    picked = bestCandidate(videos) ?? (legacyVideo ? { url: legacyVideo, ...fallbackSize } : null);
  } else if (images.length > 0 || legacyImage) {
    picked = bestCandidate(images) ?? (legacyImage ? { url: legacyImage, ...fallbackSize } : null);
  }

  if (!picked) return null;

  const key = text(node.pk) || text(node.id) || context.code || picked.url;
  return {
    key,
    kind,
    url: picked.url,
    width: picked.width,
    height: picked.height,
    owner: context.owner,
    code: context.code,
    takenAt: context.takenAt,
    story: context.story,
  };
}

/**
 * Every media item in a response, whatever endpoint produced it.
 *
 * A deep walk rather than a set of paths on purpose: Instagram serves the same
 * media through the REST API, three generations of GraphQL and whatever the
 * web app is being migrated to this quarter, and the shapes differ only in the
 * envelope. The leaves — `image_versions2.candidates`, `video_versions`,
 * `display_resources` — have outlived every one of those envelopes.
 */
export function harvest(payload: unknown): MediaAsset[] {
  const found = new Map<string, MediaAsset>();
  walk(payload, { owner: '', code: '', takenAt: 0, story: false }, found, new WeakSet(), 0);
  return [...found.values()];
}

function walk(
  node: unknown,
  context: Context,
  found: Map<string, MediaAsset>,
  seen: WeakSet<object>,
  depth: number,
) {
  if (depth > MAX_DEPTH || found.size >= MAX_ASSETS) return;
  const current = record(node);
  if (!current) return;
  // Cheap insurance: a response is JSON, but this also runs over live objects
  // in the tests, and one cycle would otherwise be an infinite walk.
  if (seen.has(current)) return;
  seen.add(current);

  if (Array.isArray(node)) {
    for (const child of node) walk(child, context, found, seen, depth + 1);
    return;
  }

  const next = extend(context, current);
  const asset = assetOf(current, next);
  if (asset) {
    const id = `${asset.kind}:${asset.key}`;
    const existing = found.get(id);
    if (!existing || asset.width * asset.height > existing.width * existing.height) {
      found.set(id, asset);
    }
  }

  for (const [key, value] of Object.entries(current)) {
    if (value === null || typeof value !== 'object') continue;
    walk(value, STORY_KEYS.test(key) ? { ...next, story: true } : next, found, seen, depth + 1);
  }
}

/** Adds to the catalog, keeping the larger copy when the same item comes twice. */
export function mergeAssets(catalog: Map<string, MediaAsset>, incoming: MediaAsset[]): MediaAsset[] {
  const added: MediaAsset[] = [];
  for (const asset of incoming) {
    const id = `${asset.kind}:${asset.key}`;
    const existing = catalog.get(id);
    if (existing && existing.width * existing.height >= asset.width * asset.height) continue;
    catalog.set(id, asset);
    added.push(asset);
  }
  return added;
}

export function byTime(assets: MediaAsset[]): MediaAsset[] {
  return [...assets].sort((a, b) => a.takenAt - b.takenAt);
}

/**
 * What "save everything here" means on the page you are on: a story timeline
 * for the account whose stories are open, or every item of one post.
 */
export function assetsForPath(assets: MediaAsset[], pathname: string): MediaAsset[] {
  if (isStoryPath(pathname)) {
    const owner = ownerFromPath(pathname);
    const stories = assets.filter((asset) => asset.story);
    // A highlight's URL names the highlight, not the account, so an unmatched
    // owner falls back to every story item currently known.
    const mine = owner
      ? stories.filter((asset) => asset.owner.toLowerCase() === owner.toLowerCase())
      : stories;
    return byTime(mine.length > 0 ? mine : stories);
  }

  const code = codeFromHref(pathname);
  if (!code) return [];
  return assets.filter((asset) => asset.code === code);
}

/**
 * The stable half of a CDN URL: its file name.
 *
 * Instagram re-signs a URL on every request, so the query string differs each
 * time the same file is served — and the size it was served at lives in the
 * *path* (`/s640x640/`), not in the name. So the name alone identifies the
 * media across both, which is what lets a 640px `<img src>` on screen be
 * matched to the 1080px original in the catalog.
 */
export function urlStem(url: string): string {
  const path = url.split(/[?#]/)[0];
  return path.slice(path.lastIndexOf('/') + 1);
}

export function matchByUrl(assets: MediaAsset[], url: string): MediaAsset | null {
  if (!url) return null;
  const stem = urlStem(url);
  if (!stem) return null;
  for (const asset of assets) {
    if (asset.url === url) return asset;
    if (urlStem(asset.url) === stem) return asset;
  }
  return null;
}
