
export const MEDIA_DOWNLOAD = 'mediaDownloader';
export const MEDIA_AUDIO = 'mediaAudio';
export const MEDIA_BATCH = 'mediaBatch';

export const MEDIA_CHANNEL = 'igfocus:media:assets';
export const MEDIA_READY = 'igfocus:media:ready';
export const MEDIA_ORIGINS = ['*://*.cdninstagram.com/*', '*://*.fbcdn.net/*'];
export const MAX_PAYLOAD = 4 * 1024 * 1024;
export const MAX_DEPTH = 24;
export const MAX_ASSETS = 400;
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

/* Instagram's own web app id; its api/v1 answers nothing without it. */
export const IG_APP_ID = '936619743392459';

export const AVATAR_CHANNEL = 'igfocus:media:avatars';

/* Instagram's Android app: the only client its users/{id}/info hands the original to. */
export const IG_MOBILE_APP_ID = '567067343352427';
export const IG_MOBILE_UA =
  'Instagram 361.0.0.35.82 Android (34/14; 420dpi; 1080x2340; samsung; SM-S918B; dm3q; qcom; en_US; 674675155)';

/** A profile picture and how many pixels wide it really is. */
export interface AvatarFind {
  url: string;
  width: number;
}

/** One found in Instagram's own data, with whose it is. */
export interface OwnedAvatar extends AvatarFind {
  username: string;
  id: string;
}

interface AvatarVersion {
  url?: unknown;
  width?: unknown;
}

/* The size Instagram signs into the address: `s320x320` in the path or in `stp`. */
export function avatarSize(url: string): number {
  const match = url.match(/(?:^|[/_=.-])[sp](\d{2,4})x\d{2,4}(?=[/_&.?-]|$)/);
  return match ? Number(match[1]) : 0;
}

function find(url: unknown, stated: unknown, guess: number): AvatarFind | null {
  if (typeof url !== 'string' || !isSavableUrl(url)) return null;
  const width = typeof stated === 'number' && stated > 0 ? stated : avatarSize(url) || guess;
  return { url, width };
}

/** The widest of several finds; ties go to the earlier one. */
export function widestAvatar(...finds: (AvatarFind | null | undefined)[]): AvatarFind | null {
  let best: AvatarFind | null = null;
  for (const one of finds) if (one && one.url && (!best || one.width > best.width)) best = one;
  return best;
}

/*
 * The biggest profile picture in one Instagram user object, whichever shape it
 * came in: `hd_profile_pic_url_info` is the original (up to 1080px; the profile
 * page query and users/{id}/info carry it), `hd_profile_pic_versions` the
 * scaled copies, `profile_pic_url_hd` the 320px one web_profile_info gives,
 * and `profile_pic_url` the 150px thumbnail the page draws.
 */
export function avatarFromUser(user: unknown): AvatarFind | null {
  if (!user || typeof user !== 'object') return null;
  const u = user as Record<string, unknown>;
  const info = (u.hd_profile_pic_url_info ?? null) as AvatarVersion | null;
  const versions = Array.isArray(u.hd_profile_pic_versions) ? (u.hd_profile_pic_versions as AvatarVersion[]) : [];
  return widestAvatar(
    info ? find(info.url, info.width, 1080) : null,
    ...versions.map((v) => find(v?.url, v?.width, 0)),
    find(u.profile_pic_url_hd, null, 320),
    find(u.profile_pic_url, null, 150),
  );
}

/** Kept for callers that only want the address. */
export function bestAvatar(profile: unknown, info: unknown): string {
  return widestAvatar(avatarFromUser(info), avatarFromUser(profile))?.url ?? '';
}

function idOf(u: Record<string, unknown>): string {
  for (const value of [u.pk, u.id, u.pk_id]) {
    const text = typeof value === 'number' ? String(value) : value;
    if (typeof text === 'string' && /^\d{1,25}$/.test(text)) return text;
  }
  return '';
}

/*
 * Every account's best picture inside a payload Instagram sent the page (a
 * GraphQL answer or the JSON baked into the HTML). Bounded, so a huge payload
 * costs a fixed amount of work.
 */
export function harvestAvatars(payload: unknown, budget = 50_000): OwnedAvatar[] {
  const found = new Map<string, OwnedAvatar>();
  const stack: unknown[] = [payload];
  let seen = 0;
  while (stack.length > 0 && seen < budget) {
    const node = stack.pop();
    seen += 1;
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const item of node) if (item && typeof item === 'object') stack.push(item);
      continue;
    }
    const u = node as Record<string, unknown>;
    if (typeof u.username === 'string' && /^[A-Za-z0-9._]{1,30}$/.test(u.username)) {
      const best = avatarFromUser(u);
      if (best) {
        const username = u.username.toLowerCase();
        const had = found.get(username);
        const id = idOf(u) || had?.id || '';
        if (!had || best.width > had.width) found.set(username, { username, id, ...best });
        else if (!had.id && id) had.id = id;
      }
    }
    for (const value of Object.values(u)) if (value && typeof value === 'object') stack.push(value);
  }
  return [...found.values()];
}

export function avatarName(owner: string, at = Date.now()): string {
  const stamp = stampOf(at > 1e12 ? at : at * 1000);
  const who = safeName(owner, 'profile');
  return `IGFocus/${who}/${[stamp, 'profile'].filter(Boolean).join('_')}.jpg`;
}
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
export function assetsForPath(assets: MediaAsset[], pathname: string): MediaAsset[] {
  if (isStoryPath(pathname)) {
    const owner = ownerFromPath(pathname);
    const stories = assets.filter((asset) => asset.story);
    const mine = owner
      ? stories.filter((asset) => asset.owner.toLowerCase() === owner.toLowerCase())
      : stories;
    return byTime(mine.length > 0 ? mine : stories);
  }

  const code = codeFromHref(pathname);
  if (!code) return [];
  return assets.filter((asset) => asset.code === code);
}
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
