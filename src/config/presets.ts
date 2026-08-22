import { DEFAULT_SETTINGS, FEATURES, type Settings } from './features';
import { AUTOLIKE_MASTER } from './autolike';

export interface Preset {
  id: string;
  label: string;
  description: string;
  values: Settings;
}
const everythingOn: Settings = Object.fromEntries(
  FEATURES.filter((f) => f.type === 'toggle' && f.id !== AUTOLIKE_MASTER).map((f) => [f.id, true]),
);

export const PRESETS: Preset[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Every feature on. Instagram stripped to its bones.',
    values: everythingOn,
  },
  {
    id: 'lightFocus',
    label: 'Light Focus',
    description: 'Feed recommendations and Stories out of the way. Everything else stays.',
    values: {
      disableRecommendations: true,
      hideSuggestedRail: true,
      hideStoriesHome: true,
      disableReels: true,
    },
  },
  {
    id: 'ghost',
    label: 'Ghost',
    description: 'Read and watch without reporting any of it back. Nothing else changes.',
    values: { ghostMode: true },
  },
  {
    id: 'performance',
    label: 'Performance Saver',
    description: 'Blocks video and images for the lightest possible page.',
    values: {
      blockVideos: true,
      blockImages: true,
      disableReels: true,
      grayscale: true,
    },
  },
];
export function matchesPreset(settings: Settings, preset: Preset): boolean {
  return Object.keys(DEFAULT_SETTINGS).every((key) => {
    const expected = preset.values[key] ?? DEFAULT_SETTINGS[key];
    return settings[key] === expected;
  });
}

export function applyPreset(preset: Preset): Settings {
  return { ...DEFAULT_SETTINGS, ...preset.values };
}
