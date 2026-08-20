/**
 * Instagram's camera glyph with the lens swapped for an eye — the product
 * named in one look, on Instagram's own gradient. This is the single place
 * the gradient is spent; everything else in the popup gets its hierarchy from
 * type and spacing.
 */
export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label="IGFocus">
      <defs>
        <linearGradient id="igf-mark" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#FEDA75" />
          <stop offset="25%" stopColor="#FA7E1E" />
          <stop offset="50%" stopColor="#D62976" />
          <stop offset="75%" stopColor="#962FBF" />
          <stop offset="100%" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>

      <rect width="32" height="32" rx="9" fill="url(#igf-mark)" />

      <g fill="none" stroke="#fff" strokeLinejoin="round">
        <rect x="7" y="7" width="18" height="18" rx="5.5" strokeWidth="1.9" />
        <path d="M10.8 16a5.56 5.56 0 0 1 10.4 0 5.56 5.56 0 0 1-10.4 0Z" strokeWidth="1.7" />
      </g>
      <circle cx="16" cy="16" r="1.5" fill="#fff" />
      <circle cx="20.7" cy="11.3" r="1.1" fill="#fff" />
    </svg>
  );
}
