import type { LangCode } from '@/src/lib/i18n';

/*
 * What a hidden page says instead of nothing.
 *
 * Hiding the feed used to leave an empty column, and hiding Explore or Reels
 * left a page with nothing on it at all — which reads as "Instagram is
 * broken", and a person who thinks the site is broken reloads it, disables
 * the extension, or both. This is the card that stands in the gap: what is
 * hidden, that they chose it, what still works, and one way to change their
 * mind for a quarter of an hour.
 *
 * It lives here rather than in `src/lib/i18n.ts` for the same reason the
 * timer's copy does: the content script runs on every Instagram page, and the
 * popup's dictionary is 130 kB it does not need. Nothing here is used by the
 * popup.
 */

export type QuietPage = 'feed' | 'explore' | 'reels';

/**
 * The card on the first visit after install, when nothing is on yet: the
 * shortest path to the product doing something. One tap, or "not now" —
 * either way it is never shown again.
 */
export interface FirstRunCopy {
  title: string;
  body: string;
  start: string;
  later: string;
}

export interface QuietCopy {
  feedTitle: string;
  feedBody: string;
  exploreTitle: string;
  exploreBody: string;
  reelsTitle: string;
  reelsBody: string;
  /** "Hidden by IGFocus" — the small line above the title. */
  by: string;
  messages: string;
  settings: string;
  /** Pauses every hiding switch for fifteen minutes. */
  pause: string;
  first: FirstRunCopy;
}

const COPY: Record<LangCode, QuietCopy> = {
  en: {
    feedTitle: 'The feed is hidden.',
    feedBody:
      'You switched it off, so the timeline cannot pull you in. Messages, search and profiles work as usual.',
    exploreTitle: 'Explore is hidden.',
    exploreBody:
      'Search still works — find what you came for, rather than what was picked for you.',
    reelsTitle: 'Reels are hidden.',
    reelsBody:
      'The part of Instagram built to hold you longest. You asked IGFocus to keep it out of the way.',
    by: 'Hidden by IGFocus',
    messages: 'Messages',
    settings: 'Settings',
    pause: 'Show everything for 15 min',
    first: {
      title: 'IGFocus is installed.',
      body:
        'Nothing here has changed yet. Start with Quiet — suggestions, Reels, Explore and the Stories tray go away; messages and search stay. One tap, and it all comes back just as easily.',
      start: 'Start with Quiet',
      later: 'Not now',
    },
  },
  es: {
    feedTitle: 'El feed está oculto.',
    feedBody:
      'Lo apagaste tú, así que la cronología no puede atraparte. Mensajes, búsqueda y perfiles funcionan como siempre.',
    exploreTitle: 'Explorar está oculto.',
    exploreBody:
      'La búsqueda sigue funcionando: encuentra lo que viniste a buscar, no lo que eligieron por ti.',
    reelsTitle: 'Los Reels están ocultos.',
    reelsBody:
      'La parte de Instagram hecha para retenerte más tiempo. Le pediste a IGFocus que la quitara de en medio.',
    by: 'Oculto por IGFocus',
    messages: 'Mensajes',
    settings: 'Ajustes',
    pause: 'Mostrarlo todo 15 min',
    first: {
      title: 'IGFocus está instalado.',
      body:
        'Aquí todavía no ha cambiado nada. Empieza con Silencio: desaparecen las sugerencias, los Reels, Explorar y la barra de historias; los mensajes y la búsqueda se quedan. Un toque, y todo vuelve igual de fácil.',
      start: 'Empezar con Silencio',
      later: 'Ahora no',
    },
  },
  pt: {
    feedTitle: 'O feed está oculto.',
    feedBody:
      'Você o desligou, então a linha do tempo não consegue te puxar. Mensagens, busca e perfis funcionam normalmente.',
    exploreTitle: 'O Explorar está oculto.',
    exploreBody:
      'A busca continua funcionando: encontre o que veio procurar, não o que escolheram por você.',
    reelsTitle: 'Os Reels estão ocultos.',
    reelsBody:
      'A parte do Instagram feita para te segurar por mais tempo. Você pediu ao IGFocus para tirá-la do caminho.',
    by: 'Oculto pelo IGFocus',
    messages: 'Mensagens',
    settings: 'Configurações',
    pause: 'Mostrar tudo por 15 min',
    first: {
      title: 'O IGFocus está instalado.',
      body:
        'Nada aqui mudou ainda. Comece com Silêncio: sugestões, Reels, Explorar e a barra de stories somem; mensagens e busca ficam. Um toque, e tudo volta com a mesma facilidade.',
      start: 'Começar com Silêncio',
      later: 'Agora não',
    },
  },
  fr: {
    feedTitle: 'Le fil est masqué.',
    feedBody:
      'Vous l’avez désactivé, alors la timeline ne peut plus vous happer. Messages, recherche et profils fonctionnent comme d’habitude.',
    exploreTitle: 'Explorer est masqué.',
    exploreBody:
      'La recherche fonctionne toujours : trouvez ce que vous êtes venu chercher, pas ce qu’on a choisi pour vous.',
    reelsTitle: 'Les Reels sont masqués.',
    reelsBody:
      'La partie d’Instagram conçue pour vous retenir le plus longtemps. Vous avez demandé à IGFocus de l’écarter.',
    by: 'Masqué par IGFocus',
    messages: 'Messages',
    settings: 'Réglages',
    pause: 'Tout afficher pendant 15 min',
    first: {
      title: 'IGFocus est installé.',
      body:
        'Rien n’a encore changé ici. Commencez par Calme : les suggestions, les Reels, Explorer et la barre de stories disparaissent ; messages et recherche restent. Un geste, et tout revient aussi facilement.',
      start: 'Commencer par Calme',
      later: 'Pas maintenant',
    },
  },
  de: {
    feedTitle: 'Der Feed ist ausgeblendet.',
    feedBody:
      'Du hast ihn abgeschaltet, also kann dich die Timeline nicht hineinziehen. Nachrichten, Suche und Profile funktionieren wie gewohnt.',
    exploreTitle: 'Entdecken ist ausgeblendet.',
    exploreBody:
      'Die Suche funktioniert weiter – finde, weshalb du gekommen bist, statt dessen, was für dich ausgewählt wurde.',
    reelsTitle: 'Reels sind ausgeblendet.',
    reelsBody:
      'Der Teil von Instagram, der dich am längsten halten soll. Du hast IGFocus gebeten, ihn aus dem Weg zu räumen.',
    by: 'Ausgeblendet von IGFocus',
    messages: 'Nachrichten',
    settings: 'Einstellungen',
    pause: 'Alles 15 Min. lang zeigen',
    first: {
      title: 'IGFocus ist installiert.',
      body:
        'Hier hat sich noch nichts geändert. Fang mit Ruhe an – Vorschläge, Reels, Entdecken und die Story-Leiste verschwinden; Nachrichten und Suche bleiben. Ein Tipp, und alles kommt genauso leicht zurück.',
      start: 'Mit Ruhe anfangen',
      later: 'Jetzt nicht',
    },
  },
  it: {
    feedTitle: 'Il feed è nascosto.',
    feedBody:
      'L’hai spento tu, quindi la timeline non può trascinarti dentro. Messaggi, ricerca e profili funzionano come sempre.',
    exploreTitle: 'Esplora è nascosto.',
    exploreBody:
      'La ricerca funziona ancora: trova quello per cui sei venuto, non quello scelto per te.',
    reelsTitle: 'I Reel sono nascosti.',
    reelsBody:
      'La parte di Instagram fatta per trattenerti più a lungo. Hai chiesto a IGFocus di toglierla di mezzo.',
    by: 'Nascosto da IGFocus',
    messages: 'Messaggi',
    settings: 'Impostazioni',
    pause: 'Mostra tutto per 15 min',
    first: {
      title: 'IGFocus è installato.',
      body:
        'Qui non è ancora cambiato niente. Inizia con Silenzio: suggerimenti, Reel, Esplora e la barra delle storie spariscono; messaggi e ricerca restano. Un tocco, e tutto torna con la stessa facilità.',
      start: 'Inizia con Silenzio',
      later: 'Non ora',
    },
  },
  tr: {
    feedTitle: 'Akış gizlendi.',
    feedBody:
      'Onu sen kapattın; artık akış seni içine çekemez. Mesajlar, arama ve profiller her zamanki gibi çalışıyor.',
    exploreTitle: 'Keşfet gizlendi.',
    exploreBody:
      'Arama hâlâ çalışıyor — senin için seçileni değil, aradığın şeyi bul.',
    reelsTitle: 'Reels gizlendi.',
    reelsBody:
      'Instagram’ın seni en uzun tutmak için yaptığı kısım. IGFocus’tan onu yoldan çekmesini istedin.',
    by: 'IGFocus tarafından gizlendi',
    messages: 'Mesajlar',
    settings: 'Ayarlar',
    pause: '15 dk boyunca her şeyi göster',
    first: {
      title: 'IGFocus kuruldu.',
      body:
        'Burada henüz hiçbir şey değişmedi. Sessiz ile başla: öneriler, Reels, Keşfet ve hikâye şeridi gider; mesajlar ve arama kalır. Tek dokunuş; hepsi aynı kolaylıkla geri gelir.',
      start: 'Sessiz ile başla',
      later: 'Şimdi değil',
    },
  },
  ru: {
    feedTitle: 'Лента скрыта.',
    feedBody:
      'Вы сами её выключили, поэтому лента не сможет вас затянуть. Сообщения, поиск и профили работают как обычно.',
    exploreTitle: 'Интересное скрыто.',
    exploreBody:
      'Поиск работает — найдите то, за чем пришли, а не то, что выбрали за вас.',
    reelsTitle: 'Reels скрыты.',
    reelsBody:
      'Та часть Instagram, что создана удерживать вас дольше всего. Вы попросили IGFocus убрать её с дороги.',
    by: 'Скрыто IGFocus',
    messages: 'Сообщения',
    settings: 'Настройки',
    pause: 'Показать всё на 15 минут',
    first: {
      title: 'IGFocus установлен.',
      body:
        'Здесь пока ничего не изменилось. Начните с режима «Тишина»: рекомендации, Reels, «Интересное» и лента историй исчезнут; сообщения и поиск останутся. Одно касание — и всё так же легко вернётся.',
      start: 'Начать с «Тишины»',
      later: 'Не сейчас',
    },
  },
  ar: {
    feedTitle: 'الخلاصة مخفية.',
    feedBody:
      'أنت من أوقفها، فلن تستطيع الخلاصة جذبك. الرسائل والبحث والملفات الشخصية تعمل كالمعتاد.',
    exploreTitle: 'الاستكشاف مخفي.',
    exploreBody: 'البحث ما زال يعمل — اعثر على ما جئت من أجله، لا على ما اختير لك.',
    reelsTitle: 'مقاطع الريلز مخفية.',
    reelsBody:
      'الجزء من إنستغرام المصمم ليُبقيك أطول وقت. طلبت من IGFocus أن يبعده عن طريقك.',
    by: 'أخفاه IGFocus',
    messages: 'الرسائل',
    settings: 'الإعدادات',
    pause: 'أظهر كل شيء لمدة 15 دقيقة',
    first: {
      title: 'تم تثبيت IGFocus.',
      body:
        'لم يتغيّر شيء هنا بعد. ابدأ بوضع الهدوء: تختفي المقترحات والريلز والاستكشاف وشريط القصص، وتبقى الرسائل والبحث. لمسة واحدة، ويعود كل شيء بالسهولة نفسها.',
      start: 'ابدأ بالهدوء',
      later: 'ليس الآن',
    },
  },
  hi: {
    feedTitle: 'फ़ीड छिपी है।',
    feedBody:
      'इसे आपने ही बंद किया है, इसलिए टाइमलाइन आपको खींच नहीं सकती। मैसेज, सर्च और प्रोफ़ाइल हमेशा की तरह चलते हैं।',
    exploreTitle: 'एक्सप्लोर छिपा है।',
    exploreBody:
      'सर्च अब भी चलता है — वह ढूँढें जिसके लिए आए थे, वह नहीं जो आपके लिए चुना गया।',
    reelsTitle: 'रील्स छिपी हैं।',
    reelsBody:
      'Instagram का वह हिस्सा जो आपको सबसे देर तक रोकने के लिए बना है। आपने IGFocus से इसे रास्ते से हटाने को कहा था।',
    by: 'IGFocus ने छिपाया',
    messages: 'मैसेज',
    settings: 'सेटिंग',
    pause: '15 मिनट के लिए सब दिखाएँ',
    first: {
      title: 'IGFocus इंस्टॉल हो गया है।',
      body:
        'यहाँ अभी कुछ नहीं बदला है। शांत से शुरू करें — सुझाव, रील्स, एक्सप्लोर और स्टोरी ट्रे हट जाते हैं; मैसेज और सर्च रहते हैं। एक टैप, और सब उतनी ही आसानी से वापस।',
      start: 'शांत से शुरू करें',
      later: 'अभी नहीं',
    },
  },
  id: {
    feedTitle: 'Beranda disembunyikan.',
    feedBody:
      'Kamu sendiri yang mematikannya, jadi linimasa tidak bisa menarikmu. Pesan, pencarian, dan profil berjalan seperti biasa.',
    exploreTitle: 'Jelajahi disembunyikan.',
    exploreBody:
      'Pencarian tetap berfungsi — temukan yang kamu cari, bukan yang dipilihkan untukmu.',
    reelsTitle: 'Reels disembunyikan.',
    reelsBody:
      'Bagian Instagram yang dibuat untuk menahanmu paling lama. Kamu meminta IGFocus menyingkirkannya.',
    by: 'Disembunyikan oleh IGFocus',
    messages: 'Pesan',
    settings: 'Pengaturan',
    pause: 'Tampilkan semua selama 15 mnt',
    first: {
      title: 'IGFocus sudah terpasang.',
      body:
        'Belum ada yang berubah di sini. Mulai dengan Tenang — saran, Reels, Jelajahi, dan deretan cerita hilang; pesan dan pencarian tetap. Satu ketukan, dan semuanya kembali semudah itu.',
      start: 'Mulai dengan Tenang',
      later: 'Nanti saja',
    },
  },
  zh: {
    feedTitle: '信息流已隐藏。',
    feedBody: '是你关掉的，所以它无法再把你卷进去。私信、搜索和主页照常可用。',
    exploreTitle: '“发现”已隐藏。',
    exploreBody: '搜索仍然可用——找你想找的，而不是别人替你挑的。',
    reelsTitle: 'Reels 已隐藏。',
    reelsBody: 'Instagram 里最能留住你的部分。你让 IGFocus 把它挪开了。',
    by: '由 IGFocus 隐藏',
    messages: '私信',
    settings: '设置',
    pause: '显示全部 15 分钟',
    first: {
      title: 'IGFocus 已安装。',
      body:
        '这里还什么都没变。从“安静”开始——推荐、Reels、发现页和快拍栏会消失；私信和搜索保留。一下就好，恢复也同样简单。',
      start: '从“安静”开始',
      later: '暂不',
    },
  },
};

export const QUIET_LANGS = Object.keys(COPY) as LangCode[];

export function quietCopy(lang: LangCode): QuietCopy {
  return COPY[lang] ?? COPY.en;
}

/** The title and body for one hidden page. */
export function quietText(lang: LangCode, page: QuietPage): { title: string; body: string } {
  const copy = quietCopy(lang);
  if (page === 'explore') return { title: copy.exploreTitle, body: copy.exploreBody };
  if (page === 'reels') return { title: copy.reelsTitle, body: copy.reelsBody };
  return { title: copy.feedTitle, body: copy.feedBody };
}

/** How long "show everything for a while" lasts. */
export const PAUSE_MS = 15 * 60_000;
