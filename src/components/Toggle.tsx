interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Id of the element naming this control — required, not optional. */
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, labelledBy, describedBy, disabled }: ToggleProps) {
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
        'relative h-[22px] w-[38px] shrink-0 rounded-full border transition-colors duration-200 ease-out',
        'disabled:cursor-not-allowed disabled:opacity-40',
        checked
          ? 'border-accent bg-accent shadow-[0_0_0_3px_rgb(var(--igf-accent)/0.14)]'
          : 'border-track-line bg-track hover:bg-track-line',
      ].join(' ')}
    >
      <span
        className={[
          'absolute top-1/2 block h-[16px] w-[16px] -translate-y-1/2 rounded-full bg-white shadow-sm',
          'transition-[inset-inline-start] duration-200 ease-out',
          checked ? 'start-[19px]' : 'start-[2px]',
        ].join(' ')}
      />
    </button>
  );
}
