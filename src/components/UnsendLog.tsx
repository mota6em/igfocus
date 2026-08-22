import { useState } from 'react';
import { asPlainText, type UnsendRecord } from '@/src/config/unsend';
import { t } from '@/src/lib/i18n';
import type { LangCode } from '@/src/lib/storage';
import { Icons } from './Icons';

export function UnsendSummary({
  records,
  armed,
  lang,
  onOpen,
}: {
  records: UnsendRecord[];
  armed: boolean;
  lang: LangCode;
  onOpen: () => void;
}) {
  return (
    <div className="mt-1 rounded-lg border border-line bg-surface px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="t-label text-ink">
          {records.length > 0 ? t(lang, 'unsendSaved', { n: records.length }) : t(lang, 'unsendNone')}
        </span>
        <button
          type="button"
          onClick={onOpen}
          disabled={records.length === 0}
          className="t-label rounded-lg border border-line px-2 py-1 text-ink transition-colors duration-150 ease-out hover:border-accent/50 disabled:cursor-not-allowed disabled:text-faint disabled:hover:border-line"
        >
          {t(lang, 'unsendOpen')}
        </button>
      </div>
      <p className="t-help mt-1.5">{armed ? t(lang, 'unsendWatching') : t(lang, 'unsendOff')}</p>
    </div>
  );
}

export function UnsendLog({
  records,
  lang,
  onClear,
  onClose,
}: {
  records: UnsendRecord[];
  lang: LangCode;
  onClear: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  function copyAll() {
    void navigator.clipboard.writeText(asPlainText(records)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-surface">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
        <span className="text-accent">
          <Icons.rewind className="h-[17px] w-[17px]" />
        </span>
        <span className="t-section text-ink">{t(lang, 'unsendLog')}</span>
        <span className="t-meta rounded-full bg-accent/12 px-1.5 py-[2px] text-accent">
          {t(lang, 'unsendSaved', { n: records.length })}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(lang, 'close')}
          className="ms-auto rounded-lg border border-line p-1.5 text-muted transition-colors duration-150 ease-out hover:border-accent/50 hover:text-ink"
        >
          <Icons.close className="h-4 w-4" />
        </button>
      </div>

      <div className="scroll-area min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2.5">
        {records.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="t-section mb-1 text-ink">{t(lang, 'unsendEmpty')}</p>
            <p className="t-help">{t(lang, 'unsendEmptyHint')}</p>
          </div>
        ) : (
          records.map((record) => <Entry key={record.id} record={record} lang={lang} />)
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2.5">
        <p className="t-help min-w-0 flex-1 truncate">{t(lang, 'unsendLocal')}</p>
        <button
          type="button"
          onClick={copyAll}
          disabled={records.length === 0}
          className="t-label flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-ink transition-colors duration-150 ease-out hover:border-accent/50 disabled:cursor-not-allowed disabled:text-faint"
        >
          <Icons.copy className="h-[13px] w-[13px]" />
          {copied ? t(lang, 'unsendCopied') : t(lang, 'unsendCopy')}
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={records.length === 0}
          className="t-label flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-ink transition-colors duration-150 ease-out hover:border-accent/50 disabled:cursor-not-allowed disabled:text-faint"
        >
          <Icons.trash className="h-[13px] w-[13px]" />
          {t(lang, 'unsendClear')}
        </button>
      </div>
    </div>
  );
}

function Entry({ record, lang }: { record: UnsendRecord; lang: LangCode }) {
  const who = record.outgoing ? t(lang, 'unsendYou') : record.author || t(lang, 'unsendThem');

  return (
    <article className="rounded-xl border border-line bg-raised px-2.5 py-2">
      <div className="flex items-center gap-1.5">
        <span
          className={[
            't-meta shrink-0 rounded-full px-1.5 py-[2px]',
            record.outgoing ? 'bg-accent/12 text-accent' : 'bg-line/70 text-muted',
          ].join(' ')}
        >
          {who}
        </span>
        {record.title ? (
          <span className="t-help min-w-0 truncate" dir="auto">
            {record.title}
          </span>
        ) : null}
        <span className="t-meta ms-auto shrink-0" dir="auto">
          {t(lang, 'unsendUnsent', { time: when(record.unsentAt, lang) })}
        </span>
      </div>
      <p className="t-label mt-1 whitespace-pre-wrap break-words text-ink" dir="auto">
        {record.text}
      </p>
      <p className="t-help mt-1">{t(lang, 'unsendSeen', { time: when(record.seenAt, lang) })}</p>
    </article>
  );
}

function when(value: number, lang: LangCode): string {
  const date = new Date(value);
  const minutes = Math.round((Date.now() - value) / 60_000);

  if (minutes < 60) {
    const relative = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    return relative.format(-Math.max(1, minutes), 'minute');
  }
  const sameDay = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(lang, {
    hour: '2-digit',
    minute: '2-digit',
    ...(sameDay ? {} : { day: 'numeric', month: 'short' }),
  });
}
