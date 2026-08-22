export const UNSEND_MASTER = 'antiUnsend';

export const UNSEND_AVAILABLE = false;

export const UNSEND_LOG_LIMIT = 300;
export const UNSEND_TEXT_LIMIT = 600;
export const UNSEND_TITLE_LIMIT = 60;
export const UNSEND_REPEAT_WINDOW = 60_000;

export interface UnsendRecord {
  id: string;
  thread: string;
  title: string;
  author: string;
  text: string;
  outgoing: boolean;
  seenAt: number;
  unsentAt: number;
}

export interface UnsendMessage {
  text: string;
  author: string;
  outgoing: boolean;
  at: number;
}

export const UNSEND_GHOST_LIMIT = 60;
export const UNSEND_GHOST_THREADS = 8;

export interface UnsendAnchor {
  text: string;
  outgoing: boolean;
  rank: number;
}

export interface UnsendGone extends UnsendMessage {
  after: UnsendAnchor | null;
  before: UnsendAnchor | null;
}

export interface UnsendGhost {
  id: string;
  text: string;
  author: string;
  outgoing: boolean;
  at: number;
  after: UnsendAnchor | null;
  before: UnsendAnchor | null;
}

export interface UnsendPlacement {
  ghost: UnsendGhost;
  index: number;
  side: 'after' | 'before';
}

function same(a: UnsendMessage, b: UnsendMessage): boolean {
  return a.text === b.text && a.outgoing === b.outgoing;
}

function keyOf(message: { text: string; outgoing: boolean }): string {
  return `${message.outgoing ? '>' : '<'}${message.text}`;
}

function rankOf(messages: UnsendMessage[], index: number): number {
  const key = keyOf(messages[index]);
  let rank = 0;
  for (let i = 0; i < index; i += 1) if (keyOf(messages[i]) === key) rank += 1;
  return rank;
}

function anchorAt(messages: UnsendMessage[], index: number): UnsendAnchor {
  return {
    text: messages[index].text,
    outgoing: messages[index].outgoing,
    rank: rankOf(messages, index),
  };
}

export function findAnchor(sequence: UnsendMessage[], anchor: UnsendAnchor | null): number {
  if (!anchor) return -1;
  const key = keyOf(anchor);
  let rank = 0;
  let last = -1;
  for (let i = 0; i < sequence.length; i += 1) {
    if (keyOf(sequence[i]) !== key) continue;
    if (rank === anchor.rank) return i;
    rank += 1;
    last = i;
  }
  return last;
}

export function unsentBetween(
  previous: UnsendMessage[],
  current: UnsendMessage[],
): UnsendGone[] {
  if (previous.length === 0 || current.length === 0) return [];

  const table: number[][] = Array.from({ length: previous.length + 1 }, () =>
    new Array<number>(current.length + 1).fill(0),
  );
  for (let i = previous.length - 1; i >= 0; i -= 1) {
    for (let j = current.length - 1; j >= 0; j -= 1) {
      table[i][j] = same(previous[i], current[j])
        ? table[i + 1][j + 1] + 1
        : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const matched = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < previous.length && j < current.length) {
    if (same(previous[i], current[j])) {
      matched.set(i, j);
      current[j].at = previous[i].at;
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  if (matched.size < 2) return [];

  const kept = [...matched.keys()];
  const first = kept[0];
  const last = kept[kept.length - 1];
  const gone: UnsendGone[] = [];
  for (let index = first + 1; index < last; index += 1) {
    if (matched.has(index)) continue;
    let above = index - 1;
    while (above > first && !matched.has(above)) above -= 1;
    let below = index + 1;
    while (below < last && !matched.has(below)) below += 1;
    gone.push({
      ...previous[index],
      after: matched.has(above) ? anchorAt(current, matched.get(above)!) : null,
      before: matched.has(below) ? anchorAt(current, matched.get(below)!) : null,
    });
  }
  return gone;
}

export function addGhosts(existing: UnsendGhost[], gone: UnsendGone[]): UnsendGhost[] {
  const out = [...existing];
  for (const message of gone) {
    const duplicate = out.some(
      (ghost) =>
        ghost.text === message.text &&
        ghost.outgoing === message.outgoing &&
        keyOf(ghost.after ?? { text: '', outgoing: false }) ===
          keyOf(message.after ?? { text: '', outgoing: false }),
    );
    if (duplicate) continue;
    out.push({
      id: logId(),
      text: message.text,
      author: message.author,
      outgoing: message.outgoing,
      at: message.at,
      after: message.after,
      before: message.before,
    });
  }
  return out.slice(-UNSEND_GHOST_LIMIT);
}

export function placeGhosts(
  ghosts: UnsendGhost[],
  sequence: UnsendMessage[],
): UnsendPlacement[] {
  if (sequence.length === 0) return [];
  const placements: UnsendPlacement[] = [];
  for (const ghost of ghosts) {
    const after = findAnchor(sequence, ghost.after);
    if (after >= 0) {
      placements.push({ ghost, index: after, side: 'after' });
      continue;
    }
    const before = findAnchor(sequence, ghost.before);
    if (before >= 0) placements.push({ ghost, index: before, side: 'before' });
  }
  return placements;
}

export function logId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function trimLog(records: UnsendRecord[]): UnsendRecord[] {
  return [...records].sort((a, b) => b.unsentAt - a.unsentAt).slice(0, UNSEND_LOG_LIMIT);
}

export function isDuplicate(
  records: UnsendRecord[],
  thread: string,
  text: string,
  outgoing: boolean,
  now: number,
): boolean {
  return records.some(
    (record) =>
      record.thread === thread &&
      record.text === text &&
      record.outgoing === outgoing &&
      now - record.unsentAt < UNSEND_REPEAT_WINDOW,
  );
}

export function threadsOf(records: UnsendRecord[]): string[] {
  const seen: string[] = [];
  for (const record of records) {
    const name = record.title || record.thread;
    if (name && !seen.includes(name)) seen.push(name);
  }
  return seen;
}

export function asPlainText(records: UnsendRecord[]): string {
  return records
    .map((record) => {
      const when = new Date(record.unsentAt).toISOString();
      const who = record.outgoing ? 'you' : record.author || 'them';
      return `[${when}] ${record.title || record.thread} — ${who}: ${record.text}`;
    })
    .join('\n');
}
