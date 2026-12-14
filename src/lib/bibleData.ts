import type { BibleTranslation } from '../types';

export interface CanonicalBook {
  number: number;
  name: string;
  osis: string;
  usfm: string;
  testament: 'OT' | 'NT';
  aliases: string[];
}

export const CANONICAL_BOOKS: CanonicalBook[] = [
  { number: 1, name: 'Genesis', osis: 'Gen', usfm: 'GEN', testament: 'OT', aliases: ['gen', 'ge', 'gn', 'genesis'] },
  { number: 2, name: 'Exodus', osis: 'Exod', usfm: 'EXO', testament: 'OT', aliases: ['exod', 'exo', 'ex', 'exodus'] },
  { number: 3, name: 'Leviticus', osis: 'Lev', usfm: 'LEV', testament: 'OT', aliases: ['lev', 'le', 'lv', 'leviticus'] },
  { number: 4, name: 'Numbers', osis: 'Num', usfm: 'NUM', testament: 'OT', aliases: ['num', 'nu', 'nm', 'nb', 'numbers'] },
  { number: 5, name: 'Deuteronomy', osis: 'Deut', usfm: 'DEU', testament: 'OT', aliases: ['deut', 'deu', 'dt', 'deuteronomy'] },
  { number: 6, name: 'Joshua', osis: 'Josh', usfm: 'JOS', testament: 'OT', aliases: ['josh', 'jos', 'jsh', 'joshua'] },
  { number: 7, name: 'Judges', osis: 'Judg', usfm: 'JDG', testament: 'OT', aliases: ['judg', 'jdg', 'jg', 'judges'] },
  { number: 8, name: 'Ruth', osis: 'Ruth', usfm: 'RUT', testament: 'OT', aliases: ['ruth', 'rut', 'rth'] },
  { number: 9, name: '1 Samuel', osis: '1Sam', usfm: '1SA', testament: 'OT', aliases: ['1sam', '1sa', '1 sam', '1 samuel', 'i samuel', 'i sam'] },
  { number: 10, name: '2 Samuel', osis: '2Sam', usfm: '2SA', testament: 'OT', aliases: ['2sam', '2sa', '2 sam', '2 samuel', 'ii samuel', 'ii sam'] },
  { number: 11, name: '1 Kings', osis: '1Kgs', usfm: '1KI', testament: 'OT', aliases: ['1kgs', '1ki', '1 kings', '1 kgs', 'i kings'] },
  { number: 12, name: '2 Kings', osis: '2Kgs', usfm: '2KI', testament: 'OT', aliases: ['2kgs', '2ki', '2 kings', '2 kgs', 'ii kings'] },
  { number: 13, name: '1 Chronicles', osis: '1Chr', usfm: '1CH', testament: 'OT', aliases: ['1chr', '1ch', '1 chr', '1 chronicles'] },
  { number: 14, name: '2 Chronicles', osis: '2Chr', usfm: '2CH', testament: 'OT', aliases: ['2chr', '2ch', '2 chr', '2 chronicles'] },
  { number: 15, name: 'Ezra', osis: 'Ezra', usfm: 'EZR', testament: 'OT', aliases: ['ezra', 'ezr'] },
  { number: 16, name: 'Nehemiah', osis: 'Neh', usfm: 'NEH', testament: 'OT', aliases: ['neh', 'ne', 'nehemiah'] },
  { number: 17, name: 'Esther', osis: 'Esth', usfm: 'EST', testament: 'OT', aliases: ['esth', 'est', 'esther'] },
  { number: 18, name: 'Job', osis: 'Job', usfm: 'JOB', testament: 'OT', aliases: ['job', 'jb'] },
  { number: 19, name: 'Psalms', osis: 'Ps', usfm: 'PSA', testament: 'OT', aliases: ['ps', 'psa', 'psm', 'psalm', 'psalms'] },
  { number: 20, name: 'Proverbs', osis: 'Prov', usfm: 'PRO', testament: 'OT', aliases: ['prov', 'pro', 'prv', 'pr', 'proverbs'] },
  { number: 21, name: 'Ecclesiastes', osis: 'Eccl', usfm: 'ECC', testament: 'OT', aliases: ['eccl', 'ecc', 'ec', 'qoh', 'ecclesiastes'] },
  { number: 22, name: 'Song of Solomon', osis: 'Song', usfm: 'SNG', testament: 'OT', aliases: ['song', 'sng', 'sos', 'cant', 'song of solomon', 'song of songs'] },
  { number: 23, name: 'Isaiah', osis: 'Isa', usfm: 'ISA', testament: 'OT', aliases: ['isa', 'is', 'isaiah'] },
  { number: 24, name: 'Jeremiah', osis: 'Jer', usfm: 'JER', testament: 'OT', aliases: ['jer', 'je', 'jr', 'jeremiah'] },
  { number: 25, name: 'Lamentations', osis: 'Lam', usfm: 'LAM', testament: 'OT', aliases: ['lam', 'la', 'lamentations'] },
  { number: 26, name: 'Ezekiel', osis: 'Ezek', usfm: 'EZK', testament: 'OT', aliases: ['ezek', 'ezk', 'eze', 'ezekiel'] },
  { number: 27, name: 'Daniel', osis: 'Dan', usfm: 'DAN', testament: 'OT', aliases: ['dan', 'da', 'dn', 'daniel'] },
  { number: 28, name: 'Hosea', osis: 'Hos', usfm: 'HOS', testament: 'OT', aliases: ['hos', 'ho', 'hosea'] },
  { number: 29, name: 'Joel', osis: 'Joel', usfm: 'JOL', testament: 'OT', aliases: ['joel', 'jol', 'jl'] },
  { number: 30, name: 'Amos', osis: 'Amos', usfm: 'AMO', testament: 'OT', aliases: ['amos', 'amo', 'am'] },
  { number: 31, name: 'Obadiah', osis: 'Obad', usfm: 'OBA', testament: 'OT', aliases: ['obad', 'oba', 'ob', 'obadiah'] },
  { number: 32, name: 'Jonah', osis: 'Jonah', usfm: 'JON', testament: 'OT', aliases: ['jonah', 'jon', 'jnh'] },
  { number: 33, name: 'Micah', osis: 'Mic', usfm: 'MIC', testament: 'OT', aliases: ['mic', 'mi', 'micah'] },
  { number: 34, name: 'Nahum', osis: 'Nah', usfm: 'NAM', testament: 'OT', aliases: ['nah', 'nam', 'na', 'nahum'] },
  { number: 35, name: 'Habakkuk', osis: 'Hab', usfm: 'HAB', testament: 'OT', aliases: ['hab', 'hb', 'habakkuk'] },
  { number: 36, name: 'Zephaniah', osis: 'Zeph', usfm: 'ZEP', testament: 'OT', aliases: ['zeph', 'zep', 'zp', 'zephaniah'] },
  { number: 37, name: 'Haggai', osis: 'Hag', usfm: 'HAG', testament: 'OT', aliases: ['hag', 'hg', 'haggai'] },
  { number: 38, name: 'Zechariah', osis: 'Zech', usfm: 'ZEC', testament: 'OT', aliases: ['zech', 'zec', 'zc', 'zechariah'] },
  { number: 39, name: 'Malachi', osis: 'Mal', usfm: 'MAL', testament: 'OT', aliases: ['mal', 'ml', 'malachi'] },
  { number: 40, name: 'Matthew', osis: 'Matt', usfm: 'MAT', testament: 'NT', aliases: ['matt', 'mat', 'mt', 'matthew'] },
  { number: 41, name: 'Mark', osis: 'Mark', usfm: 'MRK', testament: 'NT', aliases: ['mark', 'mrk', 'mk', 'mr'] },
  { number: 42, name: 'Luke', osis: 'Luke', usfm: 'LUK', testament: 'NT', aliases: ['luke', 'luk', 'lk'] },
  { number: 43, name: 'John', osis: 'John', usfm: 'JHN', testament: 'NT', aliases: ['john', 'jhn', 'jn', 'joh'] },
  { number: 44, name: 'Acts', osis: 'Acts', usfm: 'ACT', testament: 'NT', aliases: ['acts', 'act', 'ac'] },
  { number: 45, name: 'Romans', osis: 'Rom', usfm: 'ROM', testament: 'NT', aliases: ['rom', 'ro', 'rm', 'romans'] },
  { number: 46, name: '1 Corinthians', osis: '1Cor', usfm: '1CO', testament: 'NT', aliases: ['1cor', '1co', '1 cor', '1 corinthians', 'i corinthians'] },
  { number: 47, name: '2 Corinthians', osis: '2Cor', usfm: '2CO', testament: 'NT', aliases: ['2cor', '2co', '2 cor', '2 corinthians', 'ii corinthians'] },
  { number: 48, name: 'Galatians', osis: 'Gal', usfm: 'GAL', testament: 'NT', aliases: ['gal', 'ga', 'galatians'] },
  { number: 49, name: 'Ephesians', osis: 'Eph', usfm: 'EPH', testament: 'NT', aliases: ['eph', 'ep', 'ephesians'] },
  { number: 50, name: 'Philippians', osis: 'Phil', usfm: 'PHP', testament: 'NT', aliases: ['phil', 'php', 'pp', 'philippians'] },
  { number: 51, name: 'Colossians', osis: 'Col', usfm: 'COL', testament: 'NT', aliases: ['col', 'co', 'colossians'] },
  { number: 52, name: '1 Thessalonians', osis: '1Thess', usfm: '1TH', testament: 'NT', aliases: ['1thess', '1th', '1 thess', '1 thessalonians'] },
  { number: 53, name: '2 Thessalonians', osis: '2Thess', usfm: '2TH', testament: 'NT', aliases: ['2thess', '2th', '2 thess', '2 thessalonians'] },
  { number: 54, name: '1 Timothy', osis: '1Tim', usfm: '1TI', testament: 'NT', aliases: ['1tim', '1ti', '1 tim', '1 timothy'] },
  { number: 55, name: '2 Timothy', osis: '2Tim', usfm: '2TI', testament: 'NT', aliases: ['2tim', '2ti', '2 tim', '2 timothy'] },
  { number: 56, name: 'Titus', osis: 'Titus', usfm: 'TIT', testament: 'NT', aliases: ['titus', 'tit', 'ti'] },
  { number: 57, name: 'Philemon', osis: 'Phlm', usfm: 'PHM', testament: 'NT', aliases: ['phlm', 'phm', 'philemon'] },
  { number: 58, name: 'Hebrews', osis: 'Heb', usfm: 'HEB', testament: 'NT', aliases: ['heb', 'he', 'hebrews'] },
  { number: 59, name: 'James', osis: 'Jas', usfm: 'JAS', testament: 'NT', aliases: ['jas', 'jm', 'jam', 'james'] },
  { number: 60, name: '1 Peter', osis: '1Pet', usfm: '1PE', testament: 'NT', aliases: ['1pet', '1pe', '1 pet', '1 peter'] },
  { number: 61, name: '2 Peter', osis: '2Pet', usfm: '2PE', testament: 'NT', aliases: ['2pet', '2pe', '2 pet', '2 peter'] },
  { number: 62, name: '1 John', osis: '1John', usfm: '1JN', testament: 'NT', aliases: ['1john', '1jn', '1 john', '1 jn'] },
  { number: 63, name: '2 John', osis: '2John', usfm: '2JN', testament: 'NT', aliases: ['2john', '2jn', '2 john', '2 jn'] },
  { number: 64, name: '3 John', osis: '3John', usfm: '3JN', testament: 'NT', aliases: ['3john', '3jn', '3 john', '3 jn'] },
  { number: 65, name: 'Jude', osis: 'Jude', usfm: 'JUD', testament: 'NT', aliases: ['jude', 'jud'] },
  { number: 66, name: 'Revelation', osis: 'Rev', usfm: 'REV', testament: 'NT', aliases: ['rev', 're', 'apoc', 'revelation', 'revelations'] },
];

const ALIAS_MAP = new Map<string, string>();
for (const b of CANONICAL_BOOKS) {
  ALIAS_MAP.set(b.name.toLowerCase(), b.name);
  ALIAS_MAP.set(b.osis.toLowerCase(), b.name);
  ALIAS_MAP.set(b.usfm.toLowerCase(), b.name);
  ALIAS_MAP.set(String(b.number), b.name);
  for (const a of b.aliases) {
    ALIAS_MAP.set(a.toLowerCase(), b.name);
  }
}

export function resolveBookName(raw: string | number): string {
  if (typeof raw === 'number') {
    const found = CANONICAL_BOOKS.find((b) => b.number === raw);
    return found ? found.name : `Book ${raw}`;
  }
  const cleaned = raw.trim().replace(/\.$/, '').replace(/\s+/g, ' ');
  const key = cleaned.toLowerCase();
  const direct = ALIAS_MAP.get(key) || ALIAS_MAP.get(key.replace(/\s+/g, ''));
  if (direct) return direct;
  const num = Number(cleaned);
  if (Number.isInteger(num) && num >= 1 && num <= 66) {
    return CANONICAL_BOOKS[num - 1].name;
  }
  return cleaned || 'Unknown';
}

// Official 66 canonical Runyoro-Rutooro book names (Ekitabu Ekirukwera · BRR64 / BRR2008)
export const RUNYORO_RUTOORO_BOOKS: Array<{
  number: number;
  nyo: string;
  english: string;
  testament: 'OT' | 'NT';
}> = [
  { number: 1, nyo: 'Okubanza', english: 'Genesis', testament: 'OT' },
  { number: 2, nyo: 'Okuruga', english: 'Exodus', testament: 'OT' },
  { number: 3, nyo: 'Ebyabaleevi', english: 'Leviticus', testament: 'OT' },
  { number: 4, nyo: 'Okubara', english: 'Numbers', testament: 'OT' },
  { number: 5, nyo: "Eky'ebiragiro", english: 'Deuteronomy', testament: 'OT' },
  { number: 6, nyo: 'Yosuha', english: 'Joshua', testament: 'OT' },
  { number: 7, nyo: 'Abaramuzi', english: 'Judges', testament: 'OT' },
  { number: 8, nyo: 'Ruusi', english: 'Ruth', testament: 'OT' },
  { number: 9, nyo: '1 Samuiri', english: '1 Samuel', testament: 'OT' },
  { number: 10, nyo: '2 Samuiri', english: '2 Samuel', testament: 'OT' },
  { number: 11, nyo: '1 Abakama', english: '1 Kings', testament: 'OT' },
  { number: 12, nyo: '2 Abakama', english: '2 Kings', testament: 'OT' },
  { number: 13, nyo: "1 Eby'omubusinge", english: '1 Chronicles', testament: 'OT' },
  { number: 14, nyo: "2 Eby'omubusinge", english: '2 Chronicles', testament: 'OT' },
  { number: 15, nyo: 'Ezera', english: 'Ezra', testament: 'OT' },
  { number: 16, nyo: 'Nehemiya', english: 'Nehemiah', testament: 'OT' },
  { number: 17, nyo: 'Esiteri', english: 'Esther', testament: 'OT' },
  { number: 18, nyo: 'Yobu', english: 'Job', testament: 'OT' },
  { number: 19, nyo: 'Zabuli', english: 'Psalms', testament: 'OT' },
  { number: 20, nyo: 'Enfumo', english: 'Proverbs', testament: 'OT' },
  { number: 21, nyo: 'Omugambizi', english: 'Ecclesiastes', testament: 'OT' },
  { number: 22, nyo: 'Ekizina kya Sulemani', english: 'Song of Solomon', testament: 'OT' },
  { number: 23, nyo: 'Isaaya', english: 'Isaiah', testament: 'OT' },
  { number: 24, nyo: 'Yeremiya', english: 'Jeremiah', testament: 'OT' },
  { number: 25, nyo: 'Okutongana', english: 'Lamentations', testament: 'OT' },
  { number: 26, nyo: 'Ezekyeri', english: 'Ezekiel', testament: 'OT' },
  { number: 27, nyo: 'Danieri', english: 'Daniel', testament: 'OT' },
  { number: 28, nyo: 'Hoseya', english: 'Hosea', testament: 'OT' },
  { number: 29, nyo: 'Yoeri', english: 'Joel', testament: 'OT' },
  { number: 30, nyo: 'Amosi', english: 'Amos', testament: 'OT' },
  { number: 31, nyo: 'Obadiya', english: 'Obadiah', testament: 'OT' },
  { number: 32, nyo: 'Yona', english: 'Jonah', testament: 'OT' },
  { number: 33, nyo: 'Mika', english: 'Micah', testament: 'OT' },
  { number: 34, nyo: 'Nahumu', english: 'Nahum', testament: 'OT' },
  { number: 35, nyo: 'Habakuki', english: 'Habakkuk', testament: 'OT' },
  { number: 36, nyo: 'Zefaniya', english: 'Zephaniah', testament: 'OT' },
  { number: 37, nyo: 'Hagai', english: 'Haggai', testament: 'OT' },
  { number: 38, nyo: 'Zekariya', english: 'Zechariah', testament: 'OT' },
  { number: 39, nyo: 'Malaki', english: 'Malachi', testament: 'OT' },
  { number: 40, nyo: 'Matayo', english: 'Matthew', testament: 'NT' },
  { number: 41, nyo: 'Marako', english: 'Mark', testament: 'NT' },
  { number: 42, nyo: 'Luka', english: 'Luke', testament: 'NT' },
  { number: 43, nyo: 'Yohana', english: 'John', testament: 'NT' },
  { number: 44, nyo: "Engeso z'Abakwenda", english: 'Acts', testament: 'NT' },
  { number: 45, nyo: 'Abarooma', english: 'Romans', testament: 'NT' },
  { number: 46, nyo: '1 Abakolinso', english: '1 Corinthians', testament: 'NT' },
  { number: 47, nyo: '2 Abakolinso', english: '2 Corinthians', testament: 'NT' },
  { number: 48, nyo: 'Abagalatiya', english: 'Galatians', testament: 'NT' },
  { number: 49, nyo: 'Abefeso', english: 'Ephesians', testament: 'NT' },
  { number: 50, nyo: 'Abafilipi', english: 'Philippians', testament: 'NT' },
  { number: 51, nyo: 'Abakolosai', english: 'Colossians', testament: 'NT' },
  { number: 52, nyo: '1 Abasesalonika', english: '1 Thessalonians', testament: 'NT' },
  { number: 53, nyo: '2 Abasesalonika', english: '2 Thessalonians', testament: 'NT' },
  { number: 54, nyo: '1 Timoseo', english: '1 Timothy', testament: 'NT' },
  { number: 55, nyo: '2 Timoseo', english: '2 Timothy', testament: 'NT' },
  { number: 56, nyo: 'Tito', english: 'Titus', testament: 'NT' },
  { number: 57, nyo: 'Filemoni', english: 'Philemon', testament: 'NT' },
  { number: 58, nyo: 'Abaheburaniya', english: 'Hebrews', testament: 'NT' },
  { number: 59, nyo: 'Yakobo', english: 'James', testament: 'NT' },
  { number: 60, nyo: '1 Petero', english: '1 Peter', testament: 'NT' },
  { number: 61, nyo: '2 Petero', english: '2 Peter', testament: 'NT' },
  { number: 62, nyo: '1 Yohana', english: '1 John', testament: 'NT' },
  { number: 63, nyo: '2 Yohana', english: '2 John', testament: 'NT' },
  { number: 64, nyo: '3 Yohana', english: '3 John', testament: 'NT' },
  { number: 65, nyo: 'Yuda', english: 'Jude', testament: 'NT' },
  { number: 66, nyo: 'Okusukuurwa', english: 'Revelation', testament: 'NT' },
];

// Official MyBible (.SQLite3) book_number -> canonical book number (1..66) or deuterocanonical name
export const MYBIBLE_BOOK_MAP: Record<number, number | string> = {
  10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 80: 8, 90: 9, 100: 10,
  110: 11, 120: 12, 130: 13, 140: 14, 150: 15, 160: 16,
  165: '2 Esdras', 170: 'Tobit', 180: 'Judith', 190: 17, 192: 'Esther (Greek)',
  200: '1 Maccabees', 210: '2 Maccabees', 220: 18, 230: 19, 232: 'Psalm 151',
  240: 20, 250: 21, 260: 22, 270: 'Wisdom', 280: 'Sirach',
  290: 23, 300: 24, 310: 25, 315: 'Letter of Jeremiah', 320: 'Baruch',
  325: 'Song of the Three', 330: 26, 340: 27, 345: 'Susanna', 346: 'Bel and the Dragon',
  350: 28, 360: 29, 370: 30, 380: 31, 390: 32, 400: 33, 410: 34,
  420: 35, 430: 36, 440: 37, 450: 38, 460: 39,
  462: '1 Maccabees', 464: '2 Maccabees', 466: '3 Maccabees', 468: '4 Maccabees',
  470: 40, 480: 41, 490: 42, 500: 43, 510: 44, 520: 45, 530: 46, 540: 47,
  550: 48, 560: 49, 570: 50, 580: 51, 590: 52, 600: 53, 610: 54, 620: 55,
  630: 56, 640: 57, 650: 58, 660: 59, 670: 60, 680: 61, 690: 62, 700: 63,
  710: 64, 720: 65, 730: 66, 790: 'Prayer of Manasseh',
};

// Canonical book rank (1..66, plus 67+ deuterocanonical for BRR2008 / NYOD'08)
// for Runyoro-Rutooro (nyo/ttj — Ekitabu Ekirukwera), plus neighboring Ugandan / East African
// translations (Runyankore-Rukiga, Luganda, Swahili) so imported or downloaded local-language
// Bibles sort cleanly, pair in Dual-Language Split mode, & support OT/NT tabs
// WITHOUT overwriting their authentic native book names into English.
const REGIONAL_BOOK_RANK_LIST: Array<[number, string[]]> = [
  [1, ['okubanza', 'ekitabo ekyokubanza', 'okutandika', 'olubereberye', 'mwanzo']],
  [2, ['okuruga', 'okuva', 'kutoka']],
  [3, ['ebyabaleevi', 'ebyabalevi', 'abalevi', 'abaleevi', 'eleevi', 'mambo ya walawi', 'walawi']],
  [4, ['okubara', 'okubala', 'hesabu']],
  [5, ['ekyebiragiro', 'eky’ebiragiro', 'eky ebiragiro', 'ebiragiro', 'ekyokubirya', 'kumbukumbu la torati', 'kumbukumbu']],
  [6, ['yosuha', 'yoshua', 'yoswa', 'yosuwa']],
  [7, ['abaramuzi', 'abacwi bemisango', 'abacwi b’emisango', 'abalamuzi', 'waamuzi']],
  [8, ['ruusi', 'rusi', 'ruuti', 'ruti', 'ruthi', 'ruthu']],
  [9, ['1 samuiri', '1 samwiri', '1 samueli', '1 samweli']],
  [10, ['2 samuiri', '2 samwiri', '2 samueli', '2 samweli']],
  [11, ['1 abakama', '1 bagabe', '1 abagabe', '1 bassekabaka', '1 wafalme']],
  [12, ['2 abakama', '2 bagabe', '2 abagabe', '2 bassekabaka', '2 wafalme']],
  [13, ['1 ebyomubusinge', '1 eby’omubusinge', '1 ebyafaayo', '1 eby’omu businge', '1 ebyomubusingye', '1 ebyomubyomubusinge', '1 mambo ya nyakati']],
  [14, ['2 ebyomubusinge', '2 eby’omubusinge', '2 ebyafaayo', '2 eby’omu businge', '2 ebyomubusingye', '2 mambo ya nyakati']],
  [15, ['ezera', 'ezira']],
  [16, ['nehemiya', 'nekemiya']],
  [17, ['esiteri', 'esita', 'esta']],
  [18, ['yobu', 'yobo', 'ayubu']],
  [19, ['zabuli', 'zaabuli', 'zaaburi', 'zabbuli', 'ezabuli']],
  [20, ['enfumo', 'engero', 'mithali']],
  [21, ['omugambizi', 'omubuulizi', 'omubuurizi', 'mhubiri']],
  [22, ['ekizina kya sulemani', 'ekizina kya solomoni', 'ekyeshongoro kya sulemaani', 'oluyimba lwa sulemaani', 'wimbo ulio bora']],
  [23, ['isaaya', 'isaya', 'yisaya', 'isaiya']],
  [24, ['yeremiya', 'yeremia']],
  [25, ['okutongana', 'okukungubaga', 'okutonzya', 'okucura', 'maombolezo']],
  [26, ['ezekyeri', 'ezekieri', 'ezekiyeri', 'ezekieli']],
  [27, ['danieri', 'danyeri', 'daniyeri', 'danieli']],
  [28, ['hoseya', 'koseya', 'hosea']],
  [29, ['yoeri', 'yoweri', 'yoeli']],
  [30, ['amosi', 'amoosi']],
  [31, ['obadiya', 'obadia']],
  [32, ['yona', 'yoona']],
  [33, ['mika', 'miika']],
  [34, ['nahumu', 'nakumu']],
  [35, ['habakuki', 'kabakuki']],
  [36, ['zefaniya', 'zefania']],
  [37, ['hagai', 'kagai']],
  [38, ['zekariya', 'zekaria']],
  [39, ['malaki', 'malaaki']],
  [40, ['matayo', 'matayo omurukwera', 'mathayo']],
  [41, ['marako', 'mariko', 'marko']],
  [42, ['luka']],
  [43, ['yohana', 'yohaana', 'yokaana']],
  [44, ['engeso zabakwenda', 'engeso z’abakwenda', 'engeso z abakwenda', 'ebyakozirwe entumwa', 'ebikolwa byabatume', 'ebikolwa by’abatume', 'matendo ya mitume', 'matendo']],
  [45, ['abarooma', 'abaroma', 'abaruuma', 'abaruumi', 'warumi']],
  [46, ['1 abakolinso', '1 abakorinso', '1 abakorinto', '1 wakorintho']],
  [47, ['2 abakolinso', '2 abakorinso', '2 abakorinto', '2 wakorintho']],
  [48, ['abagalatiya', 'abagaratiya', 'wagalatia']],
  [49, ['abefeso', 'abaefeso', 'waefeso']],
  [50, ['abafilipi', 'abafiripi', 'wafilipi']],
  [51, ['abakolosai', 'abakorosai', 'wakolosai']],
  [52, ['1 abasesalonika', '1 abasessalonika', '1 abasesaronika', '1 wathesalonike']],
  [53, ['2 abasesalonika', '2 abasessalonika', '2 abasesaronika', '2 wathesalonike']],
  [54, ['1 timoseo', '1 timosewo', '1 timotheo']],
  [55, ['2 timoseo', '2 timosewo', '2 timotheo']],
  [56, ['tito', 'titu']],
  [57, ['filemoni', 'firemoni']],
  [58, ['abaheburaniya', 'abaheburaayo', 'abahebbulaniya', 'waebrania']],
  [59, ['yakobo']],
  [60, ['1 petero', '1 petro']],
  [61, ['2 petero', '2 petro']],
  [62, ['1 yohana', '1 yohaana', '1 yokaana']],
  [63, ['2 yohana', '2 yohaana', '2 yokaana']],
  [64, ['3 yohana', '3 yohaana', '3 yokaana']],
  [65, ['yuda']],
  [66, ['okusukuurwa', 'okushuuruurirwa', 'okubikkulirwa', 'ufunuo wa yohana', 'ufunuo']],
  // Deuterocanonical / Apocrypha books (BRR2008 / NYOD'08)
  [67, ['tobit', 'tobiti']],
  [68, ['judith', 'yudisi', 'yuditi']],
  [69, ['wisdom', 'amagezi', 'ekitabu kyamagezi', 'ekitabo kyamagezi']],
  [70, ['sirach', 'siraka', 'yosuha mwene siraka', 'ecclesiasticus']],
  [71, ['baruch', 'baruki']],
  [72, ['1 maccabees', '1 abamakabayo', '1 makabayo']],
  [73, ['2 maccabees', '2 abamakabayo', '2 makabayo']],
];

const REGIONAL_RANK_MAP = new Map<string, number>();
function normalizeBookKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
for (const [num, labels] of REGIONAL_BOOK_RANK_LIST) {
  for (const label of labels) {
    REGIONAL_RANK_MAP.set(normalizeBookKey(label), num - 1);
  }
}

export function getCanonicalBookIndex(name: string): number {
  const trimmed = name.trim();
  if (!trimmed) return -1;
  const direct = CANONICAL_BOOKS.findIndex(
    (b) => b.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (direct >= 0) return direct;
  const aliasResolved = ALIAS_MAP.get(trimmed.toLowerCase().replace(/\.$/, ''));
  if (aliasResolved) {
    return CANONICAL_BOOKS.findIndex((b) => b.name === aliasResolved);
  }
  const reg = REGIONAL_RANK_MAP.get(normalizeBookKey(trimmed));
  if (typeof reg === 'number') return reg;
  return -1;
}

export function getBookTestament(name: string): 'OT' | 'NT' | null {
  const idx = getCanonicalBookIndex(name);
  if (idx < 0) return null;
  if (idx < 39) return 'OT';
  if (idx < 66) return 'NT';
  return 'OT'; // Deuterocanonical grouped under OT tab
}

export function sortBookNames(names: string[]): string[] {
  return [...names].sort((a, b) => {
    const ia = getCanonicalBookIndex(a);
    const ib = getCanonicalBookIndex(b);
    const ra = ia >= 0 ? ia : 999;
    const rb = ib >= 0 ? ib : 999;
    if (ra !== rb) return ra - rb;
    return 0;
  });
}

/**
 * Find the matching book key inside another Bible translation using canonical index
 * so Dual-Language Split mode pairs e.g. "Yohana 3:16" (Runyoro-Rutooro) with "John 3:16" (KJV).
 */
export function findMatchingBookKey(
  books: Record<string, Record<number, Record<number, string>>> | undefined,
  targetBook: string,
): string | null {
  if (!books || !targetBook) return null;
  if (books[targetBook]) return targetBook;
  const targetIdx = getCanonicalBookIndex(targetBook);
  if (targetIdx < 0) return null;
  for (const key of Object.keys(books)) {
    if (getCanonicalBookIndex(key) === targetIdx) return key;
  }
  return null;
}

/**
 * Rename English/numeric book keys inside an imported translation to authentic
 * Runyoro-Rutooro book titles (Okubanza -> Okusukuurwa). Preserves any extra books untouched.
 */
export function convertBooksToRunyoroRutooro(
  books: Record<string, Record<number, Record<number, string>>>,
): Record<string, Record<number, Record<number, string>>> {
  const out: Record<string, Record<number, Record<number, string>>> = {};
  for (const [bookKey, chaps] of Object.entries(books)) {
    const idx = getCanonicalBookIndex(bookKey);
    const nextName =
      idx >= 0 && idx < RUNYORO_RUTOORO_BOOKS.length
        ? RUNYORO_RUTOORO_BOOKS[idx].nyo
        : bookKey;
    if (!out[nextName]) out[nextName] = {};
    for (const [ch, vs] of Object.entries(chaps)) {
      const chNum = Number(ch);
      if (!out[nextName][chNum]) out[nextName][chNum] = {};
      Object.assign(out[nextName][chNum], vs);
    }
  }
  return out;
}

/**
 * Returns the English canonical name when `bookName` is a native/regional title
 * (e.g. "Okubanza" -> "Genesis", "Zabuli" -> "Psalms"), or null if already English/unknown.
 */
export function getEnglishBookHint(bookName: string): string | null {
  const idx = getCanonicalBookIndex(bookName);
  if (idx < 0 || idx >= CANONICAL_BOOKS.length) return null;
  const eng = CANONICAL_BOOKS[idx].name;
  if (eng.toLowerCase() === bookName.trim().toLowerCase()) return null;
  return eng;
}

// Exact Protestant canonical chapter counts for all 66 books (OT 929 + NT 260 = 1,189 chapters)
export const CANONICAL_CHAPTER_COUNTS: readonly number[] = [
  // OT (39 books)
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8,
  66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
  // NT (27 books)
  28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22,
];

export function getCanonicalChapterCount(bookName: string): number {
  const idx = getCanonicalBookIndex(bookName);
  if (idx >= 0 && idx < CANONICAL_CHAPTER_COUNTS.length) {
    return CANONICAL_CHAPTER_COUNTS[idx];
  }
  return 0;
}

export type BundledBibleId = 'kjv' | 'web' | 'asv';

export const BUNDLED_CATALOG_SOURCE: Record<
  BundledBibleId,
  { catalogId: string; code: string; name: string; language: string }
> = {
  kjv: { catalogId: 'eng_kjv', code: 'KJV', name: 'King James Version', language: 'English' },
  web: { catalogId: 'ENGWEBP', code: 'WEB', name: 'World English Bible', language: 'English' },
  asv: {
    catalogId: 'eng_asv',
    code: 'ASV',
    name: 'American Standard Version',
    language: 'English',
  },
};

export function isBundledBibleFull(t: BibleTranslation | undefined): boolean {
  if (!t) return false;
  return Object.keys(t.books || {}).length >= 66 && (t.verseCount || 0) >= 30000;
}

/**
 * Returns all 66 canonical books (plus any extra/deuterocanonical books present)
 * for any translation so every version's dropdown and book list always includes all 66 books.
 * Preserves authentic native book titles without duplication.
 */
export function buildCompleteBookList(translation: BibleTranslation | undefined): string[] {
  if (!translation) return CANONICAL_BOOKS.map((b) => b.name);
  const existing = Object.keys(translation.books || {});
  const presentIndices = new Set<number>();
  for (const key of existing) {
    const idx = getCanonicalBookIndex(key);
    if (idx >= 0 && idx < 66) presentIndices.add(idx);
  }
  // Full 66-book non-English/English Bible: keep its exact authentic book list sorted
  if (presentIndices.size >= 66 || existing.length >= 66) {
    return sortBookNames(existing);
  }

  const metaHint = `${translation.code} ${translation.name} ${translation.language}`.toLowerCase();
  const isNyoStyle =
    translation.code.toUpperCase() === 'NYO' ||
    /runyoro|rutooro|nyoro|tooro|ekirukwera/.test(metaHint) ||
    existing.some((k) => /^(okubanza|zabuli|yohana|matayo|abarooma|okusukuurwa)$/i.test(k.trim()));

  const combined = [...existing];
  for (let i = 0; i < 66; i++) {
    if (!presentIndices.has(i)) {
      combined.push(isNyoStyle ? RUNYORO_RUTOORO_BOOKS[i].nyo : CANONICAL_BOOKS[i].name);
    }
  }
  return sortBookNames(combined);
}

/**
 * Merge built-in translations with IndexedDB stored translations:
 * - If a full 66-book copy of kjv/web/asv is cached in IndexedDB, it replaces the starter stub in place.
 * - Filters out any built-in version hidden by the user (always keeps at least 1 version visible).
 */
export function mergeTranslationsWithBundled(
  stored: BibleTranslation[],
  hiddenBundledIds: string[] = [],
): BibleTranslation[] {
  const hiddenSet = new Set(hiddenBundledIds);
  const bundledIds = new Set(BUNDLED_TRANSLATIONS.map((b) => b.id));
  const storedById = new Map<string, BibleTranslation>();
  const customOnly: BibleTranslation[] = [];

  for (const item of stored) {
    if (bundledIds.has(item.id)) {
      storedById.set(item.id, { ...item, isBundled: true });
    } else {
      customOnly.push(item);
    }
  }

  const resolvedBundled = BUNDLED_TRANSLATIONS.map((stub) => {
    const cached = storedById.get(stub.id);
    if (cached && Object.keys(cached.books || {}).length >= Object.keys(stub.books).length) {
      return cached;
    }
    return stub;
  });

  const visibleBundled = resolvedBundled.filter((b) => !hiddenSet.has(b.id));
  const merged = [...visibleBundled, ...customOnly];
  return merged.length > 0 ? merged : [resolvedBundled[0]];
}

function countVerses(books: Record<string, Record<number, Record<number, string>>>): number {
  let total = 0;
  for (const chaps of Object.values(books)) {
    for (const vs of Object.values(chaps)) {
      total += Object.keys(vs).length;
    }
  }
  return total;
}

const KJV_BOOKS: Record<string, Record<number, Record<number, string>>> = {
  Genesis: {
    1: {
      1: 'In the beginning God created the heaven and the earth.',
      2: 'And the earth was without form, and void; and darkness was upon the face of the deep. And the Spirit of God moved upon the face of the waters.',
      3: 'And God said, Let there be light: and there was light.',
      4: 'And God saw the light, that it was good: and God divided the light from the darkness.',
      5: 'And God called the light Day, and the darkness he called Night. And the evening and the morning were the first day.',
      26: 'And God said, Let us make man in our image, after our likeness: and let them have dominion over the fish of the sea, and over the fowl of the air, and over the cattle, and over all the earth.',
      27: 'So God created man in his own image, in the image of God created he him; male and female created he them.',
      31: 'And God saw every thing that he had made, and, behold, it was very good. And the evening and the morning were the sixth day.',
    },
  },
  Psalms: {
    23: {
      1: 'The LORD is my shepherd; I shall not want.',
      2: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
      3: 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.',
      4: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.',
      5: 'Thou preparest a table before me in the presence of mine enemies: thou anointest my head with oil; my cup runneth over.',
      6: 'Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever.',
    },
    46: {
      1: 'God is our refuge and strength, a very present help in trouble.',
      2: 'Therefore will not we fear, though the earth be removed, and though the mountains be carried into the midst of the sea;',
      10: 'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.',
      11: 'The LORD of hosts is with us; the God of Jacob is our refuge. Selah.',
    },
    91: {
      1: 'He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty.',
      2: 'I will say of the LORD, He is my refuge and my fortress: my God; in him will I trust.',
      4: 'He shall cover thee with his feathers, and under his wings shalt thou trust: his truth shall be thy shield and buckler.',
      11: 'For he shall give his angels charge over thee, to keep thee in all thy ways.',
    },
    100: {
      1: 'Make a joyful noise unto the LORD, all ye lands.',
      2: 'Serve the LORD with gladness: come before his presence with singing.',
      3: 'Know ye that the LORD he is God: it is he that hath made us, and not we ourselves; we are his people, and the sheep of his pasture.',
      4: 'Enter into his gates with thanksgiving, and into his courts with praise: be thankful unto him, and bless his name.',
      5: 'For the LORD is good; his mercy is everlasting; and his truth endureth to all generations.',
    },
    121: {
      1: 'I will lift up mine eyes unto the hills, from whence cometh my help.',
      2: 'My help cometh from the LORD, which made heaven and earth.',
      3: 'He will not suffer thy foot to be moved: he that keepeth thee will not slumber.',
      7: 'The LORD shall preserve thee from all evil: he shall preserve thy soul.',
      8: 'The LORD shall preserve thy going out and thy coming in from this time forth, and even for evermore.',
    },
  },
  Proverbs: {
    3: {
      5: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.',
      6: 'In all thy ways acknowledge him, and he shall direct thy paths.',
      7: 'Be not wise in thine own eyes: fear the LORD, and depart from evil.',
    },
  },
  Isaiah: {
    40: {
      28: 'Hast thou not known? hast thou not heard, that the everlasting God, the LORD, the Creator of the ends of the earth, fainteth not, neither is weary? there is no searching of his understanding.',
      29: 'He giveth power to the faint; and to them that have no might he increaseth strength.',
      30: 'Even the youths shall faint and be weary, and the young men shall utterly fall:',
      31: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.',
    },
    41: {
      10: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.',
    },
  },
  Jeremiah: {
    29: {
      11: 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.',
      12: 'Then shall ye call upon me, and ye shall go and pray unto me, and I will hearken unto you.',
      13: 'And ye shall seek me, and find me, when ye shall search for me with all your heart.',
    },
  },
  Matthew: {
    5: {
      3: 'Blessed are the poor in spirit: for theirs is the kingdom of heaven.',
      4: 'Blessed are they that mourn: for they shall be comforted.',
      5: 'Blessed are the meek: for they shall inherit the earth.',
      6: 'Blessed are they which do hunger and thirst after righteousness: for they shall be filled.',
      7: 'Blessed are the merciful: for they shall obtain mercy.',
      8: 'Blessed are the pure in heart: for they shall see God.',
      9: 'Blessed are the peacemakers: for they shall be called the children of God.',
      14: 'Ye are the light of the world. A city that is set on an hill cannot be hid.',
      16: 'Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.',
    },
    6: {
      9: 'After this manner therefore pray ye: Our Father which art in heaven, Hallowed be thy name.',
      10: 'Thy kingdom come. Thy will be done in earth, as it is in heaven.',
      11: 'Give us this day our daily bread.',
      12: 'And forgive us our debts, as we forgive our debtors.',
      13: 'And lead us not into temptation, but deliver us from evil: For thine is the kingdom, and the power, and the glory, for ever. Amen.',
      33: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.',
    },
    11: {
      28: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.',
      29: 'Take my yoke upon you, and learn of me; for I am meek and lowly in heart: and ye shall find rest unto your souls.',
      30: 'For my yoke is easy, and my burden is light.',
    },
    28: {
      18: 'And Jesus came and spake unto them, saying, All power is given unto me in heaven and in earth.',
      19: 'Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost:',
      20: 'Teaching them to observe all things whatsoever I have commanded you: and, lo, I am with you alway, even unto the end of the world. Amen.',
    },
  },
  John: {
    1: {
      1: 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      2: 'The same was in the beginning with God.',
      3: 'All things were made by him; and without him was not any thing made that was made.',
      4: 'In him was life; and the life was the light of men.',
      5: 'And the light shineth in darkness; and the darkness comprehended it not.',
      14: 'And the Word was made flesh, and dwelt among us, (and we beheld his glory, the glory as of the only begotten of the Father,) full of grace and truth.',
    },
    3: {
      16: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
      17: 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.',
    },
    14: {
      1: 'Let not your heart be troubled: ye believe in God, believe also in me.',
      6: 'Jesus saith unto him, I am the way, the truth, and the life: no man cometh unto the Father, but by me.',
      27: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.',
    },
  },
  Romans: {
    8: {
      1: 'There is therefore now no condemnation to them which are in Christ Jesus, who walk not after the flesh, but after the Spirit.',
      28: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.',
      31: 'What shall we then say to these things? If God be for us, who can be against us?',
      38: 'For I am persuaded, that neither death, nor life, nor angels, nor principalities, nor powers, nor things present, nor things to come,',
      39: 'Nor height, nor depth, nor any other creature, shall be able to separate us from the love of God, which is in Christ Jesus our Lord.',
    },
    12: {
      1: 'I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living sacrifice, holy, acceptable unto God, which is your reasonable service.',
      2: 'And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.',
    },
  },
  '1 Corinthians': {
    13: {
      4: 'Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up,',
      5: 'Doth not behave itself unseemly, seeketh not her own, is not easily provoked, thinketh no evil;',
      6: 'Rejoiceth not in iniquity, but rejoiceth in the truth;',
      7: 'Beareth all things, believeth all things, hopeth all things, endureth all things.',
      8: 'Charity never faileth: but whether there be prophecies, they shall fail; whether there be tongues, they shall cease; whether there be knowledge, it shall vanish away.',
      13: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.',
    },
  },
  Ephesians: {
    2: {
      8: 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God:',
      9: 'Not of works, lest any man should boast.',
      10: 'For we are his workmanship, created in Christ Jesus unto good works, which God hath before ordained that we should walk in them.',
    },
  },
  Philippians: {
    4: {
      4: 'Rejoice in the Lord alway: and again I say, Rejoice.',
      6: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.',
      7: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
      8: 'Finally, brethren, whatsoever things are true, whatsoever things are honest, whatsoever things are just, whatsoever things are pure, whatsoever things are lovely, whatsoever things are of good report; if there be any virtue, and if there be any praise, think on these things.',
      13: 'I can do all things through Christ which strengtheneth me.',
      19: 'But my God shall supply all your need according to his riches in glory by Christ Jesus.',
    },
  },
  Hebrews: {
    11: {
      1: 'Now faith is the substance of things hoped for, the evidence of things not seen.',
      6: 'But without faith it is impossible to please him: for he that cometh to God must believe that he is, and that he is a rewarder of them that diligently seek him.',
    },
  },
  Revelation: {
    21: {
      4: 'And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying, neither shall there be any more pain: for the former things are passed away.',
      5: 'And he that sat upon the throne said, Behold, I make all things new. And he said unto me, Write: for these words are true and faithful.',
    },
  },
};

const WEB_BOOKS: Record<string, Record<number, Record<number, string>>> = {
  Genesis: {
    1: {
      1: 'In the beginning, God created the heavens and the earth.',
      2: 'The earth was formless and empty. Darkness was on the surface of the deep and God’s Spirit was hovering over the surface of the waters.',
      3: 'God said, “Let there be light,” and there was light.',
      4: 'God saw the light, and saw that it was good. God divided the light from the darkness.',
      5: 'God called the light “day”, and the darkness he called “night”. There was evening and there was morning, the first day.',
      27: 'God created man in his own image. In God’s image he created him; male and female he created them.',
      31: 'God saw everything that he had made, and, behold, it was very good. There was evening and there was morning, a sixth day.',
    },
  },
  Psalms: {
    23: {
      1: 'Yahweh is my shepherd; I shall lack nothing.',
      2: 'He makes me lie down in green pastures. He leads me beside still waters.',
      3: 'He restores my soul. He guides me in the paths of righteousness for his name’s sake.',
      4: 'Even though I walk through the valley of the shadow of death, I will fear no evil, for you are with me. Your rod and your staff, they comfort me.',
      5: 'You prepare a table before me in the presence of my enemies. You anoint my head with oil. My cup runs over.',
      6: 'Surely goodness and loving kindness shall follow me all the days of my life, and I will dwell in Yahweh’s house forever.',
    },
    46: {
      1: 'God is our refuge and strength, a very present help in trouble.',
      10: '“Be still, and know that I am God. I will be exalted among the nations. I will be exalted in the earth.”',
    },
    91: {
      1: 'He who dwells in the secret place of the Most High will rest in the shadow of the Almighty.',
      2: 'I will say of Yahweh, “He is my refuge and my fortress; my God, in whom I trust.”',
    },
    100: {
      1: 'Shout for joy to Yahweh, all you lands!',
      2: 'Serve Yahweh with gladness. Come before his presence with singing.',
      4: 'Enter into his gates with thanksgiving, and into his courts with praise. Give thanks to him, and bless his name.',
      5: 'For Yahweh is good. His loving kindness endures forever, his faithfulness to all generations.',
    },
    121: {
      1: 'I will lift up my eyes to the hills. Where does my help come from?',
      2: 'My help comes from Yahweh, who made heaven and earth.',
    },
  },
  Proverbs: {
    3: {
      5: 'Trust in Yahweh with all your heart, and don’t lean on your own understanding.',
      6: 'In all your ways acknowledge him, and he will make your paths straight.',
    },
  },
  Isaiah: {
    40: {
      31: 'But those who wait for Yahweh will renew their strength. They will mount up with wings like eagles. They will run, and not be weary. They will walk, and not faint.',
    },
    41: {
      10: 'Don’t you be afraid, for I am with you. Don’t be dismayed, for I am your God. I will strengthen you. Yes, I will help you. Yes, I will uphold you with the right hand of my righteousness.',
    },
  },
  Matthew: {
    5: {
      14: 'You are the light of the world. A city located on a hill can’t be hidden.',
      16: 'Even so, let your light shine before men, that they may see your good works and glorify your Father who is in heaven.',
    },
    6: {
      33: 'But seek first God’s Kingdom and his righteousness; and all these things will be given to you as well.',
    },
    11: {
      28: '“Come to me, all you who labor and are heavily burdened, and I will give you rest.”',
    },
  },
  John: {
    1: {
      1: 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      4: 'In him was life, and the life was the light of men.',
      5: 'The light shines in the darkness, and the darkness hasn’t overcome it.',
      14: 'The Word became flesh and lived among us. We saw his glory, such glory as of the only born Son of the Father, full of grace and truth.',
    },
    3: {
      16: 'For God so loved the world, that he gave his only born Son, that whoever believes in him should not perish, but have eternal life.',
      17: 'For God didn’t send his Son into the world to judge the world, but that the world should be saved through him.',
    },
    14: {
      6: 'Jesus said to him, “I am the way, the truth, and the life. No one comes to the Father, except through me.”',
      27: 'Peace I leave with you. My peace I give to you; not as the world gives, I give to you. Don’t let your heart be troubled, neither let it be fearful.',
    },
  },
  Romans: {
    8: {
      1: 'There is therefore now no condemnation to those who are in Christ Jesus, who don’t walk according to the flesh, but according to the Spirit.',
      28: 'We know that all things work together for good for those who love God, for those who are called according to his purpose.',
    },
    12: {
      2: 'Don’t be conformed to this world, but be transformed by the renewing of your mind, so that you may prove what is the good, well-pleasing, and perfect will of God.',
    },
  },
  '1 Corinthians': {
    13: {
      4: 'Love is patient and is kind. Love doesn’t envy. Love doesn’t brag, is not proud,',
      7: 'bears all things, believes all things, hopes all things, and endures all things.',
      13: 'But now faith, hope, and love remain—these three. The greatest of these is love.',
    },
  },
  Philippians: {
    4: {
      6: 'In nothing be anxious, but in everything, by prayer and petition with thanksgiving, let your requests be made known to God.',
      7: 'And the peace of God, which surpasses all understanding, will guard your hearts and your thoughts in Christ Jesus.',
      13: 'I can do all things through Christ, who strengthens me.',
    },
  },
  Hebrews: {
    11: {
      1: 'Now faith is assurance of things hoped for, proof of things not seen.',
    },
  },
  Revelation: {
    21: {
      4: 'He will wipe away every tear from their eyes. Death will be no more; neither will there be mourning, nor crying, nor pain any more. The first things have passed away.',
    },
  },
};

const ASV_BOOKS: Record<string, Record<number, Record<number, string>>> = {
  Psalms: {
    23: {
      1: 'Jehovah is my shepherd; I shall not want.',
      2: 'He maketh me to lie down in green pastures; He leadeth me beside still waters.',
      3: 'He restoreth my soul: He guideth me in the paths of righteousness for his name’s sake.',
      4: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil; for thou art with me; Thy rod and thy staff, they comfort me.',
      5: 'Thou preparest a table before me in the presence of mine enemies: Thou hast anointed my head with oil; my cup runneth over.',
      6: 'Surely goodness and lovingkindness shall follow me all the days of my life; And I shall dwell in the house of Jehovah for ever.',
    },
  },
  John: {
    1: {
      1: 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      5: 'And the light shineth in the darkness; and the darkness apprehended it not.',
    },
    3: {
      16: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth on him should not perish, but have eternal life.',
    },
    14: {
      27: 'Peace I leave with you; my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be fearful.',
    },
  },
  Romans: {
    8: {
      28: 'And we know that to them that love God all things work together for good, even to them that are called according to his purpose.',
    },
  },
  Philippians: {
    4: {
      6: 'In nothing be anxious; but in everything by prayer and supplication with thanksgiving let your requests be made known unto God.',
      7: 'And the peace of God, which passeth all understanding, shall guard your hearts and your thoughts in Christ Jesus.',
      13: 'I can do all things in him that strengtheneth me.',
    },
  },
};

export const BUNDLED_TRANSLATIONS: BibleTranslation[] = [
  {
    id: 'kjv',
    code: 'KJV',
    name: 'King James Version',
    language: 'English',
    format: 'Built-in Public Domain',
    isBundled: true,
    verseCount: countVerses(KJV_BOOKS),
    books: KJV_BOOKS,
  },
  {
    id: 'web',
    code: 'WEB',
    name: 'World English Bible',
    language: 'English',
    format: 'Built-in Public Domain',
    isBundled: true,
    verseCount: countVerses(WEB_BOOKS),
    books: WEB_BOOKS,
  },
  {
    id: 'asv',
    code: 'ASV',
    name: 'American Standard Version (Offline + Live Lookup)',
    language: 'English',
    format: 'Built-in Public Domain',
    isBundled: true,
    verseCount: countVerses(ASV_BOOKS),
    books: ASV_BOOKS,
  },
];

export const SUPPORTED_EXTENSIONS = [
  '.xml',
  '.osis',
  '.usfx',
  '.usx',
  '.xmm',
  '.usfm',
  '.sfm',
  '.json',
  '.fsb',
  '.sql',
  '.csv',
  '.tsv',
  '.txt',
  '.md',
  '.vpl',
  '.ont',
  '.ot',
  '.nt',
  '.sqlite',
  '.sqlite3',
  '.db',
  '.bblx',
  '.bbli',
  '.mybible',
  '.zip',
  '.epub',
  '.docx',
];
