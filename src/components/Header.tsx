import type { ThemeName } from '@/src/lib/storage';
import { t, type LangCode } from '@/src/lib/i18n';
import { Icons } from './Icons';
import { Logo } from './Logo';
import { LanguageMenu } from './LanguageMenu';

interface HeaderProps {
  enabled: boolean;
  onToggleEnabled: () => void;
  theme: ThemeName;
  onToggleTheme: () => void;
  lang: LangCode;
  onSelectLang: (next: LangCode) => void;
}

function IconButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={[
        'grid h-7 w-7 place-items-center rounded-lg border transition-colors duration-150 ease-out',
        active
          ? 'border-accent/40 bg-accent/10 text-accent'
          : 'border-transparent text-muted hover:border-line hover:bg-raised hover:text-ink',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

export function Header({
  enabled,
  onToggleEnabled,
  theme,
  onToggleTheme,
  lang,
  onSelectLang,
}: HeaderProps) {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-line px-3 py-3">
      <Logo className="h-[30px] w-[30px] shrink-0" />
      <div className="min-w-0 flex-1">
        <h1 className="t-title text-ink">IGFocus</h1>
        <p className="t-help truncate">{t(lang, 'tagline')}</p>
      </div>
      <div className="flex items-center gap-0.5">
        <IconButton
          label={enabled ? t(lang, 'turnOff') : t(lang, 'turnOn')}
          active={enabled}
          onClick={onToggleEnabled}
        >
          <Icons.power className="h-[15px] w-[15px]" />
        </IconButton>
        <IconButton label={t(lang, 'theme')} onClick={onToggleTheme}>
          {theme === 'dark' ? (
            <Icons.sun className="h-[15px] w-[15px]" />
          ) : (
            <Icons.moon className="h-[15px] w-[15px]" />
          )}
        </IconButton>
        <LanguageMenu lang={lang} onSelect={onSelectLang} />
      </div>
    </header>
  );
}
