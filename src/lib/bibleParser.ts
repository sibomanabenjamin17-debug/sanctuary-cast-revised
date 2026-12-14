import JSZip from 'jszip';
import type { BibleTranslation } from '../types';
import {
  CANONICAL_BOOKS,
  getCanonicalBookIndex,
  MYBIBLE_BOOK_MAP,
  resolveBookName,
  RUNYORO_RUTOORO_BOOKS,
} from './bibleData';

type BookTree = Record<string, Record<number, Record<number, string>>>;

const WIN1252_EXTRA: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡',
  0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž',
  0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
  0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  quot: '"',
  apos: '’',
  rsquo: '’',
  lsquo: '‘',
  sbquo: '‚',
  rdquo: '”',
  ldquo: '“',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  minus: '−',
  hellip: '…',
  bull: '•',
  middot: '·',
  sect: '§',
  para: '',
  copy: '©',
  amp: '&',
  lt: '<',
  gt: '>',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;(#x?[0-9a-f]+|[a-z]+);/gi, '&$1;')
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      if (WIN1252_EXTRA[cp]) return WIN1252_EXTRA[cp];
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
      try {
        return String.fromCodePoint(cp);
      } catch {
        return '';
      }
    })
    .replace(/&#(\d{1,7});/g, (_, dec) => {
      const cp = Number(dec);
      if (WIN1252_EXTRA[cp]) return WIN1252_EXTRA[cp];
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
      try {
        return String.fromCodePoint(cp);
      } catch {
        return '';
      }
    })
    .replace(/&([a-z]{2,8});/gi, (full, name: string) => {
      const mapped = NAMED_ENTITIES[name.toLowerCase()];
      return mapped !== undefined ? mapped : full;
    });
}

function fixCommonMojibake(input: string): string {
  return input
    .replace(/â€™/g, '’')
    .replace(/â€˜/g, '‘')
    .replace(/â€œ/g, '“')
    .replace(/â€\u009d|â€”/g, (m) => (m === 'â€”' ? '—' : '”'))
    .replace(/â€“/g, '–')
    .replace(/â€¦/g, '…')
    .replace(/â€¢/g, '•')
    .replace(/Ã¢â‚¬â„¢/g, '’')
    .replace(/Ã¢â‚¬Å“/g, '“')
    .replace(/Ã¢â‚¬Â\u009d?/g, '”')
    .replace(/Â(?=\s|[.,;:?!’”])/g, '');
}

/**
 * Decode uploaded text files reliably across UTF-8, UTF-16LE/BE, and Windows-1252/Latin-1
 * so Runyoro-Rutooro apostrophes & smart quotes never turn into garbled "" diamonds.
 */
function decodeTextBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  // Count replacement diamonds; if present, decode as Windows-1252 (standard in older church Bible files)
  let bad = 0;
  for (let i = 0; i < Math.min(utf8.length, 40000); i++) {
    if (utf8.charCodeAt(i) === 0xfffd) bad++;
  }
  if (bad >= 2) {
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export function cleanVerseText(raw: string): string {
  if (!raw) return '';
  let s = raw
    // Strip invisible zero-width and binary control characters (keep tab/newline/CR as spaces)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
    // Unescape double-encoded known Bible markup tags (e.g. &lt;f&gt;...&lt;/f&gt;)
    .replace(/&lt;(\/?(?:f|fn|n|h|t|J|S|m|i|b|e|br|pb|RF|Rf|TS|Ts|RX|Rx|FI|Fi|FR|Fr|FO|Fo|note|sup|p|l)\b[^&]{0,40})&gt;/gi, '<$1>');

  // Strip MyBible / MySword / TheWord / OSIS / Zefania non-scripture blocks completely
  s = s
    .replace(/<RF[^>]*>[\s\S]*?<Rf>/gi, ' ')
    .replace(/<TS\d*[^>]*>[\s\S]*?<Ts\d*>/gi, ' ')
    .replace(/<RX[^>]*>[\s\S]*?<Rx>/gi, ' ')
    .replace(/<note\b[^>]*>[\s\S]*?<\/note>/gi, ' ')
    .replace(/<fn?\b[^>]*>[\s\S]*?<\/fn?>/gi, ' ')
    .replace(/<x\b[^>]*>[\s\S]*?<\/x>/gi, ' ')
    .replace(/<n\b[^>]*>[\s\S]*?<\/n>/gi, ' ')
    .replace(/<h\b[^>]*>[\s\S]*?<\/h>/gi, ' ')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, ' ')
    .replace(/<rq\b[^>]*>[\s\S]*?<\/rq>/gi, ' ')
    .replace(/<desc\b[^>]*>[\s\S]*?<\/desc>/gi, ' ')
    .replace(/<S\b[^>]*>[\s\S]*?<\/S>/gi, ' ')
    .replace(/<m\b[^>]*>[\s\S]*?<\/m>/gi, ' ')
    .replace(/<sup\b[^>]*>\s*(?:\[\w+\]|\*|[†‡§]|[a-z]|\d{1,2})\s*<\/sup>/gi, '')
    .replace(/<a\b[^>]*>\s*(?:\[\w+\]|\*|[†‡§]|[a-z]|\d{1,2})\s*<\/a>/gi, '')
    // TheWord Strong's & morphology tags (<WG1234>, <WH430>, <WTG1234-NSM>)
    .replace(/<W[THG][^>]*>/gi, '')
    // Convert block / line-break / poetry tags to a space so words never glue together
    .replace(/<(?:br|pb)\s*\/?>/gi, ' ')
    .replace(/<\/?(?:t|p|l|lg|div|q\d*|h\d*|CL|CM|CI|PI\d*|PF\d*|FO|Fo)\b[^>]*>/gi, ' ')
    // Unwrap inline emphasis / red-letter / italics tags WITHOUT breaking words
    .replace(/<\/?(?:FI|Fi|FR|Fr|J|i|b|u|em|strong|small|e|span|w|seg|transChange|divineName|q|hi)\b[^>]*>/gi, '')
    // Strip any leftover angle-bracket tags
    .replace(/<[A-Za-z][^>]{0,120}>/g, ' ')
    .replace(/<\/[A-Za-z][^>]{0,40}>/g, '');

  // Strip e-Sword RTF formatting blocks & control words
  s = s
    .replace(/\{\\\*\\(?:footnote|generator|fonttbl|colortbl|stylesheet)[^}]*\}/gi, ' ')
    .replace(/\{\\cf\d+\s*\\super\s*[HG]?\d+[a-z]?\s*\}/gi, ' ')
    .replace(/\{\\(?:footnote|super|sub|f|fonttbl|colortbl)[^}]*\}/gi, ' ')
    .replace(/\\u(-?\d+)\??/g, (_, code) => {
      const n = Number(code);
      return String.fromCharCode(n < 0 ? n + 65536 : n);
    })
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return WIN1252_EXTRA[cp] || String.fromCharCode(cp);
    })
    .replace(/\\(?:rtf\d|ansi|ansicpg\d+|deff\d+|par|line|tab|b0?|i0?|ul0?|ulnone|cf\d+|cb\d+|fs\d+|f\d+|plain|qc|ql|qr|qj|pard|ltrpar|rtlpar|viewkind\d|uc\d|lang\d+|sa\d+|sb\d+|sl\d+|slmult\d)\b\s*/gi, ' ');

  // Strip stray USFM inline markers if embedded inside SQLite/JSON/TXT
  s = s
    .replace(/\\fe?\s[\s\S]*?\\fe?\*/g, ' ')
    .replace(/\\x\s[\s\S]*?\\x\*/g, ' ')
    .replace(/\|strong="[^"]*"/gi, '')
    .replace(/\\(?:add|nd|wj|qt|qs|bk|tl|pn|k|sc|it|bd|bdit|no|sup|p|q\d*|m|mi|pi\d*|li\d*|nb|b|pc|pm|pmo|pmc|pmr|s\d*|r|d|sp)\*?(?=\s|$|[.,;:?!’”])/gi, ' ');

  // Strip Strong's numbers in braces or brackets e.g. {H1234} [G3056] (G1234)
  s = s
    .replace(/[\[{][HG]\d+[a-z]?[\]}]/g, ' ')
    .replace(/<[^>]{1,80}>/g, '');

  // Decode named & numeric HTML entities (including &#8217; / &#x2019; / &#146;) + mojibake
  s = fixCommonMojibake(decodeHtmlEntities(s));

  // Clean stray markup artifacts & normalize spacing
  return s
    .replace(/¶/g, '')
    .replace(/[{}]/g, '')
    .replace(/\[\s*\]|\(\s*\)/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+([,.;:?!’”»)])/g, '$1')
    .replace(/([“‘«(])\s+/g, '$1')
    // Ensure a space after closing punctuation when glued directly to a following letter (skip apostrophes!)
    .replace(/([.;:?!])([A-Za-zÀ-ÖØ-öø-ÿ“‘"])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDuplicateLeadingVerseNum(text: string, verseNum: number): string {
  const esc = String(verseNum);
  const re = new RegExp(`^(?:\\[?${esc}\\]?[.)]?\\s+)(?=[A-Za-zÀ-ÖØ-öø-ÿ“‘"'])`);
  return text.replace(re, '').trim();
}

export function cleanEntireTranslation(t: BibleTranslation): BibleTranslation {
  const cleanedBooks: BookTree = {};
  let total = 0;
  for (const [bookKey, chaps] of Object.entries(t.books || {})) {
    const cleanBookName = cleanVerseText(bookKey) || bookKey;
    if (!cleanedBooks[cleanBookName]) cleanedBooks[cleanBookName] = {};
    for (const [chKey, verses] of Object.entries(chaps || {})) {
      const ch = Number(chKey);
      if (!Number.isFinite(ch) || ch < 1) continue;
      if (!cleanedBooks[cleanBookName][ch]) cleanedBooks[cleanBookName][ch] = {};
      for (const [vKey, rawText] of Object.entries(verses || {})) {
        const vn = Number(vKey);
        if (!Number.isFinite(vn) || vn < 1) continue;
        const txt = stripDuplicateLeadingVerseNum(cleanVerseText(String(rawText || '')), vn);
        if (txt) {
          cleanedBooks[cleanBookName][ch][vn] = txt;
          total++;
        }
      }
    }
  }
  return {
    ...t,
    name: cleanVerseText(t.name) || t.name,
    books: cleanedBooks,
    verseCount: total,
  };
}

function extractCleanXmlText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone
    .querySelectorAll('note, NOTE, f, F, fn, FN, x, X, n, N, h, H, rf, RF, rx, RX, rq, RQ, title, TITLE, desc, DESC, S, m, gr[str]')
    .forEach((n) => {
      if (n.tagName.toLowerCase() === 'gr') return;
      n.remove();
    });
  // Insert space inside line/poetry breaks before textContent flattens them
  clone.querySelectorAll('br, BR, pb, PB, l, L, p, P, t, T').forEach((br) => {
    br.insertAdjacentText('afterend', ' ');
  });
  return clone.textContent || '';
}

function sanitizeXmlInput(xmlText: string): string {
  return xmlText
    .replace(/^\uFEFF/, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    // Escape stray ampersands not followed by a valid XML entity reference
    .replace(/&(?!(?:[a-zA-Z]{2,10}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, '&amp;');
}

function addVerse(tree: BookTree, rawBook: string | number, chapter: number, verse: number, text: string) {
  const cleanText = stripDuplicateLeadingVerseNum(cleanVerseText(text), verse);
  if (!cleanText || !Number.isFinite(chapter) || !Number.isFinite(verse) || chapter < 1 || verse < 1) {
    return;
  }
  const book = resolveBookName(rawBook);
  if (!tree[book]) tree[book] = {};
  if (!tree[book][chapter]) tree[book][chapter] = {};
  tree[book][chapter][verse] = cleanText;
}

function countTree(tree: BookTree): number {
  let n = 0;
  for (const ch of Object.values(tree)) {
    for (const vs of Object.values(ch)) {
      n += Object.keys(vs).length;
    }
  }
  return n;
}

function mergeTrees(target: BookTree, source: BookTree) {
  for (const [book, chapters] of Object.entries(source)) {
    if (!target[book]) target[book] = {};
    for (const [chKey, verses] of Object.entries(chapters)) {
      const ch = Number(chKey);
      if (!target[book][ch]) target[book][ch] = {};
      for (const [vKey, text] of Object.entries(verses)) {
        target[book][ch][Number(vKey)] = text;
      }
    }
  }
}

function parseXmlBible(xmlText: string): { books: BookTree; format: string; detectedName?: string } {
  const parser = new DOMParser();
  const safeXml = sanitizeXmlInput(xmlText);
  let doc = parser.parseFromString(safeXml, 'text/xml');
  if (doc.querySelector('parsererror')) {
    // Graceful fallback to lenient HTML parser for malformed church XML files
    doc = parser.parseFromString(safeXml, 'text/html');
  }
  const tree: BookTree = {};
  let format = 'XML Bible';
  let detectedName: string | undefined;

  const rootTag = doc.documentElement?.tagName?.toLowerCase() || '';

  // 1. Zefania XML (<XMLBIBLE><BIBLEBOOK bnumber="1" bname="Genesis"><CHAPTER cnumber="1"><VERS vnumber="1">)
  const zefBooks = doc.querySelectorAll('BIBLEBOOK, biblebook');
  if (zefBooks.length > 0) {
    format = 'Zefania XML';
    detectedName = doc.documentElement.getAttribute('biblename') || undefined;
    zefBooks.forEach((bookEl) => {
      const bKey = bookEl.getAttribute('bname') || bookEl.getAttribute('bsname') || Number(bookEl.getAttribute('bnumber') || 0);
      bookEl.querySelectorAll('CHAPTER, chapter').forEach((chEl) => {
        const ch = Number(chEl.getAttribute('cnumber') || chEl.getAttribute('n') || 0);
        chEl.querySelectorAll('VERS, vers, v').forEach((vEl) => {
          const v = Number(vEl.getAttribute('vnumber') || vEl.getAttribute('n') || 0);
          addVerse(tree, bKey, ch, v, extractCleanXmlText(vEl));
        });
      });
    });
    if (countTree(tree) > 0) return { books: tree, format, detectedName };
  }

  // 2. OSIS XML (<verse osisID="Gen.1.1">... or milestone sID/eID)
  const osisVerses = doc.querySelectorAll('verse[osisID], verse[osisid]');
  if (osisVerses.length > 0 || rootTag === 'osis') {
    format = 'OSIS XML';
    const titleEl = doc.querySelector('work > title, header title');
    if (titleEl?.textContent) detectedName = titleEl.textContent.trim();

    osisVerses.forEach((vEl) => {
      const osisId = vEl.getAttribute('osisID') || vEl.getAttribute('osisid') || '';
      const firstRef = osisId.split(/\s+/)[0];
      const parts = firstRef.split('.');
      if (parts.length >= 3) {
        const book = parts[0];
        const ch = Number(parts[1]);
        const v = Number(parts[2]);
        let content = extractCleanXmlText(vEl).trim();
        // Handle milestone OSIS (<verse sID="Gen.1.1" />text<verse eID="Gen.1.1" />)
        if (!content && vEl.getAttribute('sID')) {
          const sId = vEl.getAttribute('sID');
          let sibling = vEl.nextSibling;
          const chunks: string[] = [];
          while (sibling) {
            if (sibling.nodeType === Node.ELEMENT_NODE) {
              const sibEl = sibling as Element;
              const sTag = sibEl.tagName.toLowerCase();
              if (sTag === 'verse' && sibEl.getAttribute('eID') === sId) {
                break;
              }
              if (sTag === 'note' || sTag === 'title') {
                sibling = sibling.nextSibling;
                continue;
              }
              chunks.push(extractCleanXmlText(sibEl));
            } else {
              chunks.push(sibling.textContent || '');
            }
            sibling = sibling.nextSibling;
          }
          content = chunks.join(' ');
        }
        addVerse(tree, book, ch, v, content);
      }
    });
    if (countTree(tree) > 0) return { books: tree, format, detectedName };
  }

  // 3. OpenSong / Beblia XML (<bible><b n="Genesis"><c n="1"><v n="1">) or (<book><chapter><verse>)
  const genericBooks = doc.querySelectorAll('b[n], book, BOOK');
  if (genericBooks.length > 0) {
    format = doc.querySelector('b[n]') ? 'OpenSong / Beblia XML' : 'Structured XML';
    detectedName =
      doc.documentElement.getAttribute('translation') ||
      doc.documentElement.getAttribute('name') ||
      undefined;
    genericBooks.forEach((bookEl) => {
      const bKey =
        bookEl.getAttribute('n') ||
        bookEl.getAttribute('name') ||
        bookEl.getAttribute('id') ||
        bookEl.getAttribute('code') ||
        Number(bookEl.getAttribute('number') || 0);
      bookEl.querySelectorAll('c, chapter, CHAPTER').forEach((chEl) => {
        const ch = Number(
          chEl.getAttribute('n') || chEl.getAttribute('number') || chEl.getAttribute('id') || 0,
        );
        chEl.querySelectorAll('v, verse, VERSE').forEach((vEl) => {
          const v = Number(
            vEl.getAttribute('n') || vEl.getAttribute('number') || vEl.getAttribute('id') || 0,
          );
          addVerse(tree, bKey, ch, v, extractCleanXmlText(vEl));
        });
      });
    });
    if (countTree(tree) > 0) return { books: tree, format, detectedName };
  }

  // 4. USX / USFX XML (<book code="GEN"/> ... <chapter number="1" /> ... <verse number="1" /> text)
  const usxBook = doc.querySelector('book[code], book[id]');
  if (usxBook) {
    format = rootTag === 'usfx' ? 'USFX XML' : 'USX XML';
    const bCode = usxBook.getAttribute('code') || usxBook.getAttribute('id') || 'Unknown';
    let currentChapter = 1;
    let currentVerse = 0;
    let buffer = '';

    const flush = () => {
      if (currentVerse > 0 && buffer.trim()) {
        addVerse(tree, bCode, currentChapter, currentVerse, buffer);
      }
      buffer = '';
    };

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (currentVerse > 0) buffer += node.textContent || '';
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'note' || tag === 'f' || tag === 'x' || tag === 'rq') return;
      if (tag === 'chapter' || tag === 'c') {
        flush();
        const num = Number(el.getAttribute('number') || el.getAttribute('id') || 0);
        if (num > 0) currentChapter = num;
        currentVerse = 0;
        return;
      }
      if (tag === 'verse' || tag === 'v') {
        if (el.getAttribute('eid')) {
          flush();
          currentVerse = 0;
          return;
        }
        flush();
        const rawV = el.getAttribute('number') || el.getAttribute('id') || '0';
        currentVerse = Number(rawV.split('-')[0]) || 0;
        return;
      }
      if (tag === 've') {
        flush();
        currentVerse = 0;
        return;
      }
      el.childNodes.forEach(walk);
    };
    walk(doc.documentElement);
    flush();
    if (countTree(tree) > 0) return { books: tree, format, detectedName };
  }

  return { books: tree, format, detectedName };
}

function parseUsfmBible(text: string): { books: BookTree; format: string } {
  const tree: BookTree = {};
  let currentBook = 'Genesis';
  let currentChapter = 1;
  let currentVerse = 0;
  let buffer = '';

  const flush = () => {
    if (currentVerse > 0 && buffer.trim()) {
      const cleaned = buffer
        .replace(/\\f\s[\s\S]*?\\f\*/g, '')
        .replace(/\\x\s[\s\S]*?\\x\*/g, '')
        .replace(/\\[a-z0-9+]+\*?/gi, ' ');
      addVerse(tree, currentBook, currentChapter, currentVerse, cleaned);
    }
    buffer = '';
  };

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const idMatch = line.match(/^\\id\s+([A-Z0-9]{2,4})/i);
    if (idMatch) {
      flush();
      currentBook = resolveBookName(idMatch[1]);
      currentChapter = 1;
      currentVerse = 0;
      continue;
    }
    const hMatch = line.match(/^\\(h|toc2|mt1?)\s+(.+)$/i);
    if (hMatch && !tree[currentBook]) {
      const resolved = resolveBookName(hMatch[2]);
      if (CANONICAL_BOOKS.some((b) => b.name === resolved)) {
        currentBook = resolved;
      }
      continue;
    }
    const cMatch = line.match(/^\\c\s+(\d+)/i);
    if (cMatch) {
      flush();
      currentChapter = Number(cMatch[1]);
      currentVerse = 0;
      continue;
    }
    if (line.includes('\\v ')) {
      const parts = line.split(/\\v\s+/);
      if (parts[0] && currentVerse > 0) {
        buffer += ' ' + parts[0];
      }
      for (let i = 1; i < parts.length; i++) {
        flush();
        const vm = parts[i].match(/^(\d+)(?:-\d+)?\s*(.*)$/);
        if (vm) {
          currentVerse = Number(vm[1]);
          buffer = vm[2] || '';
        }
      }
      continue;
    }
    if (/^\\(p|q\d?|m|mi|pi|li\d?|nb|b)\b/i.test(line)) {
      const body = line.replace(/^\\[a-z0-9]+\s*/i, '');
      if (currentVerse > 0 && body) buffer += ' ' + body;
      continue;
    }
    if (!line.startsWith('\\') && currentVerse > 0) {
      buffer += ' ' + line;
    }
  }
  flush();
  return { books: tree, format: 'USFM / SFM' };
}

function parseJsonBible(jsonText: string): { books: BookTree; format: string; detectedName?: string } {
  const clean = jsonText.replace(/^\uFEFF/, '');
  const data = JSON.parse(clean);
  const tree: BookTree = {};
  let detectedName: string | undefined;

  if (Array.isArray(data)) {
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      // FreeShow .fsb / structured format: { name, number, chapters: [{ number, verses: [{ number, value|text }] }] }
      if (Array.isArray(item.chapters)) {
        const bName = item.name || item.book || item.abbrev || item.number || 'Unknown';
        item.chapters.forEach((chapArr: unknown, cIdx: number) => {
          if (Array.isArray(chapArr)) {
            chapArr.forEach((vText: unknown, vIdx: number) => {
              if (typeof vText === 'string') {
                addVerse(tree, bName, cIdx + 1, vIdx + 1, vText);
              }
            });
          } else if (chapArr && typeof chapArr === 'object') {
            const cObj = chapArr as Record<string, unknown>;
            if (Array.isArray(cObj.verses)) {
              const chNum = Number(cObj.number ?? cObj.chapter ?? cIdx + 1);
              for (const vItem of cObj.verses) {
                if (vItem && typeof vItem === 'object') {
                  const vo = vItem as Record<string, unknown>;
                  const vn = Number(vo.number ?? vo.verse ?? vo.v);
                  const vt = vo.value ?? vo.text ?? vo.t ?? vo.content;
                  if (typeof vt === 'string') addVerse(tree, bName, chNum, vn, vt);
                }
              }
            } else {
              for (const [vKey, vVal] of Object.entries(cObj)) {
                if (typeof vVal === 'string') addVerse(tree, bName, cIdx + 1, Number(vKey), vVal);
              }
            }
          }
        });
        continue;
      }
      // Flat verse object: { book / book_name / b, chapter / c, verse / v, text / value / t }
      const b = item.book_name ?? item.book ?? item.b ?? item.book_id;
      const c = Number(item.chapter ?? item.c);
      const v = Number(item.verse ?? item.v);
      const t = item.text ?? item.value ?? item.t ?? item.content;
      if (b !== undefined && typeof t === 'string') {
        addVerse(tree, b, c, v, t);
      }
    }
    return { books: tree, format: 'JSON Bible', detectedName };
  }

  if (data && typeof data === 'object') {
    if (typeof data.name === 'string') detectedName = data.name;
    if (typeof data.translation === 'string') detectedName = data.translation;

    // Handle SanctuaryCast backup JSON directly ({ books: { "Okubanza": { "1": { "1": "..." } } } })
    if (data.books && typeof data.books === 'object' && !Array.isArray(data.books)) {
      const sub = parseJsonBible(JSON.stringify(data.books));
      return { books: sub.books, format: 'JSON Bible', detectedName: detectedName || sub.detectedName };
    }

    const list = data.verses || data.resultset?.row || data.books;
    if (Array.isArray(list)) {
      const sub = parseJsonBible(JSON.stringify(list));
      return { books: sub.books, format: 'JSON Bible', detectedName: detectedName || sub.detectedName };
    }

    // Nested dictionary: { "Genesis": { "1": { "1": "In the beginning..." } } }
    for (const [bookKey, chapObj] of Object.entries(data as Record<string, unknown>)) {
      if (!chapObj || typeof chapObj !== 'object' || Array.isArray(chapObj)) continue;
      for (const [chKey, vObj] of Object.entries(chapObj as Record<string, unknown>)) {
        const ch = Number(chKey);
        if (!Number.isFinite(ch) || !vObj || typeof vObj !== 'object') continue;
        if (Array.isArray(vObj)) {
          vObj.forEach((vt, idx) => {
            if (typeof vt === 'string') addVerse(tree, bookKey, ch, idx + 1, vt);
          });
        } else {
          for (const [vKey, vVal] of Object.entries(vObj as Record<string, unknown>)) {
            if (typeof vVal === 'string') addVerse(tree, bookKey, ch, Number(vKey), vVal);
          }
        }
      }
    }
  }

  return { books: tree, format: 'JSON Bible', detectedName };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseDelimitedBible(text: string, isTsv: boolean): { books: BookTree; format: string } {
  const tree: BookTree = {};
  const delimiter = isTsv ? '\t' : ',';
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

  let bookCol = 0;
  let chapCol = 1;
  let verseCol = 2;
  let textCol = 3;
  let startIdx = 0;

  if (lines.length > 0) {
    const header = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());
    if (header.some((h) => ['book', 'b', 'book_name', 'chapter', 'c', 'verse', 'v', 'text', 't'].includes(h))) {
      startIdx = 1;
      const bi = header.findIndex((h) => ['book_name', 'book', 'b', 'book_id'].includes(h));
      const ci = header.findIndex((h) => ['chapter', 'c'].includes(h));
      const vi = header.findIndex((h) => ['verse', 'v'].includes(h));
      const ti = header.findIndex((h) => ['text', 't', 'scripture', 'content'].includes(h));
      if (bi >= 0) bookCol = bi;
      if (ci >= 0) chapCol = ci;
      if (vi >= 0) verseCol = vi;
      if (ti >= 0) textCol = ti;
    } else if (header.length >= 5 && /^\d+$/.test(header[0])) {
      // Scrollmapper id,b,c,v,t without header
      bookCol = 1;
      chapCol = 2;
      verseCol = 3;
      textCol = 4;
    }
  }

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = splitCsvLine(line, delimiter);
    if (cols.length < 4) continue;
    addVerse(tree, cols[bookCol], Number(cols[chapCol]), Number(cols[verseCol]), cols.slice(textCol).join(delimiter));
  }

  return { books: tree, format: isTsv ? 'TSV Spreadsheet' : 'CSV Spreadsheet' };
}

function parseSqlDumpBible(sqlText: string): { books: BookTree; format: string } {
  const tree: BookTree = {};
  // Matches typical SQL dumps: (book, chapter, verse, 'text') or (id, book, chapter, verse, 'text')
  const re = /\(\s*(?:\d+\s*,\s*)?(\d{1,3}|'[^']{1,40}')\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*'((?:\\'|''|[^'])*)'\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sqlText)) !== null) {
    const rawB = m[1].startsWith("'") ? m[1].slice(1, -1) : Number(m[1]);
    const ch = Number(m[2]);
    const vn = Number(m[3]);
    const txt = m[4].replace(/''/g, "'").replace(/\\'/g, "'").replace(/\\n/g, ' ');
    const mappedB =
      typeof rawB === 'number' && rawB >= 10 && MYBIBLE_BOOK_MAP[rawB] !== undefined
        ? MYBIBLE_BOOK_MAP[rawB]
        : rawB;
    addVerse(tree, mappedB, ch, vn, txt);
  }
  return { books: tree, format: 'SQL Dump' };
}

function parsePlainTextBible(text: string, ext: string): { books: BookTree; format: string } {
  const tree: BookTree = {};
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

  let currentBook = 'Psalms';
  let currentChapter = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('# ')) {
      const heading = line.replace(/^#+\s*/, '').trim();
      const headMatch = heading.match(/^([1-3]?\s*[A-Za-z][A-Za-z'’\s]+?)(?:\s+(\d+))?$/);
      if (headMatch) {
        const rawHead = headMatch[1].trim();
        const idx = getCanonicalBookIndex(rawHead);
        if (idx >= 0) {
          currentBook = CANONICAL_BOOKS.some((b) => b.name.toLowerCase() === rawHead.toLowerCase())
            ? resolveBookName(rawHead)
            : rawHead;
          if (headMatch[2]) currentChapter = Number(headMatch[2]);
        }
      }
      continue;
    }

    // Format 0: Pipe-delimited lines ("Gen|1|1|In the beginning..." or "10|1|1|..." or "1|1|1|...")
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length >= 4 && /^\d{1,3}$/.test(parts[1]) && /^\d{1,3}$/.test(parts[2])) {
        const rawBook = parts[0];
        const bookKey: string | number = /^\d{1,3}$/.test(rawBook)
          ? Number(rawBook) >= 10 && MYBIBLE_BOOK_MAP[Number(rawBook)] !== undefined
            ? MYBIBLE_BOOK_MAP[Number(rawBook)]
            : Number(rawBook)
          : rawBook;
        addVerse(tree, bookKey, Number(parts[1]), Number(parts[2]), parts.slice(3).join(' '));
        continue;
      }
    }

    // Format A: "John 3:16 For God so loved..." or "Yohana 3:16 Baitu..." or "Engeso z'Abakwenda 2:1 ..."
    const refMatch = line.match(
      /^([1-3]?\s*[A-Za-z][A-Za-z.'’\s]{1,28}?)\s+(\d+):(\d+)(?:\s*[-–]\s*\d+)?[\t\s:\-–]+(.+)$/,
    );
    if (refMatch) {
      addVerse(tree, refMatch[1], Number(refMatch[2]), Number(refMatch[3]), refMatch[4]);
      continue;
    }

    // Format B: Heading "Zabuli 23", "Okubanza 1", "Psalm 23" or "Chapter 3"
    const bookChapHeading = line.match(/^([1-3]?\s*[A-Za-z][A-Za-z'’\s]{1,28}?)\s+(\d{1,3})$/);
    if (bookChapHeading && getCanonicalBookIndex(bookChapHeading[1].trim()) >= 0) {
      const rawHead = bookChapHeading[1].trim();
      currentBook = CANONICAL_BOOKS.some((b) => b.name.toLowerCase() === rawHead.toLowerCase())
        ? resolveBookName(rawHead)
        : rawHead;
      currentChapter = Number(bookChapHeading[2]);
      continue;
    }
    const chapHeading = line.match(/^(?:chapter|esuura)\s+(\d+)$/i) || line.match(/^(\d{1,3})$/);
    if (chapHeading) {
      currentChapter = Number(chapHeading[1]);
      continue;
    }

    // Format C: "[16] For God so loved..." or "16 For God so loved..." under a heading
    const numMatch = line.match(/^\[?(\d{1,3})\]?[.)\t\s]+(.{3,})$/);
    if (numMatch) {
      addVerse(tree, currentBook, currentChapter, Number(numMatch[1]), numMatch[2]);
    }
  }

  return { books: tree, format: ext === 'vpl' ? 'VPL Verse-Per-Line' : `${ext.toUpperCase()} Text` };
}

/**
 * Smart passage parser for pasting/typing verses (e.g., Runyoro-Rutooro Ekitabu Ekirukwera)
 * directly from notes, pulpit Bible typing, or copied reading text.
 * Supports:
 * - Full references per line ("Yohana 3:16 Baitu Ruhanga...")
 * - Numbered lines ("1 Okubanza...", "16. Baitu...", "[16] Baitu...")
 * - Inline numbered paragraphs ("1 Okubanza Ruhanga... 2 Kandi ensi...")
 * - Plain unnumbered lines (auto-numbered from startVerse)
 */
export function parsePastedPassage(
  rawText: string,
  defaultBook: string,
  defaultChapter: number,
  startVerse = 1,
): Array<{ book: string; chapter: number; verse: number; text: string }> {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const results: Array<{ book: string; chapter: number; verse: number; text: string }> = [];
  const baseChap = Math.max(1, Math.floor(defaultChapter) || 1);
  let nextVerseNum = Math.max(1, Math.floor(startVerse) || 1);

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of rawLines) {
    // 1. Explicit full reference ("Yohana 3:16 Baitu Ruhanga..." or "John 3:16 ...")
    const refMatch = line.match(
      /^([1-3]?\s*[A-Za-z][A-Za-z.'’\s]{1,28}?)\s+(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*\d{1,3})?[\t\s:\-–]+(.+)$/,
    );
    if (refMatch && getCanonicalBookIndex(refMatch[1].trim()) >= 0) {
      const ch = Number(refMatch[2]);
      const vn = Number(refMatch[3]);
      const txt = cleanVerseText(refMatch[4]);
      if (txt) {
        results.push({ book: refMatch[1].trim(), chapter: ch, verse: vn, text: txt });
        nextVerseNum = vn + 1;
      }
      continue;
    }

    // 2. Inline numbered paragraph copied from web/app ("1 Okubanza... 2 Kandi ensi...")
    const inlineMatches = Array.from(
      line.matchAll(/(?:^|(?<=\s))(\d{1,3})[.)]?\s+(?=[A-ZÀ-Ý“‘"'\u2018\u201C])/g),
    );
    if (inlineMatches.length >= 2) {
      for (let i = 0; i < inlineMatches.length; i++) {
        const cur = inlineMatches[i];
        const vn = Number(cur[1]);
        const start = (cur.index || 0) + cur[0].length;
        const end = i + 1 < inlineMatches.length ? inlineMatches[i + 1].index || line.length : line.length;
        const txt = cleanVerseText(line.slice(start, end));
        if (vn >= 1 && vn <= 200 && txt) {
          results.push({ book: defaultBook, chapter: baseChap, verse: vn, text: txt });
          nextVerseNum = vn + 1;
        }
      }
      continue;
    }

    // 3. Numbered single line ("16 Baitu Ruhanga...", "16. ...", "[16] ...")
    const numMatch = line.match(/^\[?(\d{1,3})\]?[.)\t\s]+(.+)$/);
    if (numMatch) {
      const vn = Number(numMatch[1]);
      const txt = cleanVerseText(numMatch[2]);
      if (vn >= 1 && vn <= 200 && txt) {
        results.push({ book: defaultBook, chapter: baseChap, verse: vn, text: txt });
        nextVerseNum = vn + 1;
        continue;
      }
    }

    // 4. Plain unnumbered line (skip pure chapter headers like "Zabuli 23")
    const headerOnly = line.match(/^([1-3]?\s*[A-Za-z][A-Za-z'’\s]{1,28}?)\s+(\d{1,3})$/);
    if (headerOnly && getCanonicalBookIndex(headerOnly[1].trim()) >= 0 && rawLines.length > 1) {
      continue;
    }
    const plain = cleanVerseText(line);
    if (plain) {
      results.push({ book: defaultBook, chapter: baseChap, verse: nextVerseNum, text: plain });
      nextVerseNum += 1;
    }
  }

  return results;
}

function isRunyoroHint(text: string): boolean {
  return /\bnyo\b|\bttj\b|nyod|nyobrr|nyobsu|brr64|brr2008|runyoro|rutooro|rutoro|lunyoro|ekirukwera/i.test(
    text,
  );
}

async function parseSqliteBible(
  buffer: ArrayBuffer,
  ext: string,
  fileHint = '',
): Promise<{ books: BookTree; format: string; detectedName?: string; detectedLang?: string }> {
  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs({
    locateFile: (file: string) => (file === 'sql-wasm.wasm' ? '/sql-wasm.wasm' : `/${file}`),
  });
  const db = new SQL.Database(new Uint8Array(buffer));
  const tree: BookTree = {};
  let detectedName: string | undefined;
  let detectedLang: string | undefined;

  try {
    const tablesRes = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
    const tables = (tablesRes[0]?.values || []).map((r) => String(r[0]));

    // e-Sword (.bblx / .bbli): Bible(Book, Chapter, Verse, Scripture)
    // MySword / MyBible (.mybible / .SQLite3): verses(book_number, chapter, verse, text) + info(name, value)
    // OpenLP (.sqlite): verse(book_id, chapter, verse, text) + book(id, name)
    // Scrollmapper (.db/.sqlite): t_kjv / verses (b, c, v, t)
    const infoTable = tables.find((t) => /^(info|details|metadata)$/i.test(t));
    if (infoTable) {
      try {
        const metaRes = db.exec(`SELECT * FROM "${infoTable}" LIMIT 40`);
        if (metaRes[0]?.values?.length) {
          const cols = metaRes[0].columns.map((c) => c.toLowerCase());
          const keyIdx = cols.findIndex((c) => c === 'name' || c === 'key');
          const valIdx = cols.findIndex((c) => c === 'value' || c === 'val');
          if (keyIdx >= 0 && valIdx >= 0) {
            const kv = new Map<string, string>();
            for (const row of metaRes[0].values) {
              const k = String(row[keyIdx] || '').toLowerCase().trim();
              const v = String(row[valIdx] || '').trim();
              if (k && v) kv.set(k, v);
            }
            const desc = kv.get('description') || kv.get('title') || kv.get('name');
            if (desc) detectedName = cleanVerseText(desc).slice(0, 80) || undefined;
            const lang = kv.get('language') || kv.get('lang');
            if (lang) detectedLang = lang.toLowerCase().slice(0, 24);
          } else {
            const titleIdx = cols.findIndex((c) => c.includes('title') || c.includes('desc'));
            if (titleIdx >= 0) {
              detectedName = cleanVerseText(String(metaRes[0].values[0][titleIdx] || '')).slice(0, 80) || undefined;
            }
            const langIdx = cols.findIndex((c) => c.includes('lang'));
            if (langIdx >= 0) {
              detectedLang = String(metaRes[0].values[0][langIdx] || '').toLowerCase().slice(0, 24) || undefined;
            }
          }
        }
      } catch {
        // Optional metadata
      }
    }

    const useNativeNyo = isRunyoroHint(`${fileHint} ${detectedName || ''} ${detectedLang || ''}`);

    const bookNameLookup = new Map<number, string>();
    const bookTable = tables.find((t) => /^(book|books|books_all|key_english)$/i.test(t));
    if (bookTable) {
      try {
        const bRes = db.exec(`SELECT * FROM "${bookTable}"`);
        if (bRes[0]) {
          const cols = bRes[0].columns.map((c) => c.toLowerCase());
          const idIdx = cols.findIndex((c) => ['id', 'b', 'book_number', 'book_id', 'number'].includes(c));
          const nameIdx = cols.findIndex((c) => ['long_name', 'name', 'title', 'short_name', 'n'].includes(c));
          if (idIdx >= 0 && nameIdx >= 0) {
            for (const row of bRes[0].values) {
              const nm = cleanVerseText(String(row[nameIdx] || ''));
              if (nm) bookNameLookup.set(Number(row[idIdx]), nm);
            }
          }
        }
      } catch {
        // Fallback to canonical book numbering
      }
    }

    const verseTable = tables.find((t) => /^(bible|verses|verse|t_[a-z0-9_]+|scripture)$/i.test(t));
    if (!verseTable) {
      throw new Error('No recognizable Bible verse table found in this SQLite database.');
    }

    const vRes = db.exec(`SELECT * FROM "${verseTable}"`);
    if (vRes[0]) {
      const cols = vRes[0].columns.map((c) => c.toLowerCase());
      const bIdx = cols.findIndex((c) => ['book', 'book_number', 'book_id', 'b'].includes(c));
      const cIdx = cols.findIndex((c) => ['chapter', 'c'].includes(c));
      const vIdx = cols.findIndex((c) => ['verse', 'v'].includes(c));
      const tIdx = cols.findIndex((c) => ['scripture', 'text', 't', 'content'].includes(c));
      if (bIdx < 0 || cIdx < 0 || vIdx < 0 || tIdx < 0) {
        throw new Error('Could not locate Book/Chapter/Verse/Text columns in SQLite table.');
      }

      // Detect MyBible numbering (uses 10=Gen, 230=Psa, 470=Matt, 730=Rev)
      let maxBookNum = 0;
      for (let i = 0; i < Math.min(vRes[0].values.length, 400); i++) {
        const bn = Number(vRes[0].values[i][bIdx]);
        if (bn > maxBookNum) maxBookNum = bn;
      }
      if (vRes[0].values.length > 0) {
        const lastBn = Number(vRes[0].values[vRes[0].values.length - 1][bIdx]);
        if (lastBn > maxBookNum) maxBookNum = lastBn;
      }
      const isMyBibleNumbering = maxBookNum >= 100;

      for (const row of vRes[0].values) {
        const rawB = Number(row[bIdx]);
        let resolvedB: string | number = bookNameLookup.get(rawB) || rawB;
        if (!bookNameLookup.has(rawB)) {
          if (isMyBibleNumbering && MYBIBLE_BOOK_MAP[rawB] !== undefined) {
            resolvedB = MYBIBLE_BOOK_MAP[rawB];
          }
          if (
            useNativeNyo &&
            typeof resolvedB === 'number' &&
            resolvedB >= 1 &&
            resolvedB <= RUNYORO_RUTOORO_BOOKS.length
          ) {
            resolvedB = RUNYORO_RUTOORO_BOOKS[resolvedB - 1].nyo;
          }
        }
        addVerse(tree, resolvedB, Number(row[cIdx]), Number(row[vIdx]), String(row[tIdx] || ''));
      }
    }
  } finally {
    db.close();
  }

  return {
    books: tree,
    format:
      ext === 'bblx' || ext === 'bbli'
        ? `e-Sword SQLite (.${ext})`
        : ext === 'sqlite3'
          ? 'MyBible SQLite (.SQLite3)'
          : `SQLite Bible (.${ext})`,
    detectedName,
    detectedLang,
  };
}

export async function parseBibleFile(file: File): Promise<BibleTranslation> {
  const fileName = file.name;
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const ext = (fileName.split('.').pop() || 'txt').toLowerCase();

  let books: BookTree = {};
  let format = ext.toUpperCase();
  let detectedName: string | undefined;
  let detectedLang: string | undefined;

  if (ext === 'exe' || ext === 'msi' || ext === 'dll') {
    throw new Error(
      `"${fileName}" is a Windows installer/program, not a Bible text or database file. Extract or export the Bible first as .SQLite3, .zip, .xml (OSIS/Zefania/OpenSong), .usfm, .bblx, .fsb, .json, .sql, or use Paste Verses.`,
    );
  }

  if (['sqlite', 'sqlite3', 'db', 'bblx', 'bbli', 'mybible'].includes(ext)) {
    const buffer = await file.arrayBuffer();
    const res = await parseSqliteBible(buffer, ext, baseName);
    books = res.books;
    format = res.format;
    detectedName = res.detectedName;
    detectedLang = res.detectedLang;
  } else if (['zip', 'epub', 'docx'].includes(ext)) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    format = ext === 'docx' ? 'Word Document (.docx)' : ext === 'epub' ? 'EPUB Archive' : 'ZIP Bible Archive';
    const entries = Object.values(zip.files).filter((f) => !f.dir);

    for (const entry of entries) {
      const innerExt = (entry.name.split('.').pop() || '').toLowerCase();
      if (ext === 'docx' && entry.name === 'word/document.xml') {
        const xml = decodeTextBuffer(await entry.async('arraybuffer'));
        const stripped = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
        mergeTrees(books, parsePlainTextBible(stripped, 'docx').books);
      } else if (['sqlite', 'sqlite3', 'db', 'bblx', 'bbli', 'mybible'].includes(innerExt)) {
        try {
          const buf = await entry.async('arraybuffer');
          const res = await parseSqliteBible(buf, innerExt, `${baseName} ${entry.name}`);
          mergeTrees(books, res.books);
          if (!detectedName && res.detectedName) detectedName = res.detectedName;
          if (!detectedLang && res.detectedLang) detectedLang = res.detectedLang;
          format = `ZIP · ${res.format}`;
        } catch {
          // Skip commentary/dictionary auxiliary sqlite inside archive
        }
      } else if (['usfm', 'sfm'].includes(innerExt)) {
        mergeTrees(books, parseUsfmBible(decodeTextBuffer(await entry.async('arraybuffer'))).books);
      } else if (['xml', 'osis', 'usfx', 'usx', 'xmm'].includes(innerExt)) {
        const res = parseXmlBible(decodeTextBuffer(await entry.async('arraybuffer')));
        mergeTrees(books, res.books);
        if (!detectedName && res.detectedName) detectedName = res.detectedName;
      } else if (innerExt === 'json' || innerExt === 'fsb') {
        try {
          const res = parseJsonBible(decodeTextBuffer(await entry.async('arraybuffer')));
          mergeTrees(books, res.books);
          if (!detectedName && res.detectedName) detectedName = res.detectedName;
          if (innerExt === 'fsb') format = 'ZIP · FreeShow Bible (.fsb)';
        } catch {
          // Skip non-bible json inside archive
        }
      } else if (innerExt === 'sql') {
        mergeTrees(books, parseSqlDumpBible(decodeTextBuffer(await entry.async('arraybuffer'))).books);
      } else if (['csv', 'tsv'].includes(innerExt)) {
        mergeTrees(
          books,
          parseDelimitedBible(decodeTextBuffer(await entry.async('arraybuffer')), innerExt === 'tsv').books,
        );
      } else if (['txt', 'vpl', 'md', 'xhtml', 'html'].includes(innerExt)) {
        const content = decodeTextBuffer(await entry.async('arraybuffer')).replace(/<[^>]+>/g, ' ');
        mergeTrees(books, parsePlainTextBible(content, innerExt).books);
      }
    }
  } else {
    const rawBuffer = await file.arrayBuffer();
    const head = new Uint8Array(rawBuffer.slice(0, 4));
    if (head.length >= 2 && head[0] === 0x4d && head[1] === 0x5a) {
      throw new Error(
        `"${fileName}" contains a Windows binary executable (MZ header), not a readable Bible file. Please import .SQLite3, .zip, .xml, .usfm, .bblx, .fsb, .json, .sql, or use Paste Verses.`,
      );
    }
    const text = decodeTextBuffer(rawBuffer);
    const trimmed = text.replace(/^\uFEFF/, '').trimStart();
    if (['xml', 'osis', 'usfx', 'usx', 'xmm'].includes(ext) || trimmed.startsWith('<?xml') || trimmed.startsWith('<osis') || trimmed.startsWith('<XMLBIBLE') || trimmed.startsWith('<bible')) {
      const res = parseXmlBible(text);
      books = res.books;
      format = res.format;
      detectedName = res.detectedName;
    } else if (['usfm', 'sfm'].includes(ext) || /^\\id\s+[A-Z0-9]{2,4}/m.test(trimmed)) {
      const res = parseUsfmBible(text);
      books = res.books;
      format = res.format;
    } else if (ext === 'fsb' || ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const res = parseJsonBible(text);
      books = res.books;
      format = ext === 'fsb' ? 'FreeShow Bible (.fsb)' : res.format;
      detectedName = res.detectedName;
    } else if (ext === 'sql' || /\bINSERT\s+INTO\b/i.test(trimmed.slice(0, 4000))) {
      const res = parseSqlDumpBible(text);
      books = res.books;
      format = res.format;
    } else if (ext === 'csv' || ext === 'tsv') {
      const res = parseDelimitedBible(text, ext === 'tsv');
      books = res.books;
      format = res.format;
    } else {
      const res = parsePlainTextBible(text, ext);
      books = res.books;
      format = res.format;
    }
  }

  const verseCount = countTree(books);
  if (verseCount === 0) {
    throw new Error(
      `No verses were recognized in "${fileName}". Try MyBible (.SQLite3 or .zip), FreeShow (.fsb), SQL dump (.sql), OSIS/Zefania/OpenSong XML, USFM, JSON, CSV/TSV, e-Sword (.bblx/.bbli), or Verse-Per-Line TXT (e.g. "Yohana 3:16 ...").`,
    );
  }

  const isNyo = isRunyoroHint(`${baseName} ${detectedName || ''} ${detectedLang || ''}`);
  const code = isNyo
    ? 'NYO'
    : baseName
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 6) || 'CUSTOM';

  return {
    id: `imp_${Date.now()}_${code.toLowerCase()}`,
    code,
    name: detectedName || (isNyo ? 'Ekitabu Ekirukwera (Runyoro-Rutooro)' : baseName.replace(/[_-]+/g, ' ')),
    language: isNyo ? 'Runyoro-Rutooro' : detectedLang || 'Custom',
    format,
    isBundled: false,
    verseCount,
    books,
    importedAt: Date.now(),
  };
}

/**
 * Extract inline scripture references like "John 3:16", "Psalm 23:1-4", "1 Cor 13:4-7"
 * from sermon notes so worship leaders can generate one-click live cues.
 */
export interface ParsedReference {
  raw: string;
  book: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}

export function extractScriptureReferences(text: string): ParsedReference[] {
  const results: ParsedReference[] = [];
  const seen = new Set<string>();
  const regex = /\b([1-3]?\s?[A-Za-z]{2,16}(?:\s+of\s+[A-Za-z]+)?)\s+(\d{1,3}):(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\b/g;

  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const resolved = resolveBookName(m[1]);
    if (!CANONICAL_BOOKS.some((b) => b.name === resolved)) continue;
    const chapter = Number(m[2]);
    const startVerse = Number(m[3]);
    const endVerse = m[4] ? Math.max(startVerse, Number(m[4])) : startVerse;
    const key = `${resolved}|${chapter}|${startVerse}|${endVerse}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      raw: endVerse > startVerse ? `${resolved} ${chapter}:${startVerse}-${endVerse}` : `${resolved} ${chapter}:${startVerse}`,
      book: resolved,
      chapter,
      startVerse,
      endVerse,
    });
  }
  return results;
}

export function generateSampleBibleFile(kind: 'osis' | 'zefania' | 'usfm' | 'json' | 'csv' | 'vpl'): {
  filename: string;
  content: string;
  mime: string;
} {
  switch (kind) {
    case 'osis':
      return {
        filename: 'sample_bible_osis.xml',
        mime: 'application/xml',
        content: `<?xml version="1.0" encoding="UTF-8"?>
<osis xmlns="http://www.bibletechnologies.net/2003/OSIS/namespace">
  <osisText osisIDWork="SAMPLE_OSIS" xml:lang="en">
    <header><work osisWork="SAMPLE_OSIS"><title>Sample OSIS Worship Edition</title></work></header>
    <div type="book" osisID="Ps">
      <chapter osisID="Ps.23">
        <verse osisID="Ps.23.1">The LORD is my shepherd; I shall not want.</verse>
        <verse osisID="Ps.23.2">He maketh me to lie down in green pastures: he leadeth me beside the still waters.</verse>
        <verse osisID="Ps.23.3">He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake.</verse>
      </chapter>
    </div>
    <div type="book" osisID="John">
      <chapter osisID="John.3">
        <verse osisID="John.3.16">For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.</verse>
      </chapter>
    </div>
  </osisText>
</osis>`,
      };
    case 'zefania':
      return {
        filename: 'sample_bible_zefania.xml',
        mime: 'application/xml',
        content: `<?xml version="1.0" encoding="UTF-8"?>
<XMLBIBLE biblename="Sample Zefania Edition">
  <BIBLEBOOK bnumber="19" bname="Psalms">
    <CHAPTER cnumber="100">
      <VERS vnumber="4">Enter into his gates with thanksgiving, and into his courts with praise: be thankful unto him, and bless his name.</VERS>
      <VERS vnumber="5">For the LORD is good; his mercy is everlasting; and his truth endureth to all generations.</VERS>
    </CHAPTER>
  </BIBLEBOOK>
</XMLBIBLE>`,
      };
    case 'usfm':
      return {
        filename: 'sample_psalm.usfm',
        mime: 'text/plain',
        content: `\\id PSA Sample USFM
\\h Psalms
\\c 121
\\p
\\v 1 I will lift up my eyes to the hills. Where does my help come from?
\\v 2 My help comes from the Lord, who made heaven and earth.
\\v 3 He will not let your foot slip; he who watches over you will not slumber.`,
      };
    case 'json':
      return {
        filename: 'sample_bible.json',
        mime: 'application/json',
        content: JSON.stringify(
          {
            name: 'Sample JSON Bible',
            verses: [
              { book: 'Romans', chapter: 8, verse: 28, text: 'And we know that in all things God works for the good of those who love him.' },
              { book: 'Philippians', chapter: 4, verse: 13, text: 'I can do all this through him who gives me strength.' },
            ],
          },
          null,
          2,
        ),
      };
    case 'csv':
      return {
        filename: 'sample_bible.csv',
        mime: 'text/csv',
        content: `book,chapter,verse,text\n"Isaiah",40,31,"But those who hope in the LORD will renew their strength."\n"Matthew",11,28,"Come to me, all you who are weary and burdened, and I will give you rest."`,
      };
    case 'vpl':
    default:
      return {
        filename: 'sample_bible_vpl.txt',
        mime: 'text/plain',
        content: `John 14:27 Peace I leave with you; my peace I give you.\nHebrews 11:1 Now faith is confidence in what we hope for and assurance about what we do not see.\nProverbs 3:5 Trust in the LORD with all your heart and lean not on your own understanding.`,
      };
  }
}
