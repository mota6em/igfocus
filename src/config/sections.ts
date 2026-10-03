import { CATEGORIES, FEATURES, type Category, type CategoryId, type Feature } from './features';

/*
 * How the popup groups the twelve categories into the six headings a person
 * scans: what to hide, what to stop reporting, the timer, what to keep, how
 * it looks, and what is not ready yet.
 *
 * The categories themselves are untouched — the content script keys its
 * classes and its Ghost Mode exception on them — so this is presentation only.
 * A category whose every switch is locked behind "coming soon" is moved to the
 * last heading by rule rather than by hand, and moves itself back the release
 * its feature returns.
 */

export type SectionId = 'hide' | 'privacy' | 'focus' | 'save' | 'look' | 'soon';

export interface Section {
  id: SectionId;
  icon: string;
  label: string;
  /** What the heading says the switches under it are for. */
  hint: string;
  categories: CategoryId[];
}

export const SECTIONS: Section[] = [
  {
    id: 'hide',
    icon: 'eyeOff',
    label: 'Hide',
    hint: 'What Instagram shows you.',
    categories: ['feed', 'stories', 'messages', 'social'],
  },
  {
    id: 'privacy',
    icon: 'ghost',
    label: 'Ghost Mode',
    hint: 'What Instagram is told about you.',
    categories: ['privacy'],
  },
  {
    id: 'focus',
    icon: 'timer',
    label: 'Screen time',
    hint: 'What it costs you.',
    categories: ['focus'],
  },
  {
    id: 'save',
    icon: 'save',
    label: 'Save',
    hint: 'What you keep.',
    categories: ['media', 'archive', 'unsend'],
  },
  {
    id: 'look',
    icon: 'palette',
    label: 'Look & feel',
    hint: 'How the page is drawn.',
    categories: ['appearance', 'data', 'feedback'],
  },
  {
    id: 'soon',
    icon: 'wrench',
    label: 'Coming soon',
    hint: 'Being rebuilt. Locked until they are safe.',
    categories: ['autolike'],
  },
];

const CATEGORY_BY_ID: Record<string, Category> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
);

export function featuresOf(category: CategoryId): Feature[] {
  return FEATURES.filter((feature) => feature.category === category);
}

/** A category is locked when nothing in it can be switched on. */
export function categoryLocked(category: CategoryId): boolean {
  const features = featuresOf(category);
  return features.length > 0 && features.every((feature) => feature.comingSoon === true);
}

/**
 * The categories shown under a section, in the order they are listed: its own
 * minus any that are locked, plus — for the last section — every locked
 * category from anywhere else.
 */
export function sectionCategories(section: Section): Category[] {
  const ids =
    section.id === 'soon'
      ? [
          ...section.categories,
          ...CATEGORIES.map((category) => category.id).filter(
            (id) => !section.categories.includes(id) && categoryLocked(id),
          ),
        ]
      : section.categories.filter((id) => !categoryLocked(id));
  return ids.map((id) => CATEGORY_BY_ID[id]).filter(Boolean);
}

export function sectionFeatures(section: Section): Feature[] {
  return sectionCategories(section).flatMap((category) => featuresOf(category.id));
}

/** The section a feature is shown under. */
export function sectionOf(feature: Feature): Section {
  const home = SECTIONS.find((section) =>
    sectionCategories(section).some((category) => category.id === feature.category),
  );
  return home ?? SECTIONS[0];
}
