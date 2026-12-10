import type { LangCode } from '@/src/lib/i18n';
import { ACHIEVEMENT_BY_ID, type AchievementId } from './stats';

type HintKey = 'hide1' | 'hideN' | 'ghost1' | 'ghostN' | 'save1' | 'saveN' | 'streakN' | 'allModes' | 'underLimit' | 'lessWeek';

interface AchievementCopy {
  titles: Record<AchievementId, string>;
  hints: Record<HintKey, string>;
}

const COPY: Record<LangCode, AchievementCopy> = {
  en: {
    titles: {
      hide1: 'First block', hide100: 'Century of calm', hide1000: 'Unscrollable',
      ghost1: 'Invisible', ghost50: 'Undercover', ghost500: 'Phantom',
      save1: 'Keeper', save25: 'Collector', save250: 'Archivist',
      streak3: 'On a roll', streak7: 'Full week', streak30: 'Month strong',
      allModes: 'Full power', underLimit: 'Inside the line', lessWeek: 'Better week',
    },
    hints: {
      hide1: 'Hide your first distraction', hideN: 'Hide {n} distractions',
      ghost1: 'Block your first “Seen”', ghostN: 'Block {n} “Seen” receipts',
      save1: 'Save your first photo or video', saveN: 'Save {n} files',
      streakN: 'Use IGFocus {n} days in a row', allModes: 'Turn on all four modes',
      underLimit: 'Finish a day inside your limit', lessWeek: 'Spend less time than the week before',
    },
  },
  es: {
    titles: {
      hide1: 'Primer bloqueo', hide100: 'Cien de calma', hide1000: 'Adiós al scroll',
      ghost1: 'Invisible', ghost50: 'De incógnito', ghost500: 'Fantasma total',
      save1: 'Guardián', save25: 'Coleccionista', save250: 'Archivista',
      streak3: 'En racha', streak7: 'Semana completa', streak30: 'Un mes firme',
      allModes: 'A toda potencia', underLimit: 'Dentro del límite', lessWeek: 'Mejor semana',
    },
    hints: {
      hide1: 'Oculta tu primera distracción', hideN: 'Oculta {n} distracciones',
      ghost1: 'Bloquea tu primer «Visto»', ghostN: 'Bloquea {n} «Visto»',
      save1: 'Guarda tu primera foto o vídeo', saveN: 'Guarda {n} archivos',
      streakN: 'Usa IGFocus {n} días seguidos', allModes: 'Activa los cuatro modos',
      underLimit: 'Termina un día dentro de tu límite', lessWeek: 'Pasa menos tiempo que la semana anterior',
    },
  },
  pt: {
    titles: {
      hide1: 'Primeiro bloqueio', hide100: 'Cem de calma', hide1000: 'Adeus, rolagem',
      ghost1: 'Invisível', ghost50: 'Disfarçado', ghost500: 'Fantasma total',
      save1: 'Guardião', save25: 'Colecionador', save250: 'Arquivista',
      streak3: 'Embalado', streak7: 'Semana completa', streak30: 'Um mês firme',
      allModes: 'Força total', underLimit: 'Dentro do limite', lessWeek: 'Semana melhor',
    },
    hints: {
      hide1: 'Oculte sua primeira distração', hideN: 'Oculte {n} distrações',
      ghost1: 'Bloqueie seu primeiro “Visto”', ghostN: 'Bloqueie {n} “Visto”',
      save1: 'Salve sua primeira foto ou vídeo', saveN: 'Salve {n} arquivos',
      streakN: 'Use o IGFocus {n} dias seguidos', allModes: 'Ative os quatro modos',
      underLimit: 'Termine um dia dentro do seu limite', lessWeek: 'Passe menos tempo que na semana anterior',
    },
  },
  fr: {
    titles: {
      hide1: 'Premier blocage', hide100: 'Cent fois zen', hide1000: 'Défilement vaincu',
      ghost1: 'Invisible', ghost50: 'Incognito', ghost500: 'Fantôme absolu',
      save1: 'Gardien', save25: 'Collectionneur', save250: 'Archiviste',
      streak3: 'Sur sa lancée', streak7: 'Semaine complète', streak30: 'Un mois solide',
      allModes: 'Pleine puissance', underLimit: 'Dans la limite', lessWeek: 'Meilleure semaine',
    },
    hints: {
      hide1: 'Masquez votre première distraction', hideN: 'Masquez {n} distractions',
      ghost1: 'Bloquez votre premier « Vu »', ghostN: 'Bloquez {n} « Vu »',
      save1: 'Enregistrez votre première photo ou vidéo', saveN: 'Enregistrez {n} fichiers',
      streakN: 'Utilisez IGFocus {n} jours d’affilée', allModes: 'Activez les quatre modes',
      underLimit: 'Terminez une journée dans votre limite', lessWeek: 'Passez moins de temps que la semaine précédente',
    },
  },
  de: {
    titles: {
      hide1: 'Erste Sperre', hide100: 'Hundert Mal Ruhe', hide1000: 'Endlos-Scroll besiegt',
      ghost1: 'Unsichtbar', ghost50: 'Inkognito', ghost500: 'Phantom',
      save1: 'Bewahrer', save25: 'Sammler', save250: 'Archivar',
      streak3: 'Im Fluss', streak7: 'Ganze Woche', streak30: 'Ein starker Monat',
      allModes: 'Volle Kraft', underLimit: 'Innerhalb der Linie', lessWeek: 'Bessere Woche',
    },
    hints: {
      hide1: 'Blende deine erste Ablenkung aus', hideN: 'Blende {n} Ablenkungen aus',
      ghost1: 'Blockiere dein erstes „Gesehen“', ghostN: 'Blockiere {n} × „Gesehen“',
      save1: 'Speichere dein erstes Foto oder Video', saveN: 'Speichere {n} Dateien',
      streakN: 'Nutze IGFocus {n} Tage am Stück', allModes: 'Schalte alle vier Modi ein',
      underLimit: 'Beende einen Tag innerhalb deines Limits', lessWeek: 'Verbringe weniger Zeit als in der Vorwoche',
    },
  },
  it: {
    titles: {
      hide1: 'Primo blocco', hide100: 'Cento volte calma', hide1000: 'Scroll sconfitto',
      ghost1: 'Invisibile', ghost50: 'In incognito', ghost500: 'Fantasma',
      save1: 'Custode', save25: 'Collezionista', save250: 'Archivista',
      streak3: 'In serie', streak7: 'Settimana piena', streak30: 'Un mese saldo',
      allModes: 'Massima potenza', underLimit: 'Dentro il limite', lessWeek: 'Settimana migliore',
    },
    hints: {
      hide1: 'Nascondi la tua prima distrazione', hideN: 'Nascondi {n} distrazioni',
      ghost1: 'Blocca il tuo primo «Visualizzato»', ghostN: 'Blocca {n} «Visualizzato»',
      save1: 'Salva la tua prima foto o video', saveN: 'Salva {n} file',
      streakN: 'Usa IGFocus {n} giorni di fila', allModes: 'Attiva tutte e quattro le modalità',
      underLimit: 'Chiudi una giornata entro il limite', lessWeek: 'Passa meno tempo della settimana prima',
    },
  },
  tr: {
    titles: {
      hide1: 'İlk engel', hide100: 'Yüz kez sükûnet', hide1000: 'Kaydırma yenildi',
      ghost1: 'Görünmez', ghost50: 'Gizli ajan', ghost500: 'Hayalet',
      save1: 'Saklayıcı', save25: 'Koleksiyoncu', save250: 'Arşivci',
      streak3: 'Seri başladı', streak7: 'Tam hafta', streak30: 'Sağlam bir ay',
      allModes: 'Tam güç', underLimit: 'Sınırın içinde', lessWeek: 'Daha iyi hafta',
    },
    hints: {
      hide1: 'İlk dikkat dağıtıcıyı gizle', hideN: '{n} dikkat dağıtıcı gizle',
      ghost1: 'İlk “Görüldü”yü engelle', ghostN: '{n} “Görüldü” engelle',
      save1: 'İlk fotoğraf ya da videonu kaydet', saveN: '{n} dosya kaydet',
      streakN: 'IGFocus’u {n} gün üst üste kullan', allModes: 'Dört modun hepsini aç',
      underLimit: 'Bir günü sınırının içinde bitir', lessWeek: 'Önceki haftadan daha az zaman geçir',
    },
  },
  ru: {
    titles: {
      hide1: 'Первый блок', hide100: 'Сотня спокойствия', hide1000: 'Лента побеждена',
      ghost1: 'Невидимка', ghost50: 'Инкогнито', ghost500: 'Фантом',
      save1: 'Хранитель', save25: 'Коллекционер', save250: 'Архивариус',
      streak3: 'В ударе', streak7: 'Целая неделя', streak30: 'Месяц силы',
      allModes: 'На полную', underLimit: 'В пределах лимита', lessWeek: 'Неделя лучше',
    },
    hints: {
      hide1: 'Скройте первое отвлечение', hideN: 'Скройте отвлечений: {n}',
      ghost1: 'Заблокируйте первое «Просмотрено»', ghostN: 'Заблокируйте «Просмотрено»: {n}',
      save1: 'Сохраните первое фото или видео', saveN: 'Сохраните файлов: {n}',
      streakN: 'Дней подряд с IGFocus: {n}', allModes: 'Включите все четыре режима',
      underLimit: 'Закончите день в пределах лимита', lessWeek: 'Проведите меньше времени, чем неделей раньше',
    },
  },
  ar: {
    titles: {
      hide1: 'أول حجب', hide100: 'مئة من الهدوء', hide1000: 'وداعًا للتمرير',
      ghost1: 'خفي', ghost50: 'متخفٍّ', ghost500: 'شبح',
      save1: 'الحافظ', save25: 'جامع', save250: 'أرشيفي',
      streak3: 'في تقدّم', streak7: 'أسبوع كامل', streak30: 'شهر ثابت',
      allModes: 'بكامل القوة', underLimit: 'داخل الحد', lessWeek: 'أسبوع أفضل',
    },
    hints: {
      hide1: 'أخفِ أول مشتّت', hideN: 'أخفِ {n} من المشتتات',
      ghost1: 'احجب أول «تمت المشاهدة»', ghostN: 'احجب «تمت المشاهدة» {n} مرة',
      save1: 'احفظ أول صورة أو فيديو', saveN: 'احفظ {n} من الملفات',
      streakN: 'استخدم IGFocus {n} أيام متتالية', allModes: 'فعّل الأوضاع الأربعة',
      underLimit: 'أنهِ يومًا داخل حدّك', lessWeek: 'اقضِ وقتًا أقل من الأسبوع السابق',
    },
  },
  hi: {
    titles: {
      hide1: 'पहला ब्लॉक', hide100: 'सौ बार सुकून', hide1000: 'स्क्रॉल पर जीत',
      ghost1: 'अदृश्य', ghost50: 'गुप्त', ghost500: 'प्रेत',
      save1: 'रखवाला', save25: 'संग्राहक', save250: 'अभिलेखपाल',
      streak3: 'लय में', streak7: 'पूरा हफ़्ता', streak30: 'दमदार महीना',
      allModes: 'पूरी ताकत', underLimit: 'सीमा के अंदर', lessWeek: 'बेहतर हफ़्ता',
    },
    hints: {
      hide1: 'पहला भटकाव छिपाएँ', hideN: '{n} भटकाव छिपाएँ',
      ghost1: 'पहला “देखा गया” रोकें', ghostN: '{n} “देखा गया” रोकें',
      save1: 'पहली फ़ोटो या वीडियो सेव करें', saveN: '{n} फ़ाइलें सेव करें',
      streakN: 'लगातार {n} दिन IGFocus इस्तेमाल करें', allModes: 'चारों मोड चालू करें',
      underLimit: 'एक दिन अपनी सीमा के अंदर ख़त्म करें', lessWeek: 'पिछले हफ़्ते से कम समय बिताएँ',
    },
  },
  id: {
    titles: {
      hide1: 'Blok pertama', hide100: 'Seratus kali tenang', hide1000: 'Scroll terkalahkan',
      ghost1: 'Tak terlihat', ghost50: 'Penyamar', ghost500: 'Hantu',
      save1: 'Penyimpan', save25: 'Kolektor', save250: 'Arsiparis',
      streak3: 'Sedang panas', streak7: 'Seminggu penuh', streak30: 'Sebulan kuat',
      allModes: 'Tenaga penuh', underLimit: 'Dalam batas', lessWeek: 'Minggu lebih baik',
    },
    hints: {
      hide1: 'Sembunyikan gangguan pertamamu', hideN: 'Sembunyikan {n} gangguan',
      ghost1: 'Blokir “Dilihat” pertamamu', ghostN: 'Blokir {n} “Dilihat”',
      save1: 'Simpan foto atau video pertamamu', saveN: 'Simpan {n} file',
      streakN: 'Pakai IGFocus {n} hari berturut-turut', allModes: 'Aktifkan keempat mode',
      underLimit: 'Akhiri satu hari dalam batasmu', lessWeek: 'Habiskan lebih sedikit waktu dari minggu sebelumnya',
    },
  },
  zh: {
    titles: {
      hide1: '首次拦截', hide100: '百次清静', hide1000: '告别无限滑动',
      ghost1: '隐身', ghost50: '潜行者', ghost500: '幽灵',
      save1: '收藏新手', save25: '收藏家', save250: '档案馆长',
      streak3: '渐入佳境', streak7: '整整一周', streak30: '坚持一个月',
      allModes: '全力开启', underLimit: '守住底线', lessWeek: '更好的一周',
    },
    hints: {
      hide1: '隐藏第一个干扰', hideN: '隐藏 {n} 个干扰',
      ghost1: '拦截第一次“已读”', ghostN: '拦截 {n} 次“已读”',
      save1: '保存第一张照片或视频', saveN: '保存 {n} 个文件',
      streakN: '连续 {n} 天使用 IGFocus', allModes: '开启全部四种模式',
      underLimit: '有一天控制在限额内', lessWeek: '比上一周花的时间更少',
    },
  },
};

const HINT_OF: Record<AchievementId, HintKey> = {
  hide1: 'hide1',
  hide100: 'hideN',
  hide1000: 'hideN',
  ghost1: 'ghost1',
  ghost50: 'ghostN',
  ghost500: 'ghostN',
  save1: 'save1',
  save25: 'saveN',
  save250: 'saveN',
  streak3: 'streakN',
  streak7: 'streakN',
  streak30: 'streakN',
  allModes: 'allModes',
  underLimit: 'underLimit',
  lessWeek: 'lessWeek',
};

export const ACHIEVEMENT_LANGS = Object.keys(COPY) as LangCode[];

export function achievementTitle(lang: LangCode, id: AchievementId): string {
  return (COPY[lang] ?? COPY.en).titles[id] ?? COPY.en.titles[id];
}

export function achievementHint(lang: LangCode, id: AchievementId): string {
  const copy = COPY[lang] ?? COPY.en;
  const goal = ACHIEVEMENT_BY_ID[id].goal;
  let number = String(goal);
  try {
    number = new Intl.NumberFormat(lang).format(goal);
  } catch {
  }
  return (copy.hints[HINT_OF[id]] ?? COPY.en.hints[HINT_OF[id]]).replaceAll('{n}', number);
}
