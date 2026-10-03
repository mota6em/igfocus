import { DEFAULT_SETTINGS, type Settings } from './features';
import { GHOST_MASTER } from './ghost';
import { FOCUS_COUNTER, FOCUS_LIMIT, FOCUS_MASTER } from './focus';
import { MEDIA_BATCH, MEDIA_DOWNLOAD } from './media';

/*
 * The four starting points.
 *
 * A mode is a bundle of switches with a name a person would use, and unlike a
 * preset it is a layer rather than a snapshot: Quiet, Ghost, Time and Save can
 * all be on at once, and switching one off puts only its own keys back. That is
 * the difference between "pick one of four whole configurations" and "say
 * what you want, in up to three words".
 */

export type ModeId = 'quiet' | 'ghost' | 'time' | 'save';

export interface Mode {
  id: ModeId;
  icon: string;
  label: string;
  hint: string;
  /** What switching the mode on sets. Switching it off returns every key here to its default. */
  values: Settings;
  /**
   * The keys that decide whether the mode reads as on. Defaults to every key
   * in `values`; Time names only its master switch, because a limit changed
   * from 30 to 60 minutes is still Time.
   */
  core?: string[];
}

export const MODES: Mode[] = [
  {
    id: 'quiet',
    icon: 'eyeOff',
    label: 'Quiet',
    hint: 'Hide suggestions, Reels, Explore and the Stories tray. Your DMs and search stay.',
    values: {
      disableRecommendations: true,
      hideSuggestedRail: true,
      disableReels: true,
      disableExplore: true,
      hideStoriesHome: true,
    },
  },
  {
    id: 'ghost',
    icon: 'ghost',
    label: 'Ghost',
    hint: 'Read DMs and watch stories without sending “Seen”.',
    values: { [GHOST_MASTER]: true },
  },
  {
    id: 'time',
    icon: 'timer',
    label: 'Time',
    hint: 'Count your minutes here and draw a line at 30 a day.',
    values: {
      [FOCUS_MASTER]: true,
      [FOCUS_LIMIT]: '30',
      [FOCUS_COUNTER]: true,
    },
    core: [FOCUS_MASTER],
  },
  {
    id: 'save',
    icon: 'save',
    label: 'Save',
    hint: 'A save button on photos, videos and Reels, and a whole story in one click.',
    // Not the MP3 extractor: its media-host prompt reads as more than a save button.
    values: { [MEDIA_DOWNLOAD]: true, [MEDIA_BATCH]: true },
  },
];

export const MODE_BY_ID: Record<string, Mode> = Object.fromEntries(
  MODES.map((mode) => [mode.id, mode]),
);

export type ModeState = 'on' | 'off' | 'partial';

function coreKeys(mode: Mode): string[] {
  return mode.core ?? Object.keys(mode.values);
}

/** Whether every switch the mode is made of is thrown, none of them, or some. */
export function modeState(settings: Settings, mode: Mode): ModeState {
  const keys = coreKeys(mode);
  const on = keys.filter((key) => settings[key] === mode.values[key]).length;
  if (on === keys.length) return 'on';
  if (on === 0) return 'off';
  return 'partial';
}

/**
 * The settings with one mode switched on or off.
 *
 * On sets the core keys outright and the rest only where they still sit at
 * their default — a limit somebody already moved to an hour is a decision,
 * not a blank. Off returns every key the mode owns to its default and touches
 * nothing else, so Ghost going off never reaches into Quiet.
 */
export function setMode(settings: Settings, mode: Mode, on: boolean): Settings {
  const next = { ...settings };
  const core = new Set(coreKeys(mode));
  for (const key of Object.keys(mode.values)) {
    if (!on) {
      next[key] = DEFAULT_SETTINGS[key];
    } else if (core.has(key) || settings[key] === DEFAULT_SETTINGS[key]) {
      next[key] = mode.values[key];
    }
  }
  return next;
}

/** The modes currently on, in the order they are shown. */
export function activeModes(settings: Settings): Mode[] {
  return MODES.filter((mode) => modeState(settings, mode) === 'on');
}
