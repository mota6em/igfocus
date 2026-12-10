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
  mail: (p: IconProps) => (
    <Svg {...p}>
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="2" />
      <path d="m2.4 4.6 5.6 4 5.6-4" />
    </Svg>
  ),
  spark: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 1.6l1.5 3.9L13.4 7 9.5 8.5 8 12.4 6.5 8.5 2.6 7l3.9-1.5z" />
      <path d="M12.6 11.4l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" />
    </Svg>
  ),
  timer: (p: IconProps) => (
    <Svg {...p}>
      <circle cx="8" cy="9" r="5.75" />
      <path d="M8 6.25V9l2 1.25" />
      <path d="M6.25 1.75h3.5" />
    </Svg>
  ),
  flame: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 1.5s3.75 3 3.75 6.25a3.75 3.75 0 0 1-7.5 0C4.25 6.5 5 5.5 5.75 5c0 1.25.75 2 1.5 2 .5 0 .75-.5.75-1.25 0-1.5 0-3 0-4.25Z" />
    </Svg>
  ),
  wrench: (p: IconProps) => (
    <Svg {...p}>
      <path d="M10.1 1.9a3.6 3.6 0 0 0-4 5.2l-4.2 4.2a1.5 1.5 0 0 0 2.1 2.1l4.2-4.2a3.6 3.6 0 0 0 4.7-4.5l-2 2-1.9-.5-.5-1.9z" />
    </Svg>
  ),
  rewind: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.2 6.4h3.4M2.2 6.4V3" />
      <path d="M2.9 9.4a5.4 5.4 0 1 0 1-4.4" />
      <path d="M8 5.6V8l1.9 1.2" />
    </Svg>
  ),
  book: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.8 3.4A1.2 1.2 0 0 1 4 2.2h3.1A1.9 1.9 0 0 1 8 3.9v9.3a1.6 1.6 0 0 0-1.4-.9H2.8z" />
      <path d="M13.2 3.4A1.2 1.2 0 0 0 12 2.2H8.9A1.9 1.9 0 0 0 8 3.9v9.3a1.6 1.6 0 0 1 1.4-.9h3.8z" />
    </Svg>
  ),
  save: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 2.2v7.6M5.1 7l2.9 2.9L10.9 7" />
      <path d="M2.6 11.2v1.4a1.2 1.2 0 0 0 1.2 1.2h8.4a1.2 1.2 0 0 0 1.2-1.2v-1.4" />
    </Svg>
  ),
  trash: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.6 4.2h10.8M6.2 4.2V2.8h3.6v1.4M3.9 4.2l.6 8.2a1 1 0 0 0 1 .9h5a1 1 0 0 0 1-.9l.6-8.2" />
    </Svg>
  ),
  copy: (p: IconProps) => (
    <Svg {...p}>
      <rect x="5.6" y="5.6" width="7.8" height="7.8" rx="1.6" />
      <path d="M10.4 3.4a1.6 1.6 0 0 0-1.6-1.6H4.2a1.6 1.6 0 0 0-1.6 1.6v4.6a1.6 1.6 0 0 0 1.6 1.6" />
    </Svg>
  ),
  plus: (p: IconProps) => (
    <Svg {...p}>
      <path d="M8 3.2v9.6M3.2 8h9.6" />
    </Svg>
  ),
  eyeOff: (p: IconProps) => (
    <Svg {...p}>
      <path d="M1.9 8c1.35-2.55 3.5-3.9 6.1-3.9 1 0 1.9.2 2.7.55M14.1 8c-1.35 2.55-3.5 3.9-6.1 3.9-1 0-1.9-.2-2.7-.55" />
      <path d="M6.3 9.7A2.4 2.4 0 0 1 9.7 6.3" />
      <path d="M2.5 2.5l11 11" />
    </Svg>
  ),
  pause: (p: IconProps) => (
    <Svg {...p}>
      <path d="M5.75 3.5v9M10.25 3.5v9" />
    </Svg>
  ),
  play: (p: IconProps) => (
    <Svg {...p}>
      <path d="M5 3.4v9.2L12.2 8 5 3.4Z" />
    </Svg>
  ),
  crown: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.4 12.1h11.2M2.4 12.1 1.5 4.6l3.4 2.5L8 2.6l3.1 4.5 3.4-2.5-.9 7.5" />
    </Svg>
  ),
  paypal: (p: IconProps) => (
    <Svg {...p}>
      <path d="M4.4 13.4 6 2.6h3.7a2.6 2.6 0 0 1 0 5.2H6.4" />
      <path d="M7.2 13.4 7.9 9h2.4" />
    </Svg>
  ),
  revolut: (p: IconProps) => (
    <Svg {...p}>
      <path d="M4.6 13.4V2.6h3.6a3 3 0 0 1 0 6H4.6" />
      <path d="m8.1 8.6 3.3 4.8" />
    </Svg>
  ),
  kofi: (p: IconProps) => (
    <Svg {...p}>
      <path d="M2.6 6.1h8.2v3.5a3 3 0 0 1-3 3H5.6a3 3 0 0 1-3-3z" />
      <path d="M10.8 7.1h1.3a1.8 1.8 0 0 1 0 3.6h-1.3" />
      <path d="M5.2 3.9c0-.8.9-.8.9-1.6M7.6 3.9c0-.8.9-.8.9-1.6" />
    </Svg>
  ),
} satisfies Record<string, (p: IconProps) => JSX.Element>;

export type IconName = keyof typeof Icons;

export function Icon({ name, className }: { name: string; className?: string }) {
  const Component = Icons[name as IconName] ?? Icons.circle;
  return <Component className={className} />;
}
