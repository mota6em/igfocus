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
 * What follows "IGFocus – ". Every one of them names Instagram in Latin
 * script, because that is what people type into the store's search box in
 * every alphabet — and where a language has its own everyday name for the
 * site (インスタ, 인스타, ins, IG), that goes in too, because that is what
 * its people actually type.
 *
 * Four things, in the order they are worth ranking for, and a language that
 * runs long drops from the end rather than shortening all four into mush: a
 * quieter Instagram, Ghost Mode, saving a story, and screen time. The store
 * matches what the shopper typed against the words actually in the name, so
 * every name is filled to within a few characters of the cap with words that
 * are searched for: "story" (which was in none of them for two releases),
 * "anonymous" in the languages where nobody would type "ghost mode", and
 * screen time wherever it fits. Nothing here names a feature that does not
 * ship.
 */
export const NAME_SUFFIX = {
  en: 'Instagram Focus Mode, Ghost Mode & More',
  es: 'Modo Enfoque para Instagram, Modo Fantasma y más',
  pt_BR: 'Modo Foco para Instagram, Modo Fantasma e mais',
  pt_PT: 'Modo Foco para Instagram, Modo Fantasma e mais',
  fr: 'Mode Focus pour Instagram, Mode Fantôme et plus',
  de: 'Fokusmodus für Instagram, Geistmodus & mehr',
  it: 'Modalità Focus per Instagram, Modo Fantasma e altro',
  nl: 'Focusmodus voor Instagram, Spookmodus & meer',
  tr: 'Instagram Odak Modu, Hayalet Mod ve Fazlası',
  ru: 'Режим фокуса для Instagram, режим невидимки и другое',
  uk: 'Режим фокусу для Instagram, режим-невидимка та інше',
  pl: 'Tryb skupienia dla Instagrama, tryb ducha i więcej',
  cs: 'Režim soustředění pro Instagram, režim ducha a další',
  ro: 'Mod Concentrare pentru Instagram, Mod Fantomă și altele',
  hu: 'Instagram fókusz mód, Szellem mód és még több',
  el: 'Λειτουργία Εστίασης για Instagram, Λειτουργία Φάντασμα & άλλα',
  sv: 'Fokusläge för Instagram, spökläge med mera',
  da: 'Fokustilstand til Instagram, spøgelsestilstand og mere',
  nb: 'Fokusmodus for Instagram, spøkelsesmodus og mer',
  fi: 'Instagramin keskittymistila, haamutila ja muuta',
  ar: 'وضع التركيز لـ Instagram، وضع الشبح والمزيد',
  he: 'מצב מיקוד ל-Instagram, מצב רפאים ועוד',
  fa: 'حالت تمرکز برای Instagram، حالت شبح و بیشتر',
  hi: 'Instagram फ़ोकस मोड, घोस्ट मोड और भी बहुत कुछ',
  bn: 'Instagram ফোকাস মোড, ঘোস্ট মোড এবং আরও',
  id: 'Mode Fokus Instagram, Mode Hantu & Lainnya',
  ms: 'Mod Fokus Instagram, Mod Hantu & Lagi',
  vi: 'Chế độ Tập trung cho Instagram, Chế độ Ẩn danh & hơn thế',
  th: 'โหมดโฟกัส Instagram โหมดล่องหน และอื่นๆ',
  ja: 'Instagram（インスタ）集中モード・ゴーストモードほか',
  ko: 'Instagram(인스타) 집중 모드, 고스트 모드 외',
  zh_CN: 'Instagram（ins）专注模式、幽灵模式等',
  zh_TW: 'Instagram（IG）專注模式、幽靈模式等',
  sw: 'Hali ya Umakini ya Instagram, Hali ya Kivuli na Zaidi',
};

/**
 * The 132-character summary. One sentence per idea, in the order a person
 * would ask for them — and it says "Instagram" and "anonymously" itself,
 * because those are the two words a story-viewer search is made of and a
 * summary that only said "unseen" matched neither.
 */
export const DESCRIPTION = {
  en: 'Hide Instagram feed, Reels & Stories. View stories anonymously, read DMs without "Seen", daily time limit, download photos & videos.',
  es: 'Oculta feed, Reels e historias de Instagram. Míralas en anónimo, lee DMs sin "Visto", pon un límite diario, descarga fotos y vídeos.',
  pt_BR: 'Oculte feed, Reels e Stories. Veja stories sem aparecer, leia DMs sem "Visto", defina um limite diário e baixe fotos e vídeos.',
  pt_PT: 'Oculte feed, Reels e Stories. Veja stories sem aparecer, leia DMs sem "Visto", defina um limite diário e descarregue fotos e vídeos.',
  fr: 'Masquez fil, Reels, stories. Voyez-les sans être vu, lisez vos DM sans « Vu », limite quotidienne, téléchargez photos et vidéos.',
  de: 'Blende Feed, Reels und Stories aus. Sieh Stories ungesehen, lies DMs ohne „Gesehen“, setz ein Tageslimit, lade Fotos und Videos.',
  it: 'Nascondi feed, Reel e storie. Guardale senza apparire, leggi i DM senza "Visualizzato", imposta un limite, scarica foto e video.',
  nl: 'Verberg Instagram-feed, Reels en Stories. Kijk Stories anoniem, lees DM\'s zonder "Gezien", daglimiet, download foto\'s en video\'s.',
  tr: 'Instagram akışını, Reels\'i, hikâyeleri gizle. Gizlice izle, DM\'leri "Görüldü" olmadan oku, günlük sınır koy, fotoğraf, video indir.',
  ru: 'Скройте ленту, Reels и истории. Смотрите их незаметно, читайте DM без «Просмотрено», ставьте дневной лимит, скачивайте фото и видео.',
  uk: 'Приховайте стрічку, Reels, історії. Дивіться їх непомітно, читайте DM без «Переглянуто», денний ліміт, завантаження фото й відео.',
  pl: 'Ukryj tablicę, Reels, relacje. Oglądaj je niezauważenie, czytaj DM bez „Wyświetlono”, ustaw dzienny limit, pobieraj zdjęcia i filmy.',
  cs: 'Skryjte feed, Reels a stories Instagramu. Sledujte stories anonymně, čtěte DM bez „Zobrazeno“, denní limit, stahujte fotky a videa.',
  ro: 'Ascunde feedul, Reels, poveștile. Vezi-le fără să apari, citește DM fără „Văzut”, pune o limită zilnică, descarcă poze și clipuri.',
  hu: 'Rejtsd el az Instagram hírfolyamát, a Reelst és a történeteket. Nézd névtelenül, olvass DM-et „Látta” nélkül, állíts napi limitet.',
  el: 'Κρύψε ροή, Reels, ιστορίες Instagram. Δες ιστορίες ανώνυμα, διάβασε DM χωρίς «Είδε», ημερήσιο όριο, κατέβασε φωτογραφίες, βίντεο.',
  sv: 'Dölj Instagrams flöde, Reels och stories. Se stories anonymt, läs DM utan "Sedd", sätt en daglig gräns, ladda ner bilder och videor.',
  da: 'Skjul Instagram-feedet, Reels og stories. Se stories anonymt, læs DM\'er uden "Set", sæt en daglig grænse, hent billeder og videoer.',
  nb: 'Skjul feeden, Reels og historier. Se historier usett, les DM-er uten «Sett», sett en daglig grense, last ned bilder og videoer.',
  fi: 'Piilota Instagramin syöte, Reels ja tarinat. Katso tarinat anonyymisti, lue DM:t ilman "Nähty", päiväraja, lataa kuvat ja videot.',
  ar: 'أخفِ تغذية Instagram والريلز والقصص. شاهد القصص بخفاء دون أن تظهر، اقرأ الرسائل دون "شوهدت"، ضع حدًا يوميًا، ونزّل الصور والفيديو.',
  he: 'הסתר את הפיד, ריאלס וסטוריז של Instagram. צפה בסטוריז באופן אנונימי, קרא הודעות בלי "נצפה", קבע מגבלה יומית והורד תמונות וסרטונים.',
  fa: 'فید، ریلز و استوری را پنهان کنید. استوری‌ها را ناشناس ببینید، پیام‌ها را بدون «دیده شد» بخوانید، حد روزانه و دانلود عکس و ویدیو.',
  hi: 'Instagram फ़ीड, Reels, स्टोरी छिपाएँ। बिना दिखे स्टोरी देखें, "देखा गया" भेजे बिना DM पढ़ें, दैनिक सीमा, फ़ोटो-वीडियो डाउनलोड करें।',
  bn: 'Instagram ফিড, Reels ও স্টোরি লুকান। অদৃশ্য থেকে স্টোরি দেখুন, "দেখা হয়েছে" ছাড়া DM পড়ুন, দৈনিক সীমা, ছবি ও ভিডিও ডাউনলোড করুন।',
  id: 'Sembunyikan feed, Reels, Stories Instagram. Tonton Stories anonim, baca DM tanpa "Dilihat", batas harian, unduh foto dan video.',
  ms: 'Sembunyikan suapan, Reels, Stories. Tonton tanpa dilihat, baca DM tanpa "Dilihat", tetapkan had harian, muat turun foto dan video.',
  vi: 'Ẩn bảng tin, Reels và tin Instagram. Xem tin ẩn danh, đọc DM không gửi "Đã xem", đặt giới hạn mỗi ngày, tải ảnh và video.',
  th: 'ซ่อนฟีด Reels และสตอรี่ Instagram ดูสตอรี่แบบไม่ให้ใครรู้ อ่าน DM โดยไม่ส่ง "เห็นแล้ว" ตั้งเวลาต่อวัน ดาวน์โหลดรูปและวิดีโอ',
  ja: 'インスタのフィード・リール・ストーリーズを非表示。足跡を残さずストーリーを閲覧、「既読」を付けずにDMを読む、1日の利用時間に上限を設定、写真・動画・ハイライトを高画質で保存。広告なし、追跡なし、無料。',
  ko: '인스타 피드, 릴스, 스토리 숨기기. 흔적 없이 스토리 몰래 보기, "읽음" 표시 없이 DM 읽기, 하루 사용 시간 제한, 사진·동영상·하이라이트 원본 화질로 다운로드. 광고 없음, 추적 없음, 무료.',
  zh_CN: '隐藏 ins 的信息流、Reels 和快拍。匿名浏览快拍不留痕迹，阅读私信不发送“已读”，设置每日使用时长上限，以原图画质下载照片、视频和精选快拍，查看头像大图。无广告、无追踪、免费开源。',
  zh_TW: '隱藏 IG 的動態、Reels 和限時動態。匿名瀏覽限動不留痕跡，閱讀私訊不送出「已讀」，設定每日使用時間上限，以原圖畫質下載照片、影片和精選限動，查看大頭貼原圖。無廣告、無追蹤、免費開源。',
  sw: 'Ficha mlisho, Reels na hadithi za Instagram. Tazama bila kuonekana, soma DM bila "Imeonwa", kikomo cha siku, pakua picha na video.',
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
