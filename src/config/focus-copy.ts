import type { LangCode } from '@/src/lib/i18n';

/*
 * The seven strings Focus & Screen Time puts on Instagram itself.
 *
 * They live here rather than in `src/lib/i18n.ts` for one reason: this module
 * is imported by a content script that runs on every Instagram page, and the
 * popup's dictionary is 130 kB of prose in twelve languages. Shipping all of
 * it to a page in order to say "Five more minutes" is 130 kB of parsing on
 * every page load, every time.
 *
 * Nothing here is duplicated in the popup's dictionary — these keys are used
 * on the page and nowhere else. The popup's own Focus strings stay in i18n.ts,
 * where the rest of the popup's copy is. Adding a language means adding it in
 * both places, which is what the check in tools/check-focus.mjs is for.
 */

export interface PageCopy {
  /** The tooltip on the little clock in the corner. */
  badge: string;
  /** "That’s your 45m for today." */
  title: string;
  body: string;
  /** "27m on Instagram so far today." */
  spent: string;
  more: string;
  leave: string;
  /** "Extended 2× today." */
  extended: string;
}

const COPY: Record<LangCode, PageCopy> = {
  en: {
    badge: 'Your time on Instagram today. Click to open IGFocus.',
    title: 'That’s your {limit} for today.',
    body: 'You set this limit yourself. Crossing it takes one click.',
    spent: '{time} on Instagram so far today.',
    more: 'Five more minutes',
    leave: 'Leave Instagram',
    extended: 'Extended {n}× today.',
  },
  es: {
    badge: 'Tu tiempo en Instagram hoy. Haz clic para abrir IGFocus.',
    title: 'Ese es tu {limit} de hoy.',
    body: 'Tú pusiste este límite. Cruzarlo cuesta un clic.',
    spent: '{time} en Instagram en lo que va de día.',
    more: 'Cinco minutos más',
    leave: 'Salir de Instagram',
    extended: 'Ampliado {n}× hoy.',
  },
  pt: {
    badge: 'Seu tempo no Instagram hoje. Clique para abrir o IGFocus.',
    title: 'Esse é o seu {limit} de hoje.',
    body: 'Você mesmo definiu este limite. Passar dele custa um clique.',
    spent: '{time} no Instagram hoje.',
    more: 'Mais cinco minutos',
    leave: 'Sair do Instagram',
    extended: 'Estendido {n}× hoje.',
  },
  fr: {
    badge: 'Votre temps sur Instagram aujourd’hui. Cliquez pour ouvrir IGFocus.',
    title: 'Voilà vos {limit} pour aujourd’hui.',
    body: 'Vous avez fixé cette limite vous-même. La franchir demande un clic.',
    spent: '{time} sur Instagram aujourd’hui.',
    more: 'Cinq minutes de plus',
    leave: 'Quitter Instagram',
    extended: 'Prolongé {n}× aujourd’hui.',
  },
  de: {
    badge: 'Deine Zeit heute auf Instagram. Klicken, um IGFocus zu öffnen.',
    title: 'Das war dein {limit} für heute.',
    body: 'Du hast dieses Limit selbst gesetzt. Darüber hinaus geht es mit einem Klick.',
    spent: 'Heute {time} auf Instagram.',
    more: 'Fünf Minuten mehr',
    leave: 'Instagram verlassen',
    extended: 'Heute {n}× verlängert.',
  },
  it: {
    badge: 'Il tuo tempo su Instagram oggi. Clicca per aprire IGFocus.',
    title: 'Questo è il tuo {limit} di oggi.',
    body: 'Il limite l’hai scelto tu. Superarlo costa un clic.',
    spent: '{time} su Instagram oggi.',
    more: 'Altri cinque minuti',
    leave: 'Esci da Instagram',
    extended: 'Prolungato {n}× oggi.',
  },
  tr: {
    badge: 'Bugün Instagram’da geçirdiğin süre. IGFocus’u açmak için tıkla.',
    title: 'Bugünlük {limit} doldu.',
    body: 'Bu sınırı sen koydun. Aşmak bir tık.',
    spent: 'Bugün Instagram’da {time}.',
    more: 'Beş dakika daha',
    leave: 'Instagram’dan çık',
    extended: 'Bugün {n}× uzatıldı.',
  },
  ru: {
    badge: 'Ваше время в Instagram сегодня. Нажмите, чтобы открыть IGFocus.',
    title: 'Ваш {limit} на сегодня исчерпан.',
    body: 'Этот лимит вы поставили сами. Перешагнуть его — один клик.',
    spent: 'Сегодня в Instagram: {time}.',
    more: 'Ещё пять минут',
    leave: 'Выйти из Instagram',
    extended: 'Продлено сегодня: {n}×.',
  },
  ar: {
    badge: 'وقتك على إنستغرام اليوم. انقر لفتح IGFocus.',
    title: 'هذا هو {limit} اليوم.',
    body: 'أنت من وضع هذا الحد. تجاوزه بنقرة واحدة.',
    spent: '{time} على إنستغرام اليوم.',
    more: 'خمس دقائق أخرى',
    leave: 'غادر إنستغرام',
    extended: 'مُدِّد {n}× اليوم.',
  },
  hi: {
    badge: 'आज इंस्टाग्राम पर आपका समय। IGFocus खोलने के लिए क्लिक करें।',
    title: 'आज के लिए आपका {limit} पूरा।',
    body: 'यह सीमा आपने खुद तय की थी। इसे पार करना एक क्लिक दूर है।',
    spent: 'आज इंस्टाग्राम पर {time}।',
    more: 'पाँच मिनट और',
    leave: 'इंस्टाग्राम छोड़ें',
    extended: 'आज {n}× बढ़ाया।',
  },
  id: {
    badge: 'Waktumu di Instagram hari ini. Klik untuk membuka IGFocus.',
    title: 'Itu {limit} kamu untuk hari ini.',
    body: 'Batas ini kamu sendiri yang menaruhnya. Melewatinya cukup satu klik.',
    spent: '{time} di Instagram hari ini.',
    more: 'Lima menit lagi',
    leave: 'Tinggalkan Instagram',
    extended: 'Diperpanjang {n}× hari ini.',
  },
  zh: {
    badge: '你今天在 Instagram 上的时间。点击打开 IGFocus。',
    title: '今天的 {limit} 到了。',
    body: '这个上限是你自己定的，越过它只需一次点击。',
    spent: '今天在 Instagram 上 {time}。',
    more: '再给五分钟',
    leave: '离开 Instagram',
    extended: '今天已延长 {n} 次。',
  },
};

export const PAGE_LANGS = Object.keys(COPY) as LangCode[];

export function pageCopy(lang: LangCode): PageCopy {
  return COPY[lang] ?? COPY.en;
}

/** Arabic is the one right-to-left language the panel ships in. */
export function pageDir(lang: LangCode): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function fill(template: string, vars: Record<string, string | number> = {}): string {
  let out = template;
  for (const [name, value] of Object.entries(vars)) out = out.replaceAll(`{${name}}`, String(value));
  return out;
}
