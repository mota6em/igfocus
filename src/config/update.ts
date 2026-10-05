// Opens motasem.dev/igfocus/new-update once per new major.minor release.

export const UPDATE_PAGE = 'https://motasem.dev/igfocus/new-update';
export const BYE_PAGE = 'https://motasem.dev/igfocus/bye';

const langOf = (lang: string) => (/^[a-z]{2}$/.test(lang) ? lang : 'en');

/** "1.5.2" → [1, 5]; anything else → null. */
function release(version: string | undefined): [number, number] | null {
  const match = /^(\d+)\.(\d+)/.exec(version ?? '');
  return match ? [Number(match[1]), Number(match[2])] : null;
}

/** Whether `current` is a newer major.minor than `previous`. */
export function isNewRelease(previous: string | undefined, current: string): boolean {
  const before = release(previous);
  const now = release(current);
  if (!before || !now) return false;
  return now[0] > before[0] || (now[0] === before[0] && now[1] > before[1]);
}

/** The page to open after an update, or null. */
export function updatePage({
  previous,
  current,
  announced,
  lang,
  development,
}: {
  previous: string | undefined;
  current: string;
  announced: string;
  lang: string;
  development: boolean;
}): string | null {
  if (development) return null;
  if (!isNewRelease(previous, current)) return null;
  const now = release(current)!;
  if (release(announced)?.join('.') === now.join('.')) return null;
  const params = new URLSearchParams({ lang: langOf(lang), v: current });
  return `${UPDATE_PAGE}?${params.toString()}`;
}

/** The page Chrome opens when IGFocus is removed; empty (none) for an unpacked copy. */
export function byePage(lang: string, version: string, development: boolean): string {
  if (development) return '';
  return `${BYE_PAGE}?${new URLSearchParams({ lang: langOf(lang), v: version }).toString()}`;
}
