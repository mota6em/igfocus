import { safeName } from './media';

export const EXPORT_MASTER = 'chatExport';

export const CHAT_CHANNEL = 'igfocus:chat:threads';
export const CHAT_READY = 'igfocus:chat:ready';

export const MAX_CHAT_DEPTH = 24;
export const MAX_MESSAGES = 20_000;

export type MessageKind =
  | 'text'
  | 'photo'
  | 'video'
  | 'audio'
  | 'gif'
  | 'share'
  | 'link'
  | 'like'
  | 'event'
  | 'unsupported';

export interface ChatUser {
  id: string;
  handle: string;
  name: string;
}

export interface ChatReply {
  author: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  kind: MessageKind;
  text: string;
  at: number;
  reactions: string[];
  reply?: ChatReply;
}

export interface ChatThread {
  id: string;
  title: string;
  viewerId: string;
  users: ChatUser[];
  messages: ChatMessage[];
}

export interface ChatStats {
  messages: number;
  days: number;
  first: number;
  last: number;
  perAuthor: { id: string; name: string; count: number }[];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function list(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.map(record).filter((entry): entry is Record<string, unknown> => entry !== null);
}

/** Direct's timestamps are microseconds; everything else here is milliseconds. */
export function normalizeTime(value: unknown): number {
  const raw = typeof value === 'string' ? Number(value) : value;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  if (raw > 1e15) return Math.round(raw / 1000);
  if (raw > 1e12) return Math.round(raw);
  if (raw > 1e9) return Math.round(raw * 1000);
  return 0;
}

export function usersFrom(value: unknown): ChatUser[] {
  const out: ChatUser[] = [];
  for (const entry of list(value)) {
    const id = text(entry.pk) || text(entry.id) || text(entry.pk_id) || text(entry.user_id);
    if (!id) continue;
    const handle = text(entry.username);
    out.push({ id, handle, name: text(entry.full_name) || handle || id });
  }
  return out;
}

function reactionsFrom(value: unknown): string[] {
  const holder = record(value);
  if (!holder) return [];
  const out: string[] = [];
  for (const like of list(holder.likes)) {
    void like;
    out.push('❤️');
  }
  for (const emoji of list(holder.emojis)) {
    const glyph = text(emoji.emoji);
    if (glyph) out.push(glyph);
  }
  return out;
}

function mediaKind(value: unknown): MessageKind {
  const media = record(value);
  if (!media) return 'photo';
  if (Array.isArray(media.video_versions) && media.video_versions.length > 0) return 'video';
  return media.media_type === 2 ? 'video' : 'photo';
}

function shareText(item: Record<string, unknown>, key: string): string {
  const share = record(item[key]);
  if (!share) return '';
  const caption = record(record(share.media)?.caption);
  return text(share.text) || text(caption?.text);
}

export function messageFrom(item: Record<string, unknown>): ChatMessage | null {
  const type = text(item.item_type);
  const at = normalizeTime(item.timestamp);
  const authorId = text(item.user_id) || text(item.sender_id);
  let kind: MessageKind = 'unsupported';
  let body = '';

  switch (type) {
    case 'text':
      kind = 'text';
      body = text(item.text);
      break;
    case 'like':
      kind = 'like';
      body = text(item.like) || '❤️';
      break;
    case 'media':
    case 'raven_media':
      kind = mediaKind(
        record(item.media) ??
          record(record(item.visual_media)?.media) ??
          record(item.visual_media),
      );
      body = text(record(record(item.media)?.caption)?.text);
      break;
    case 'animated_media':
      kind = 'gif';
      break;
    case 'voice_media':
      kind = 'audio';
      break;
    case 'link':
      kind = 'link';
      body = text(record(item.link)?.text);
      break;
    case 'media_share':
    case 'clip':
    case 'reel_share':
    case 'story_share':
    case 'felix_share':
      kind = 'share';
      body =
        shareText(item, type) ||
        shareText(item, 'media_share') ||
        text(record(record(item.media_share)?.caption)?.text);
      break;
    case 'action_log':
      kind = 'event';
      body = text(record(item.action_log)?.description);
      break;
    case 'placeholder':
      kind = 'unsupported';
      body = text(record(item.placeholder)?.message);
      break;
    default:
      if (text(item.text)) {
        kind = 'text';
        body = text(item.text);
      }
      break;
  }

  if (at === 0 && !body && kind === 'unsupported') return null;

  const replied = record(item.replied_to_message);
  const reply: ChatReply | undefined = replied
    ? { author: text(replied.user_id), text: text(replied.text) }
    : undefined;

  const id =
    text(item.item_id) ||
    text(item.client_context) ||
    `${at}-${authorId}-${body.slice(0, 24)}`;

  return { id, authorId, kind, text: body, at, reactions: reactionsFrom(item.reactions), reply };
}

interface Context {
  viewerId: string;
  users: ChatUser[];
}

function threadFrom(node: Record<string, unknown>, context: Context): ChatThread | null {
  const id = text(node.thread_id) || text(node.thread_v2_id) || text(node.id);
  if (!id) return null;
  const items = list(node.items);
  if (items.length === 0) return null;

  const users = usersFrom(node.users);
  const messages: ChatMessage[] = [];
  for (const item of items) {
    const message = messageFrom(item);
    if (message) messages.push(message);
  }
  if (messages.length === 0) return null;

  const viewerId = text(node.viewer_id) || context.viewerId;
  const known = users.length > 0 ? users : context.users;
  return {
    id,
    title: text(node.thread_title),
    viewerId,
    users: known,
    messages: messages.sort((a, b) => a.at - b.at),
  };
}

export function harvestThreads(payload: unknown): ChatThread[] {
  const found: ChatThread[] = [];
  walk(payload, { viewerId: '', users: [] }, found, new WeakSet(), 0);
  return found;
}

function walk(
  node: unknown,
  context: Context,
  found: ChatThread[],
  seen: WeakSet<object>,
  depth: number,
) {
  if (depth > MAX_CHAT_DEPTH || found.length > 64) return;
  const current = record(node);
  if (!current) return;
  if (seen.has(current)) return;
  seen.add(current);

  if (Array.isArray(node)) {
    for (const child of node) walk(child, context, found, seen, depth + 1);
    return;
  }

  const viewerId =
    text(current.viewer_id) || text(record(current.viewer)?.pk) || context.viewerId;
  const users = usersFrom(current.users);
  const next: Context = { viewerId, users: users.length > 0 ? users : context.users };

  const thread = threadFrom(current, next);
  if (thread) found.push(thread);

  for (const value of Object.values(current)) {
    if (value === null || typeof value !== 'object') continue;
    walk(value, next, found, seen, depth + 1);
  }
}

/**
 * Threads arrive one page at a time as you scroll, so the copy held in the tab
 * is the union of every page seen — deduped by message id, oldest first.
 */
export function mergeThreads(catalog: Map<string, ChatThread>, incoming: ChatThread[]): void {
  for (const thread of incoming) {
    const existing = catalog.get(thread.id);
    if (!existing) {
      catalog.set(thread.id, {
        ...thread,
        messages: dedupe([...thread.messages]).slice(-MAX_MESSAGES),
      });
      continue;
    }

    existing.title = thread.title || existing.title;
    existing.viewerId = existing.viewerId || thread.viewerId;
    if (thread.users.length > existing.users.length) existing.users = thread.users;
    existing.messages = dedupe([...existing.messages, ...thread.messages]).slice(-MAX_MESSAGES);
  }
}

function dedupe(messages: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of messages) {
    const existing = byId.get(message.id);
    // A later copy carries reactions the first one was sent without.
    if (!existing || message.reactions.length > existing.reactions.length) {
      byId.set(message.id, message);
    }
  }
  return [...byId.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

export function nameOf(thread: ChatThread, id: string): string {
  const user = thread.users.find((entry) => entry.id === id);
  if (user) return user.name || user.handle || id;
  if (id && id === thread.viewerId) return 'You';
  return id ? 'Unknown' : 'System';
}

export function titleOf(thread: ChatThread): string {
  if (thread.title) return thread.title;
  const others = thread.users.filter((user) => user.id !== thread.viewerId);
  if (others.length > 0) return others.map((user) => user.name || user.handle).join(', ');
  return 'Instagram chat';
}

export function dayKey(at: number): string {
  if (at <= 0) return 'unknown';
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function threadStats(thread: ChatThread): ChatStats {
  const times = thread.messages.map((message) => message.at).filter((at) => at > 0);
  const days = new Set(thread.messages.map((message) => dayKey(message.at)));
  days.delete('unknown');

  const counts = new Map<string, number>();
  for (const message of thread.messages) {
    counts.set(message.authorId, (counts.get(message.authorId) ?? 0) + 1);
  }

  return {
    messages: thread.messages.length,
    days: days.size,
    first: times.length > 0 ? Math.min(...times) : 0,
    last: times.length > 0 ? Math.max(...times) : 0,
    perAuthor: [...counts.entries()]
      .map(([id, count]) => ({ id, name: nameOf(thread, id), count }))
      .sort((a, b) => b.count - a.count),
  };
}

export function archiveName(thread: ChatThread, now = Date.now()): string {
  const stamp = dayKey(now);
  return `IGFocus-chat-${safeName(titleOf(thread), 'instagram')}-${stamp}.html`;
}
