export const VIDEO_CONTROLS = 'videoControls';

export const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;
export const SEEK_STEP = 5;
export const MIN_VIDEO = 160;

/** The speed after `rate` in the cycle; an unknown rate starts it over. */
export function nextSpeed(rate: number): number {
  const at = SPEEDS.findIndex((speed) => Math.abs(speed - rate) < 0.01);
  return SPEEDS[(at + 1) % SPEEDS.length];
}

export function previousSpeed(rate: number): number {
  const at = SPEEDS.findIndex((speed) => Math.abs(speed - rate) < 0.01);
  return SPEEDS[at <= 0 ? SPEEDS.length - 1 : at - 1];
}

export function isSpeed(rate: unknown): rate is number {
  return typeof rate === 'number' && SPEEDS.some((speed) => Math.abs(speed - rate) < 0.01);
}

export function speedLabel(rate: number): string {
  return `${Number(rate.toFixed(2))}×`;
}

/** 7 → "0:07", 3725 → "1:02:05"; a stream or an unloaded video reads "0:00". */
export function clock(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** The time a point on the bar stands for, `x` measured from the bar's start edge. */
export function timeAt(x: number, width: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0 || width <= 0) return 0;
  return Math.min(Math.max(x / width, 0), 1) * duration;
}

/** Stories keep Instagram's own tap-to-skip; the bar stays off them. */
export function wantsControls(path: string): boolean {
  return !/^\/stories\//.test(path);
}
