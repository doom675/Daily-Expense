export interface HadithItem {
  id: number;
  text: string;
  reference: string;
}

/**
 * 20 verified Urdu Hadith translations from Sahih al-Bukhari and Sahih Muslim,
 * sourced from trusted Urdu Hadith references (IslamicUrduBooks, HadeethEnc,
 * Hamariweb, Tohed, Mohaddis, and Sunnah.com).
 */
export const HADITH_LIST: readonly HadithItem[] = [
  {
    id: 1,
    text: 'بے شک تمام اعمال کا دارومدار نیتوں پر ہے۔',
    reference: 'صحیح البخاری: 1',
  },
  {
    id: 2,
    text: 'تم میں سے کوئی شخص اس وقت تک (کامل) مومن نہیں ہو سکتا، جب تک وہ اپنے بھائی (مسلمان) کے لیے وہی کچھ نہ چاہے جو اپنے لیے چاہتا ہے۔',
    reference: 'صحیح البخاری: 13',
  },
  {
    id: 3,
    text: 'جو شخص اللہ اور آخرت کے دن پر ایمان رکھتا ہے، اسے چاہیے کہ بھلی بات کہے یا خاموش رہے۔',
    reference: 'صحیح البخاری: 6018',
  },
  {
    id: 4,
    text: 'طاقتور وہ نہیں جو کسی کو پچھاڑ دیتا ہو، بلکہ طاقتور وہ ہے جو غصہ کے وقت اپنے آپ پر قابو رکھے۔',
    reference: 'صحیح البخاری: 6114',
  },
  {
    id: 5,
    text: 'صدقے نے مال میں کبھی کوئی کمی نہیں کی۔',
    reference: 'صحیح مسلم: 2588',
  },
  {
    id: 6,
    text: 'اوپر والا ہاتھ نیچے والے ہاتھ سے بہتر ہے۔',
    reference: 'صحیح البخاری: 1429',
  },
  {
    id: 7,
    text: 'تم میں سے بہتر وہ ہے جو خود قرآن سیکھے اور دوسروں کو سکھائے۔',
    reference: 'صحیح البخاری: 5027',
  },
  {
    id: 8,
    text: 'دو نعمتیں ایسی ہیں کہ اکثر لوگ ان میں گھاٹے میں رہتے ہیں: ایک صحت اور دوسری فراغت۔',
    reference: 'صحیح البخاری: 6412',
  },
  {
    id: 9,
    text: 'تم میں سب سے بہتر وہ شخص ہے جس کے اخلاق سب سے اچھے ہوں۔',
    reference: 'صحیح البخاری: 6035',
  },
  {
    id: 10,
    text: 'جس شخص کو یہ بات پسند ہو کہ اس کے رزق میں کشادگی کی جائے اور اس کی عمر دراز کی جائے، تو اسے چاہیے کہ وہ صلہ رحمی کرے۔',
    reference: 'صحیح البخاری: 5985',
  },
  {
    id: 11,
    text: 'اپنے سے نیچے والوں کو دیکھو اور اپنے سے اوپر والوں کو مت دیکھو، کیونکہ یہ اس بات کے زیادہ لائق ہے کہ تم اللہ کی نعمت کو حقیر نہ سمجھو۔',
    reference: 'صحیح مسلم: 2963',
  },
  {
    id: 12,
    text: 'مومن کا معاملہ بھی عجیب ہے، اس کا ہر معاملہ اس کے لیے بھلائی کا ہے۔ اگر اسے خوشی ملتی ہے تو شکر کرتا ہے تو یہ اس کے لیے بہتر ہوتا ہے، اور اگر کوئی تکلیف پہنچتی ہے تو صبر کرتا ہے تو یہ بھی اس کے لیے بہتر ہوتا ہے۔',
    reference: 'صحیح مسلم: 2999',
  },
  {
    id: 13,
    text: 'اللہ تعالیٰ کے نزدیک سب سے پسندیدہ عمل وہ ہے جس پر ہمیشگی کی جائے، خواہ وہ کم ہی کیوں نہ ہو۔',
    reference: 'صحیح البخاری: 6464',
  },
  {
    id: 14,
    text: 'پاکیزگی نصف ایمان ہے۔',
    reference: 'صحیح مسلم: 223',
  },
  {
    id: 15,
    text: 'اچھی بات منہ سے نکالنا بھی ایک صدقہ ہے۔',
    reference: 'صحیح البخاری: 2989',
  },
  {
    id: 16,
    text: 'کسی شخص نے اپنے ہاتھ کی کمائی سے زیادہ بہتر کھانا کبھی نہیں کھایا۔',
    reference: 'صحیح البخاری: 2072',
  },
  {
    id: 17,
    text: 'تونگری سامان کی کثرت سے نہیں ہوتی، بلکہ حقیقی تونگری تو دل کی غنا (بے نیازی اور قناعت) ہے۔',
    reference: 'صحیح البخاری: 6446',
  },
  {
    id: 18,
    text: 'بلاشبہ سچ آدمی کو نیکی کی طرف بلاتا ہے اور نیکی جنت کی طرف لے جاتی ہے۔',
    reference: 'صحیح البخاری: 6094',
  },
  {
    id: 19,
    text: 'بے شک اللہ تعالیٰ تمہاری صورتوں اور تمہارے مالوں کی طرف نہیں دیکھتا، لیکن وہ تمہارے دلوں اور اعمال کی طرف دیکھتا ہے۔',
    reference: 'صحیح مسلم: 2564',
  },
  {
    id: 20,
    text: 'جو (دوسروں پر) رحم نہیں کرتا، اس پر رحم نہیں کیا جاتا۔',
    reference: 'صحیح البخاری: 6013',
  },
];

const LAST_HADITH_INDEX_KEY = 'daily_expense_last_hadith_index';

/**
 * Returns the next Hadith in sequence every time the app opens,
 * persisting the last shown index in localStorage so all 20 rotate
 * without repeating back-to-back.
 */
export function getNextHadith(): HadithItem {
  let prevIndex = -1;
  try {
    const raw = window.localStorage.getItem(LAST_HADITH_INDEX_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < HADITH_LIST.length) {
        prevIndex = parsed;
      }
    }
  } catch {
    // Fallback if localStorage is unavailable
    prevIndex = Math.floor(Math.random() * HADITH_LIST.length);
  }

  const nextIndex = (prevIndex + 1) % HADITH_LIST.length;
  try {
    window.localStorage.setItem(LAST_HADITH_INDEX_KEY, String(nextIndex));
  } catch {
    // Ignore storage write errors
  }
  return HADITH_LIST[nextIndex];
}

/**
 * Returns one Hadith deterministically rotated daily using Asia/Karachi YYYY-MM-DD.
 */
export function getDailyHadith(karachiDateStr: string): HadithItem {
  const [y, m, d] = karachiDateStr.split('-').map(Number);
  const utcDay = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const index = ((utcDay % HADITH_LIST.length) + HADITH_LIST.length) % HADITH_LIST.length;
  return HADITH_LIST[index];
}
