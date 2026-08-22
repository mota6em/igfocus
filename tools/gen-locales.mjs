import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), 'public', '_locales');

const NAME_SUFFIX = {
  en: 'Distraction-Free Instagram & Ghost Mode',
  es: 'Instagram sin distracciones y Modo Fantasma',
  pt_BR: 'Instagram sem distrações e Modo Fantasma',
  pt_PT: 'Instagram sem distrações e Modo Fantasma',
  fr: 'Instagram sans distractions et Mode Fantôme',
  de: 'Instagram ohne Ablenkung & Geistmodus',
  it: 'Instagram senza distrazioni e Modalità Fantasma',
  nl: 'Instagram zonder afleiding & Geestmodus',
  tr: 'Dikkat dağıtmayan Instagram ve Hayalet Modu',
  ru: 'Instagram без отвлечений и режим-невидимка',
  uk: 'Instagram без відволікань і режим-невидимка',
  pl: 'Instagram bez rozpraszaczy i tryb ducha',
  cs: 'Instagram bez rozptýlení a režim ducha',
  ro: 'Instagram fără distrageri și Mod Fantomă',
  hu: 'Instagram zavaró elemek nélkül és Szellem mód',
  el: 'Instagram χωρίς περισπασμούς και Λειτουργία Φάντασμα',
  sv: 'Instagram utan distraktioner och spökläge',
  da: 'Instagram uden forstyrrelser og spøgelsestilstand',
  nb: 'Instagram uten distraksjoner og spøkelsesmodus',
  fi: 'Instagram ilman häiriöitä ja haamutila',
  ar: 'إنستغرام بلا تشتيت ووضع الشبح',
  he: 'אינסטגרם ללא הסחות ומצב רפאים',
  fa: 'اینستاگرام بدون حواس‌پرتی و حالت شبح',
  hi: 'बिना ध्यान भटकाए Instagram और घोस्ट मोड',
  bn: 'মনোযোগ নষ্ট না করা Instagram ও ঘোস্ট মোড',
  id: 'Instagram tanpa gangguan & Mode Hantu',
  ms: 'Instagram tanpa gangguan & Mod Hantu',
  vi: 'Instagram không xao nhãng và Chế độ Ẩn danh',
  th: 'Instagram ที่ไม่รบกวนสมาธิ และโหมดล่องหน',
  ja: '集中できるInstagramとゴーストモード',
  ko: '방해 없는 Instagram과 고스트 모드',
  zh_CN: '无干扰的 Instagram 与幽灵模式',
  zh_TW: '無干擾的 Instagram 與幽靈模式',
  sw: 'Instagram bila usumbufu na Hali ya Kivuli',
};

const DESCRIPTION = {
  en: 'Hide the feed, Reels, Stories and like counts. Read DMs without "Seen" and watch stories unseen. No ads, no tracking.',
  es: 'Oculta el feed, los Reels, las historias y los "me gusta". Lee mensajes sin enviar "Visto" y mira historias sin aparecer.',
  pt_BR: 'Oculte o feed, os Reels, os Stories e as curtidas. Leia mensagens sem enviar "Visto" e veja stories sem aparecer.',
  pt_PT: 'Oculte o feed, os Reels, as Stories e os gostos. Leia mensagens sem enviar "Visto" e veja stories sem aparecer.',
  fr: 'Masquez le fil, les Reels, les stories et les compteurs de likes. Lisez vos messages sans « Vu » et regardez les stories sans être vu.',
  de: 'Blende Feed, Reels, Stories und Like-Zähler aus. Lies Nachrichten ohne „Gesehen“ und sieh Stories, ohne gesehen zu werden.',
  it: 'Nascondi feed, Reel, storie e conteggi dei like. Leggi i messaggi senza inviare "Visualizzato" e guarda le storie senza apparire.',
  nl: 'Verberg de feed, Reels, Stories en like-tellers. Lees DM\'s zonder "Gezien" en bekijk stories ongezien.',
  tr: 'Akışı, Reels\'i, hikâyeleri ve beğeni sayılarını gizle. Mesajları "Görüldü" göndermeden oku, hikâyeleri görünmeden izle.',
  ru: 'Скройте ленту, Reels, истории и счётчики лайков. Читайте сообщения без «Просмотрено» и смотрите истории незаметно.',
  uk: 'Приховайте стрічку, Reels, історії та лічильники вподобань. Читайте повідомлення без «Переглянуто» й дивіться історії непомітно.',
  pl: 'Ukryj tablicę, Reels, relacje i liczby polubień. Czytaj wiadomości bez „Wyświetlono” i oglądaj relacje niezauważenie.',
  cs: 'Skryjte feed, Reels, stories i počty lajků. Čtěte zprávy bez „Zobrazeno“ a dívejte se na stories nepozorovaně.',
  ro: 'Ascunde feedul, Reels, poveștile și numărul de aprecieri. Citește mesajele fără „Văzut” și vezi poveștile fără să apari.',
  hu: 'Rejtsd el a hírfolyamot, a Reelst, a történeteket és a kedvelésszámokat. Olvasd az üzeneteket „Látta” nélkül.',
  el: 'Κρύψε τη ροή, τα Reels, τις ιστορίες και τους μετρητές like. Διάβασε μηνύματα χωρίς «Είδε» και δες ιστορίες αόρατα.',
  sv: 'Dölj flödet, Reels, stories och gilla-räknare. Läs meddelanden utan "Sedd" och se stories osedd.',
  da: 'Skjul feedet, Reels, stories og likes. Læs beskeder uden "Set", og se stories uden at blive set.',
  nb: 'Skjul feeden, Reels, historier og likes. Les meldinger uten «Sett», og se historier usett.',
  fi: 'Piilota syöte, Reels, tarinat ja tykkäysmäärät. Lue viestit ilman "Nähty"-merkintää ja katso tarinat näkymättömänä.',
  ar: 'أخفِ التغذية والريلز والقصص وعدّاد الإعجابات. اقرأ الرسائل دون إرسال "شوهدت"، وشاهد القصص دون أن تظهر.',
  he: 'הסתר את הפיד, ריאלס, סטוריז ומוני לייקים. קרא הודעות בלי "נצפה" וצפה בסטוריז בלי להיראות.',
  fa: 'فید، ریلز، استوری‌ها و شمار پسندها را پنهان کنید. پیام‌ها را بدون «دیده شد» بخوانید و استوری‌ها را ناشناس ببینید.',
  hi: 'फ़ीड, Reels, स्टोरी और लाइक गिनती छिपाएँ। "देखा गया" भेजे बिना संदेश पढ़ें और बिना दिखे स्टोरी देखें।',
  bn: 'ফিড, Reels, স্টোরি ও লাইক সংখ্যা লুকান। "দেখা হয়েছে" না পাঠিয়ে বার্তা পড়ুন এবং অদৃশ্য থেকে স্টোরি দেখুন।',
  id: 'Sembunyikan feed, Reels, Stories, dan jumlah suka. Baca pesan tanpa "Dilihat" dan tonton stories tanpa terlihat.',
  ms: 'Sembunyikan suapan, Reels, Stories dan kiraan suka. Baca mesej tanpa "Dilihat" dan tonton stories tanpa dilihat.',
  vi: 'Ẩn bảng tin, Reels, tin và số lượt thích. Đọc tin nhắn mà không gửi "Đã xem" và xem tin mà không hiện tên.',
  th: 'ซ่อนฟีด Reels สตอรี่ และจำนวนไลก์ อ่านข้อความโดยไม่ส่ง "เห็นแล้ว" และดูสตอรี่แบบไม่ให้ใครรู้.',
  ja: 'フィード・リール・ストーリーズ・いいね数を非表示に。「既読」を送らずにDMを読み、足跡を残さずストーリーズを見られます。',
  ko: '피드, 릴스, 스토리, 좋아요 수를 숨깁니다. "읽음" 없이 DM을 읽고 흔적 없이 스토리를 봅니다.',
  zh_CN: '隐藏信息流、Reels、快拍和点赞数。阅读私信不发送“已读”，浏览快拍不留痕迹。',
  zh_TW: '隱藏動態、Reels、限時動態和讚數。閱讀私訊不送出「已讀」，瀏覽限動不留痕跡。',
  sw: 'Ficha mlisho, Reels, hadithi na idadi ya like. Soma ujumbe bila "Imeonwa" na tazama hadithi bila kuonekana.',
};

fs.rmSync(OUT, { recursive: true, force: true });

for (const [locale, suffix] of Object.entries(NAME_SUFFIX)) {
  const messages = {
    extName: { message: `IGFocus — ${suffix}` },
    extShortName: { message: 'IGFocus' },
    extDescription: { message: DESCRIPTION[locale] ?? DESCRIPTION.en },
  };
  const dir = path.join(OUT, locale);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'messages.json'), `${JSON.stringify(messages, null, 2)}\n`);
}

console.log(`wrote ${Object.keys(NAME_SUFFIX).length} locales to public/_locales`);
