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
 * What follows "IGFocus — ". Every one of them names Instagram in Latin
 * script, because that is what people type into the store's search box in
 * every alphabet.
 *
 * Four things, in the order they are worth ranking for, and a language that
 * runs long drops from the end rather than shortening all four into mush: a
 * quieter Instagram, Ghost Mode, saving a story, and screen time. The store
 * matches what the shopper typed against the words actually in the name, and
 * "story" was in none of them before — which left every "instagram story
 * saver" search with nothing of ours to match on but the summary.
 */
export const NAME_SUFFIX = {
  en: 'Distraction-Free Instagram, Ghost Mode, Story Saver, Screen Time',
  es: 'Instagram sin distracciones, Modo Fantasma, descargar historias',
  pt_BR: 'Instagram sem distrações, Modo Fantasma, baixar stories e fotos',
  pt_PT: 'Instagram sem distrações, Modo Fantasma, descarregar stories',
  fr: 'Instagram sans distractions, Mode Fantôme, télécharger stories',
  de: 'Instagram ohne Ablenkung, Geistmodus, Storys speichern, Zeit',
  it: 'Instagram senza distrazioni, Modalità Fantasma, salva storie',
  nl: 'Instagram zonder afleiding, Geestmodus, Stories downloaden',
  tr: 'Dikkat dağıtmayan Instagram, Hayalet Modu, hikâye indirme',
  ru: 'Instagram без отвлечений, режим-невидимка, скачать истории',
  uk: 'Instagram без відволікань, режим-невидимка, завантаження історій',
  pl: 'Instagram bez rozpraszaczy, tryb ducha, pobieranie relacji',
  cs: 'Instagram bez rozptýlení, režim ducha, stahování stories',
  ro: 'Instagram fără distrageri, Mod Fantomă, descărcare stories',
  hu: 'Instagram zavaró elemek nélkül, Szellem mód, story letöltés',
  el: 'Instagram χωρίς περισπασμούς, Λειτουργία Φάντασμα, λήψη stories',
  sv: 'Instagram utan distraktioner, spökläge, ladda ner stories',
  da: 'Instagram uden forstyrrelser, spøgelsestilstand, hent stories',
  nb: 'Instagram uten distraksjoner, spøkelsesmodus, last ned historier',
  fi: 'Instagram ilman häiriöitä, haamutila, tarinoiden lataus',
  ar: 'Instagram بلا تشتيت، وضع الشبح، تنزيل القصص ووقت الشاشة',
  he: 'Instagram ללא הסחות, מצב רפאים, הורדת סטוריז וזמן מסך',
  fa: 'Instagram بدون حواس‌پرتی، حالت شبح، دانلود استوری و زمان صفحه',
  hi: 'बिना ध्यान भटकाए Instagram, घोस्ट मोड, स्टोरी डाउनलोड',
  bn: 'মনোযোগ নষ্ট না করা Instagram, ঘোস্ট মোড, স্টোরি ডাউনলোড',
  id: 'Instagram tanpa gangguan, Mode Hantu, unduh Stories & foto',
  ms: 'Instagram tanpa gangguan, Mod Hantu, muat turun Stories',
  vi: 'Instagram không xao nhãng, Chế độ Ẩn danh, tải story và ảnh',
  th: 'Instagram ไม่รบกวนสมาธิ โหมดล่องหน ดาวน์โหลดสตอรี่ เวลาหน้าจอ',
  ja: '集中できるInstagram・ゴーストモード（足跡なし）・ストーリー保存・スクリーンタイム',
  ko: '방해 없는 Instagram, 고스트 모드(익명 조회), 스토리 저장, 스크린 타임',
  zh_CN: '无干扰的 Instagram、幽灵模式（匿名看快拍）、快拍下载与使用时间',
  zh_TW: '無干擾的 Instagram、幽靈模式（匿名看限動）、限動下載與使用時間',
  sw: 'Instagram bila usumbufu, Hali ya Kivuli, pakua hadithi',
};

/** The 132-character summary. One sentence per idea, in the order a person
 *  would ask for them. */
export const DESCRIPTION = {
  en: 'Hide the feed, Reels and Stories. Watch stories unseen, read DMs without "Seen", set a daily limit, download photos and videos.',
  es: 'Oculta feed, Reels e historias. Míralas sin aparecer, lee DMs sin "Visto", pon un límite diario y descarga fotos y vídeos.',
  pt_BR: 'Oculte feed, Reels e Stories. Veja stories sem aparecer, leia DMs sem "Visto", defina um limite diário e baixe fotos e vídeos.',
  pt_PT: 'Oculte feed, Reels e Stories. Veja stories sem aparecer, leia DMs sem "Visto", defina um limite diário e descarregue fotos e vídeos.',
  fr: 'Masquez fil, Reels, stories. Voyez-les sans être vu, lisez vos DM sans « Vu », limite quotidienne, téléchargez photos et vidéos.',
  de: 'Blende Feed, Reels und Stories aus. Sieh Stories ungesehen, lies DMs ohne „Gesehen“, setz ein Tageslimit, lade Fotos und Videos.',
  it: 'Nascondi feed, Reel e storie. Guardale senza apparire, leggi i DM senza "Visualizzato", imposta un limite, scarica foto e video.',
  nl: 'Verberg feed, Reels, Stories. Bekijk ze ongezien, lees DM\'s zonder "Gezien", stel een daglimiet in, download foto\'s en video\'s.',
  tr: 'Akışı, Reels\'i, hikâyeleri gizle. Görünmeden izle, DM\'leri "Görüldü" olmadan oku, günlük sınır koy, fotoğraf ve video indir.',
  ru: 'Скройте ленту, Reels и истории. Смотрите их незаметно, читайте DM без «Просмотрено», ставьте дневной лимит, скачивайте фото и видео.',
  uk: 'Приховайте стрічку, Reels, історії. Дивіться їх непомітно, читайте DM без «Переглянуто», денний ліміт, завантаження фото й відео.',
  pl: 'Ukryj tablicę, Reels, relacje. Oglądaj je niezauważenie, czytaj DM bez „Wyświetlono”, ustaw dzienny limit, pobieraj zdjęcia i filmy.',
  cs: 'Skryjte feed, Reels a stories. Dívejte se nepozorovaně, čtěte DM bez „Zobrazeno“, nastavte denní limit, stahujte fotky a videa.',
  ro: 'Ascunde feedul, Reels, poveștile. Vezi-le fără să apari, citește DM fără „Văzut”, pune o limită zilnică, descarcă poze și clipuri.',
  hu: 'Rejtsd el a hírfolyamot, a Reelst és a történeteket. Nézd őket észrevétlenül, olvass DM-et „Látta” nélkül, állíts napi limitet.',
  el: 'Κρύψε ροή, Reels, ιστορίες. Δες ιστορίες αόρατα, διάβασε DM χωρίς «Είδε», ημερήσιο όριο, κατέβασε φωτογραφίες και βίντεο.',
  sv: 'Dölj flödet, Reels och stories. Se stories osedd, läs DM utan "Sedd", sätt en daglig gräns, ladda ner bilder och videor.',
  da: 'Skjul feedet, Reels og stories. Se stories uset, læs DM\'er uden "Set", sæt en daglig grænse, hent billeder og videoer.',
  nb: 'Skjul feeden, Reels og historier. Se historier usett, les DM-er uten «Sett», sett en daglig grense, last ned bilder og videoer.',
  fi: 'Piilota syöte, Reels ja tarinat. Katso tarinat näkymättömänä, lue DM:t ilman "Nähty", aseta päiväraja, lataa kuvat ja videot.',
  ar: 'أخفِ التغذية والريلز والقصص. شاهد القصص دون أن تظهر، اقرأ الرسائل دون "شوهدت"، ضع حدًا يوميًا، ونزّل الصور والفيديو.',
  he: 'הסתר את הפיד, ריאלס וסטוריז. צפה בסטוריז בלי להיראות, קרא הודעות בלי "נצפה", קבע מגבלה יומית והורד תמונות וסרטונים.',
  fa: 'فید، ریلز و استوری را پنهان کنید. استوری‌ها را ناشناس ببینید، پیام‌ها را بدون «دیده شد» بخوانید، حد روزانه و دانلود عکس و ویدیو.',
  hi: 'फ़ीड, Reels, स्टोरी छिपाएँ। बिना दिखे स्टोरी देखें, "देखा गया" भेजे बिना DM पढ़ें, रोज़ की सीमा लगाएँ, फ़ोटो-वीडियो डाउनलोड करें।',
  bn: 'ফিড, Reels ও স্টোরি লুকান। অদৃশ্য থেকে স্টোরি দেখুন, "দেখা হয়েছে" ছাড়া DM পড়ুন, দৈনিক সীমা দিন, ছবি ও ভিডিও ডাউনলোড করুন।',
  id: 'Sembunyikan feed, Reels, Stories. Tonton tanpa terlihat, baca DM tanpa "Dilihat", pasang batas harian, unduh foto dan video.',
  ms: 'Sembunyikan suapan, Reels, Stories. Tonton tanpa dilihat, baca DM tanpa "Dilihat", tetapkan had harian, muat turun foto dan video.',
  vi: 'Ẩn bảng tin, Reels và tin. Xem tin mà không hiện tên, đọc DM không gửi "Đã xem", đặt giới hạn mỗi ngày, tải ảnh và video.',
  th: 'ซ่อนฟีด Reels และสตอรี่ ดูสตอรี่แบบไม่ให้ใครรู้ อ่าน DM โดยไม่ส่ง "เห็นแล้ว" ตั้งเวลาต่อวัน ดาวน์โหลดรูปและวิดีโอ',
  ja: 'フィード・リール・ストーリーズを非表示。足跡を残さず閲覧し、「既読」を送らずDMを読み、1日の上限を設定、写真と動画を保存。',
  ko: '피드, 릴스, 스토리 숨기기. 흔적 없이 스토리 보기, "읽음" 없이 DM 읽기, 하루 사용 시간 제한, 사진·동영상 다운로드.',
  zh_CN: '隐藏信息流、Reels 和快拍。浏览快拍不留痕迹，阅读私信不发送“已读”，设置每日时长上限，下载照片和视频。',
  zh_TW: '隱藏動態、Reels 和限時動態。瀏覽限動不留痕跡，閱讀私訊不送出「已讀」，設定每日時間上限，下載照片和影片。',
  sw: 'Ficha mlisho, Reels, hadithi. Tazama bila kuonekana, soma DM bila "Imeonwa", weka kikomo cha kila siku, pakua picha na video.',
};

export const LOCALES = Object.keys(NAME_SUFFIX);

export function messagesFor(locale) {
  return {
    extName: { message: `${BRAND} — ${NAME_SUFFIX[locale]}` },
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
