export const UNSEND_MASTER = 'antiUnsend';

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

function same(a: UnsendMessage, b: UnsendMessage): boolean {
  return a.text === b.text && a.outgoing === b.outgoing;
}

export function unsentBetween(
  previous: UnsendMessage[],
  current: UnsendMessage[],
): UnsendMessage[] {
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

  const matched = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < previous.length && j < current.length) {
    if (same(previous[i], current[j])) {
      matched.add(i);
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

  const first = Math.min(...matched);
  const last = Math.max(...matched);
  const gone: UnsendMessage[] = [];
  for (let index = first + 1; index < last; index += 1) {
    if (!matched.has(index)) gone.push(previous[index]);
  }
  return gone;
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
