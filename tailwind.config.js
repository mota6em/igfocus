/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./entrypoints/**/*.{ts,tsx,html}', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: 'rgb(var(--igf-surface) / <alpha-value>)',
        raised: 'rgb(var(--igf-raised) / <alpha-value>)',
        line: 'rgb(var(--igf-line) / <alpha-value>)',
        track: 'rgb(var(--igf-track) / <alpha-value>)',
        'track-line': 'rgb(var(--igf-track-line) / <alpha-value>)',
        ink: 'rgb(var(--igf-ink) / <alpha-value>)',
        muted: 'rgb(var(--igf-muted) / <alpha-value>)',
        faint: 'rgb(var(--igf-faint) / <alpha-value>)',
        accent: 'rgb(var(--igf-accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--igf-accent-ink) / <alpha-value>)',
        warn: 'rgb(var(--igf-warn) / <alpha-value>)',
        hold: 'rgb(var(--igf-hold) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
