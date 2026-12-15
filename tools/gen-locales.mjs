import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/*
 * The store metadata, in every language Chrome will show it in.
 *
 * These three strings are the whole of IGFocus's discoverability: the Web
 * Store indexes the extension's name and its 132-character summary, in the
 * shopper's own language, and nothing else about the listing is searchable.
 * So each name says what the extension is rather than only what it is called,
 * and each summary is one honest sentence made of the words people actually
 * type — feed, Reels, stories, "Seen", screen time, download.
 *
 * Not a keyword list. The store's policy on keyword spam is explicit, and a
 * sentence that reads like one is both against the rules and worse copy. Every
 * term below names something the extension really does.
 *
 * Limits, enforced at the bottom of this file and by `npm run check:locales`:
 * name 75 characters (the store's universal cap since it replaced the old
 * 45-character English one), summary 132, short name 12.
 */

const OUT = path.join(process.cwd(), 'public', '_locales');

export const NAME_LIMIT = 75;
export const SUMMARY_LIMIT = 132;
export const SHORT_NAME_LIMIT = 12;

export const BRAND = 'IGFocus';

/**
 * What follows "IGFocus – ", in the languages IGFocus actually speaks.
 *
 * Only these thirteen folders exist, because the store lists every folder in
 * `_locales` under "Languages" on the listing: with 34 it said "34 languages"
 * for a panel that speaks 12. Portuguese has two folders (Brazil and
 * Portugal) for one Portuguese panel; both read it. A language comes back
 * here the release its panel strings ship, not before.
 *
 * Benefit first, in the words people type: hide the feed and Reels, then
 * Ghost Mode, then focus. Each name uses the panel's own word for Ghost
 * Mode in that language (`section.privacy` in src/lib/i18n.ts). Nothing
 * here names a feature that ships switched off.
 */
export const NAME_SUFFIX = {
  en: 'Hide Instagram Feed & Reels, Ghost Mode, Focus Mode',
  es: 'Oculta el feed y los Reels de Instagram, Modo fantasma, Enfoque',
  pt_BR: 'Oculte o feed e os Reels do Instagram, Modo fantasma, Foco',
  pt_PT: 'Oculte o feed e os Reels do Instagram, Modo fantasma, Foco',
  fr: 'Masquer le fil et les Reels d’Instagram, Mode fantôme, Focus',
  de: 'Instagram-Feed & Reels ausblenden, Geistmodus, Fokusmodus',
  it: 'Nascondi feed e Reel di Instagram, Modalità fantasma, Focus',
  tr: 'Instagram Akışını ve Reels’i Gizle, Hayalet Modu, Odak Modu',
  ru: 'Скрыть ленту и Reels в Instagram, режим невидимки, фокус',
  ar: 'إخفاء موجز Instagram والريلز، وضع الشبح، وضع التركيز',
  hi: 'Instagram फ़ीड और Reels छिपाएँ, घोस्ट मोड, फ़ोकस मोड',
  id: 'Sembunyikan Feed & Reels Instagram, Mode hantu, Mode fokus',
  zh_CN: '隐藏 Instagram（ins）信息流和 Reels、幽灵模式、专注模式',
};

/**
 * The 132-character summary: the problem in the shopper's words
 * (doomscrolling), what goes (feed, Reels, Explore), Ghost Mode and what it
 * stops ("Seen"), and the limit. Saving is in the long description, not
 * here — a downloader search is won by downloaders.
 */
export const DESCRIPTION = {
  en: 'Stop doomscrolling: hide the Instagram feed, Reels & Explore. Ghost Mode: read DMs & watch stories with no "Seen". Daily time limit.',
  es: 'Deja el doomscrolling: oculta feed, Reels y Explorar de Instagram. Modo fantasma: lee DMs y ve historias sin "Visto". Límite diario.',
  pt_BR: 'Pare o doomscrolling: oculte feed, Reels e Explorar do Instagram. Modo fantasma: leia DMs e veja stories sem "Visto". Limite diário.',
  pt_PT: 'Pare o doomscrolling: oculte feed, Reels e Explorar do Instagram. Modo fantasma: leia DMs e veja stories sem "Visto". Limite diário.',
  fr: 'Stop au doomscrolling : masquez fil, Reels et Explorer d’Instagram. Mode fantôme : DM et stories sans « Vu ». Limite quotidienne.',
  de: 'Schluss mit Doomscrolling: Instagram-Feed, Reels & Entdecken ausblenden. Geistmodus: DMs & Stories ohne „Gesehen“. Tageslimit.',
  it: 'Basta doomscrolling: nascondi feed, Reel ed Esplora di Instagram. Modalità fantasma: DM e storie senza "Visualizzato". Limite.',
  tr: 'Sonsuz kaydırmaya son: Instagram akışını, Reels’i ve Keşfet’i gizle. Hayalet modu: DM ve hikâyeler "Görüldü" olmadan. Günlük sınır.',
  ru: 'Хватит думскроллинга: скройте ленту, Reels и «Интересное» в Instagram. Невидимка: DM и истории без «Просмотрено». Дневной лимит.',
  ar: 'أوقف التمرير بلا نهاية: أخفِ موجز Instagram والريلز والاستكشاف. وضع الشبح: اقرأ الرسائل وشاهد القصص دون "شوهدت". حد يومي.',
  hi: 'डूमस्क्रॉलिंग रोकें: Instagram फ़ीड, Reels और Explore छिपाएँ। घोस्ट मोड: "देखा गया" भेजे बिना DM पढ़ें, स्टोरी देखें। दैनिक सीमा।',
  id: 'Stop doomscrolling: sembunyikan feed, Reels & Jelajahi Instagram. Mode hantu: baca DM & lihat Stories tanpa "Dilihat". Batas harian.',
  zh_CN: '告别无尽刷屏：隐藏 Instagram（ins）的信息流、Reels 和探索页。幽灵模式：看私信和快拍不显示“已读”。每日时长上限。',
};

export const LOCALES = Object.keys(NAME_SUFFIX);

export function messagesFor(locale) {
  return {
    extName: { message: `${BRAND} – ${NAME_SUFFIX[locale]}` },
    extShortName: { message: BRAND },
    extDescription: { message: DESCRIPTION[locale] ?? DESCRIPTION.en },
  };
}

/** Every way the store can reject a listing, before the store sees it. */
export function problemsIn(locale) {
  const messages = messagesFor(locale);
  const name = messages.extName.message;
  const summary = messages.extDescription.message;
  const short = messages.extShortName.message;
  const problems = [];

  if (!NAME_SUFFIX[locale]) problems.push('no name');
  if (!DESCRIPTION[locale]) problems.push('no summary');
  if ([...name].length > NAME_LIMIT) problems.push(`name is ${[...name].length} characters`);
  if ([...summary].length > SUMMARY_LIMIT) {
    problems.push(`summary is ${[...summary].length} characters`);
  }
  if ([...short].length > SHORT_NAME_LIMIT) problems.push(`short name is ${[...short].length}`);
  if (!name.includes('Instagram')) problems.push('name does not say Instagram');
  return problems;
}

export function write() {
  const broken = LOCALES.flatMap((locale) =>
    problemsIn(locale).map((problem) => `  ${locale}: ${problem}`),
  );
  if (broken.length > 0) {
    console.error(`Refusing to write a listing the store would reject:\n${broken.join('\n')}`);
    process.exit(1);
  }

  fs.rmSync(OUT, { recursive: true, force: true });
  for (const locale of LOCALES) {
    const dir = path.join(OUT, locale);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'messages.json'),
      `${JSON.stringify(messagesFor(locale), null, 2)}\n`,
    );
  }
  console.log(`wrote ${LOCALES.length} locales to public/_locales`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) write();

export const OUT_DIR = OUT;
export const HERE = path.dirname(fileURLToPath(import.meta.url));
