/**
 * One line icon per category, plus the UI glyphs. All 16px, single color,
 * 1.5 stroke — drawn inline so the popup ships no icon dependency.
 */
interface IconProps {
  className?: string;
}

function Svg({ children, className }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'h-4 w-4'}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const Icons = {
  compass: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M10.6 5.4 9.3 9.3 5.4 10.6 6.7 6.7z" />
    </Svg>
  ),
  circle: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="8" r="6.25" strokeDasharray="8.2 2.6" strokeDashoffset="1" />
      <circle cx="8" cy="8" r="2.6" />
    </Svg>
  ),
  message: (p: IconProps) => (
    <Svg {...p}>
      <path d="M13.75 7.6c0 2.9-2.57 5.25-5.75 5.25a6.6 6.6 0 0 1-1.8-.25l-3.45 1.15.95-2.85A5.05 5.05 0 0 1 2.25 7.6c0-2.9 2.57-5.25 5.75-5.25s5.75 2.35 5.75 5.25Z" />
    </Svg>
  ),
  heart: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 13.2S2.25 10 2.25 6.15A2.9 2.9 0 0 1 8 4.9a2.9 2.9 0 0 1 5.75 1.25C13.75 10 8 13.2 8 13.2Z" />
    </Svg>
  ),
  palette: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 13.75a5.75 5.75 0 1 1 5.75-5.75c0 1.24-1.01 1.75-2.25 1.75h-.9c-1.03 0-1.85.82-1.85 1.85 0 .34.1.63.25.9.16.29.15.65-.05.9-.2.25-.55.35-.95.35Z" />
      <circle cx="5.4" cy="7.2" r=".85" fill="currentColor" stroke="none" />
      <circle cx="8" cy="5.2" r=".85" fill="currentColor" stroke="none" />
      <circle cx="10.7" cy="6.9" r=".85" fill="currentColor" stroke="none" />
    </Svg>
  ),
  gauge: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.6 11.5a6 6 0 1 1 10.8 0" />
      <path d="M8 8.75 10.9 6" />
    </Svg>
  ),
  ghost: (p: IconProps) => (
    <Svg {...p}>
      <path d="M3.4 13.6V7a4.6 4.6 0 0 1 9.2 0v6.6l-1.5-1.2-1.6 1.2-1.5-1.2-1.5 1.2-1.6-1.2z" />
      <path d="M6.4 6.9h.01M9.6 6.9h.01" strokeWidth={1.8} />
    </Svg>
  ),
  search: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="7.2" cy="7.2" r="4.45" />
      <path d="m10.5 10.5 2.75 2.75" />
    </Svg>
  ),
  chevron: (p: IconProps) => (
    <Svg {...p}>
      <path d="m4.75 6.25 3.25 3.5 3.25-3.5" />
    </Svg>
  ),
  info: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.4v3.6" />
      <circle cx="8" cy="5.2" r=".75" fill="currentColor" stroke="none" />
    </Svg>
  ),
  power: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 2.5v5" />
      <path d="M11.6 4.6a5 5 0 1 1-7.2 0" />
    </Svg>
  ),
  sun: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="8" r="2.9" />
      <path d="M8 1.5v1.3M8 13.2v1.3M14.5 8h-1.3M2.8 8H1.5M12.6 3.4l-.9.9M4.3 11.7l-.9.9M12.6 12.6l-.9-.9M4.3 4.3l-.9-.9" />
    </Svg>
  ),
  moon: (p: IconProps) => (
    <Svg {...p}>
      <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.75 5.75 0 1 0 6.8 6.8Z" />
    </Svg>
  ),
  globe: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M1.9 8h12.2M8 1.75c1.6 1.7 2.5 3.9 2.5 6.25S9.6 12.55 8 14.25C6.4 12.55 5.5 10.35 5.5 8s.9-4.55 2.5-6.25Z" />
    </Svg>
  ),
  close: (p: IconProps) => (
    <Svg {...p}>
      <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
    </Svg>
  ),
  check: (p: IconProps) => (
    <Svg {...p}>
      <path d="m3.5 8.4 3 3 6-6.8" />
    </Svg>
  ),
  undo: (p: IconProps) => (
    <Svg {...p}>
      <path d="M3.25 5.5h4.2M3.25 5.5V2.9" />
      <path d="M3.9 10.4a4.9 4.9 0 1 0 .3-4.4" />
    </Svg>
  ),
} satisfies Record<string, (p: IconProps) => JSX.Element>;

export type IconName = keyof typeof Icons;

export function Icon({ name, className }: { name: string; className?: string }) {
  const Component = Icons[name as IconName] ?? Icons.circle;
  return <Component className={className} />;
}
