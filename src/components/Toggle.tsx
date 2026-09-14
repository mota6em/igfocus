interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
  /** The master switch in the header is one step larger than the rows. */
  size?: 'md' | 'lg';
}

const SIZES = {
  md: { track: 'h-[22px] w-[38px]', knob: 'h-[16px] w-[16px]', on: 'start-[19px]', off: 'start-[2px]' },
  lg: { track: 'h-[26px] w-[46px]', knob: 'h-[20px] w-[20px]', on: 'start-[23px]', off: 'start-[2px]' },
} as const;

export function Toggle({
  checked,
  onChange,
  labelledBy,
  describedBy,
  disabled,
  size = 'md',
}: ToggleProps) {
  const dims = SIZES[size];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        'relative shrink-0 rounded-full border transition-colors duration-200 ease-out',
        dims.track,
        'disabled:cursor-not-allowed disabled:opacity-40',
        checked
          ? 'border-accent bg-accent shadow-[0_0_0_3px_rgb(var(--igf-accent)/0.14)]'
          : 'border-track-line bg-track hover:bg-track-line',
      ].join(' ')}
    >
      <span
        className={[
          'absolute top-1/2 block -translate-y-1/2 rounded-full bg-white shadow-sm',
          dims.knob,
          'transition-[inset-inline-start] duration-200 ease-out',
          checked ? dims.on : dims.off,
        ].join(' ')}
      />
    </button>
  );
}
