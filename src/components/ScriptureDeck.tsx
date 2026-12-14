import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  CloudDownload,
  Download,
  FileUp,
  Globe,
  List,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { BibleTranslation, SermonCue, SlidePayload } from '../types';
import { makeSafeId } from '../types';
import {
  buildCompleteBookList,
  BUNDLED_CATALOG_SOURCE,
  BUNDLED_TRANSLATIONS,
  convertBooksToRunyoroRutooro,
  findMatchingBookKey,
  getBookTestament,
  getCanonicalChapterCount,
  getEnglishBookHint,
  isBundledBibleFull,
  RUNYORO_RUTOORO_BOOKS,
  sortBookNames,
  SUPPORTED_EXTENSIONS,
  type BundledBibleId,
} from '../lib/bibleData';
import {
  cleanEntireTranslation,
  cleanVerseText,
  generateSampleBibleFile,
  parseBibleFile,
  parsePastedPassage,
} from '../lib/bibleParser';

interface ScriptureDeckProps {
  translations: BibleTranslation[];
  activeTransId: string;
  secondaryTransId: string;
  hiddenBundledIds?: string[];
  hydratingBibleIds?: string[];
  onHideBundledTranslation?: (id: string) => void;
  onRestoreBundledTranslation?: (id: string) => void;
  onRequestHydrateBundled?: (id: string) => void;
  onChangeActiveTrans: (id: string) => void;
  onChangeSecondaryTrans: (id: string) => void;
  onImportTranslation: (translation: BibleTranslation) => Promise<void>;
  onUpdateTranslation: (updated: BibleTranslation) => Promise<void>;
  onDeleteTranslation: (id: string) => Promise<void>;
  autoLive: boolean;
  onStageSlide: (slide: SlidePayload, forceLive?: boolean) => void;
  onAddCue: (cue: SermonCue) => void;
  activeSlideId: string;
  previewSlideId: string;
  onShowToast: (msg: string) => void;
  isDualActive?: boolean;
  onToggleDualBible?: (enabled: boolean, nextSecondaryId?: string, updatedSlide?: SlidePayload) => void;
}

const ONLINE_CODES = [
  { code: 'kjv', label: 'KJV' },
  { code: 'web', label: 'WEB' },
  { code: 'asv', label: 'ASV' },
  { code: 'bbe', label: 'BBE' },
  { code: 'ylt', label: 'YLT' },
  { code: 'darby', label: 'Darby' },
  { code: 'oeb-us', label: 'OEB' },
];

interface CatalogBibleEntry {
  id: string;
  code: string;
  name: string;
  englishName: string;
  language: string;
  languageName: string;
  languageEnglishName: string;
  books: number;
  chapters: number;
  verses: number;
  direction: 'ltr' | 'rtl';
  publicDomain: boolean;
}

const CATALOG_GROUPS = [
  { id: 'featured', label: 'Featured' },
  { id: 'eng', label: 'English' },
  { id: 'east-africa', label: 'East Africa' },
  { id: 'fra', label: 'French' },
  { id: 'spa', label: 'Spanish' },
  { id: 'por', label: 'Portuguese' },
  { id: 'all', label: 'All Languages' },
] as const;

function isOtBook(name: string): boolean {
  return getBookTestament(name) === 'OT';
}
function isNtBook(name: string): boolean {
  return getBookTestament(name) === 'NT';
}

function cleanDisplayName(name: string): string {
  return name.split('(')[0].replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function getSafeVerseText(raw: string, isBundled?: boolean): string {
  if (isBundled) return raw;
  return cleanVerseText(raw);
}

const READING_SIZE_CLASSES_SANS = [
  'text-[14px]',
  'text-[16px]',
  'text-[19px]',
  'text-[22px]',
] as const;

const READING_SIZE_CLASSES_SERIF = [
  'text-[15px]',
  'text-[17px]',
  'text-[20px]',
  'text-[23px]',
] as const;

const READING_SIZE_PX_LABELS = ['14', '16', '19', '22'] as const;

function readStoredFont(): 'sans' | 'serif' {
  try {
    return window.localStorage.getItem('sc_bible_reading_font') === 'serif' ? 'serif' : 'sans';
  } catch {
    return 'sans';
  }
}

function readStoredSize(): 0 | 1 | 2 | 3 {
  try {
    const n = Number(window.localStorage.getItem('sc_bible_reading_size'));
    if (n === 0 || n === 1 || n === 2 || n === 3) return n;
  } catch {
    // Ignore storage error
  }
  return 1;
}

function readStoredViewMode(): 'cards' | 'reader' {
  try {
    return window.localStorage.getItem('sc_bible_view_mode') === 'reader' ? 'reader' : 'cards';
  } catch {
    return 'cards';
  }
}

export function ScriptureDeck({
  translations,
  activeTransId,
  secondaryTransId,
  hiddenBundledIds = [],
  hydratingBibleIds = [],
  onHideBundledTranslation,
  onRestoreBundledTranslation,
  onRequestHydrateBundled,
  onChangeActiveTrans,
  onChangeSecondaryTrans,
  onImportTranslation,
  onUpdateTranslation,
  onDeleteTranslation,
  autoLive,
  onStageSlide,
  onAddCue,
  activeSlideId,
  previewSlideId,
  onShowToast,
  isDualActive = false,
  onToggleDualBible,
}: ScriptureDeckProps) {
  const activeTrans =
    translations.find((t) => t.id === activeTransId) || translations[0];
  const secondaryTrans = translations.find(
    (t) => t.id === secondaryTransId && t.id !== activeTrans?.id,
  );

  // Always include all 66 canonical books in every version & dropdown (plus any extra books present)
  const availableBooks = useMemo(
    () => buildCompleteBookList(activeTrans),
    [activeTrans],
  );
  const loadedBookCount = useMemo(
    () => Object.keys(activeTrans?.books || {}).length,
    [activeTrans],
  );
  const isHydratingActive = Boolean(activeTrans && hydratingBibleIds.includes(activeTrans.id));
  const hiddenBundledList = useMemo(
    () => BUNDLED_TRANSLATIONS.filter((b) => hiddenBundledIds.includes(b.id)),
    [hiddenBundledIds],
  );
  const [showRestoreBar, setShowRestoreBar] = useState(false);
  const [confirmRemoveTrans, setConfirmRemoveTrans] = useState<BibleTranslation | null>(null);

  const hasOtBooks = useMemo(
    () => availableBooks.some((b) => isOtBook(b)),
    [availableBooks],
  );
  const hasNtBooks = useMemo(
    () => availableBooks.some((b) => isNtBook(b)),
    [availableBooks],
  );
  const showTestamentTabs = hasOtBooks && hasNtBooks;

  const [selectedBook, setSelectedBook] = useState<string>(
    availableBooks.includes('Psalms') ? 'Psalms' : availableBooks[0] || '',
  );
  const [selectedChapter, setSelectedChapter] = useState<number>(23);
  const [selectedVerse, setSelectedVerse] = useState<number>(1);
  const [selectedEndVerse, setSelectedEndVerse] = useState<number>(0); // 0 = single verse
  const [focusedVerse, setFocusedVerse] = useState<number | null>(null);
  const [selectedRange, setSelectedRange] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [testamentFilter, setTestamentFilter] = useState<'all' | 'OT' | 'NT'>('all');
  const [readingFont, setReadingFont] = useState<'sans' | 'serif'>(readStoredFont);
  const [readingSize, setReadingSize] = useState<0 | 1 | 2 | 3>(readStoredSize);
  const [viewMode, setViewMode] = useState<'cards' | 'reader'>(readStoredViewMode);

  // Built-in chapter Read Aloud (Web Speech API)
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingVerseNum, setSpeakingVerseNum] = useState<number | null>(null);
  const speechAbortRef = useRef(false);

  // Inline single-verse editor for imported / pasted Bibles
  const [editingVerseNum, setEditingVerseNum] = useState<number | null>(null);
  const [editVerseDraft, setEditVerseDraft] = useState('');
  const [editVerseSaving, setEditVerseSaving] = useState(false);

  // Post-import confirmation banner showing a sample cleaned verse
  const [lastImportSummary, setLastImportSummary] = useState<{
    id: string;
    code: string;
    name: string;
    format: string;
    bookCount: number;
    verseCount: number;
    sampleRef: string;
    sampleText: string;
    hasEnglishBookNames: boolean;
  } | null>(null);

  const [cleaningId, setCleaningId] = useState<string | null>(null);

  // Importer, Paste Verses (Runyoro-Rutooro NYO), & Online Offline-Pack Catalog drawers
  const [showImporter, setShowImporter] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const [showPasteDrawer, setShowPasteDrawer] = useState(false);
  const [pasteTargetId, setPasteTargetId] = useState<string>('nyo_custom');
  const [pasteBook, setPasteBook] = useState<string>('Zabuli');
  const [pasteChapter, setPasteChapter] = useState<number>(23);
  const [pasteStartVerse, setPasteStartVerse] = useState<number>(1);
  const [pasteRawText, setPasteRawText] = useState<string>('');
  const [pasteBusy, setPasteBusy] = useState<boolean>(false);
  const [nynQuickBusy, setNynQuickBusy] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');

  // Online full-Bible catalog state (1,500+ free translations for offline use)
  const [catalogGroup, setCatalogGroup] = useState<string>('featured');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogItems, setCatalogItems] = useState<CatalogBibleEntry[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogMatched, setCatalogMatched] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Inline rename state for imported Bibles (shared between header and library drawer)
  const [editingTransId, setEditingTransId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Online full-bible lookup state
  const [onlineRef, setOnlineRef] = useState('');
  const [onlineCode, setOnlineCode] = useState('kjv');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineResults, setOnlineResults] = useState<
    Array<{ book: string; chapter: number; verse: number; text: string }>
  >([]);
  const [onlineLabel, setOnlineLabel] = useState('');
  const [onlineError, setOnlineError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const verseListScrollRef = useRef<HTMLDivElement>(null);
  const verseNodeRefs = useRef<Map<number, HTMLElement>>(new Map());

  // Persist reading preferences
  useEffect(() => {
    try {
      window.localStorage.setItem('sc_bible_reading_font', readingFont);
    } catch {
      // Ignore
    }
  }, [readingFont]);

  useEffect(() => {
    try {
      window.localStorage.setItem('sc_bible_reading_size', String(readingSize));
    } catch {
      // Ignore
    }
  }, [readingSize]);

  useEffect(() => {
    try {
      window.localStorage.setItem('sc_bible_view_mode', viewMode);
    } catch {
      // Ignore
    }
  }, [viewMode]);

  const stopReadAloud = () => {
    speechAbortRef.current = true;
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setIsSpeaking(false);
    setSpeakingVerseNum(null);
  };

  useEffect(() => {
    return () => {
      speechAbortRef.current = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  // Ensure non-English or single-testament imported Bibles are never hidden by an active OT/NT filter
  useEffect(() => {
    if (testamentFilter === 'OT' && !hasOtBooks) {
      setTestamentFilter('all');
    } else if (testamentFilter === 'NT' && !hasNtBooks) {
      setTestamentFilter('all');
    }
  }, [testamentFilter, hasOtBooks, hasNtBooks]);

  // Fetch free offline Bible catalog when drawer is opened or filter/search changes
  useEffect(() => {
    if (!showCatalog) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      setCatalogError('');
      try {
        const params = new URLSearchParams({
          group: catalogGroup,
          limit: catalogSearch.trim() ? '80' : '45',
        });
        if (catalogSearch.trim()) params.set('q', catalogSearch.trim());
        const resp = await fetch(`/api/bible/catalog?${params.toString()}`);
        const data = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setCatalogError(data.error || 'Could not load online Bible catalog.');
          setCatalogItems([]);
          return;
        }
        setCatalogTotal(Number(data.totalAvailable || 0));
        setCatalogMatched(Number(data.matched || 0));
        setCatalogItems(Array.isArray(data.translations) ? data.translations : []);
      } catch {
        if (!cancelled) {
          setCatalogError('Online Bible catalog unreachable. Check your internet connection or import a local file.');
          setCatalogItems([]);
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }, catalogSearch.trim() ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showCatalog, catalogGroup, catalogSearch]);

  // Keep selected book & chapter valid whenever active translation switches (preserving canonical slot across all 66 books)
  useEffect(() => {
    if (!activeTrans) return;
    setSelectedRange([]);
    setEditingTransId(null);
    const fullBooks = buildCompleteBookList(activeTrans);
    if (fullBooks.length === 0) return;

    if (!fullBooks.includes(selectedBook)) {
      const matched = findMatchingBookKey(activeTrans.books, selectedBook);
      const nextBook =
        matched ||
        fullBooks.find((b) => getEnglishBookHint(b) === (getEnglishBookHint(selectedBook) || selectedBook)) ||
        fullBooks[0];
      const maxCh = Math.max(
        getCanonicalChapterCount(nextBook),
        ...Object.keys(activeTrans.books[nextBook] || {}).map(Number).filter(Number.isFinite),
        1,
      );
      setSelectedBook(nextBook);
      setSelectedChapter((prev) => (prev >= 1 && prev <= maxCh ? prev : 1));
      return;
    }

    const maxCh = Math.max(
      getCanonicalChapterCount(selectedBook),
      ...Object.keys(activeTrans.books[selectedBook] || {}).map(Number).filter(Number.isFinite),
      1,
    );
    if (selectedChapter < 1 || selectedChapter > maxCh) {
      setSelectedChapter(1);
    }
  }, [activeTrans?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredBooks = useMemo(() => {
    if (testamentFilter === 'all') return availableBooks;
    const matches = availableBooks.filter((b) =>
      testamentFilter === 'OT' ? isOtBook(b) : isNtBook(b),
    );
    return matches.length > 0 ? matches : availableBooks;
  }, [availableBooks, testamentFilter]);

  const effectiveBook = availableBooks.includes(selectedBook)
    ? selectedBook
    : availableBooks[0] || '';

  const chapters = useMemo(() => {
    const chObj = activeTrans?.books?.[effectiveBook] || {};
    const existing = Object.keys(chObj)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 1);
    const canonicalCount = getCanonicalChapterCount(effectiveBook);
    const maxCh = Math.max(canonicalCount, existing.length > 0 ? Math.max(...existing) : 0);
    if (maxCh <= 0) return existing.sort((a, b) => a - b);
    const set = new Set<number>(existing);
    for (let i = 1; i <= maxCh; i++) set.add(i);
    return Array.from(set).sort((a, b) => a - b);
  }, [activeTrans, effectiveBook]);

  const effectiveChapter = chapters.includes(selectedChapter)
    ? selectedChapter
    : chapters[0] || 1;

  const verses = useMemo(() => {
    const vObj = activeTrans?.books?.[effectiveBook]?.[effectiveChapter] || {};
    return Object.entries(vObj)
      .map(([k, raw]) => ({
        number: Number(k),
        text: getSafeVerseText(raw, activeTrans?.isBundled),
      }))
      .filter((v) => Number.isFinite(v.number) && v.text.length > 0)
      .sort((a, b) => a.number - b.number);
  }, [activeTrans, effectiveBook, effectiveChapter]);

  const effectiveVerse = useMemo(() => {
    if (verses.length === 0) return 1;
    if (verses.some((v) => v.number === selectedVerse)) return selectedVerse;
    return verses[0].number;
  }, [verses, selectedVerse]);

  const effectiveEndVerse = useMemo(() => {
    if (selectedEndVerse <= effectiveVerse) return 0;
    if (verses.some((v) => v.number === selectedEndVerse)) return selectedEndVerse;
    return 0;
  }, [verses, effectiveVerse, selectedEndVerse]);

  const otBooksList = useMemo(
    () => availableBooks.filter((b) => isOtBook(b)),
    [availableBooks],
  );
  const ntBooksList = useMemo(
    () => availableBooks.filter((b) => isNtBook(b)),
    [availableBooks],
  );
  const otherBooksList = useMemo(
    () => availableBooks.filter((b) => !isOtBook(b) && !isNtBook(b)),
    [availableBooks],
  );

  // Stop speech & inline editing when passage or translation changes
  useEffect(() => {
    stopReadAloud();
    setEditingVerseNum(null);
    setEditVerseDraft('');
  }, [activeTrans?.id, effectiveBook, effectiveChapter]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrollToVerse = (verseNum: number) => {
    window.requestAnimationFrame(() => {
      const node = verseNodeRefs.current.get(verseNum);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const localSearchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2 || !activeTrans) return [];
    const hits: Array<{ book: string; chapter: number; verse: number; text: string }> = [];
    const sortedBooks = sortBookNames(Object.keys(activeTrans.books || {}));
    for (const book of sortedBooks) {
      const chaps = activeTrans.books[book];
      const sortedChaps = Object.keys(chaps)
        .map(Number)
        .sort((a, b) => a - b);
      for (const chNum of sortedChaps) {
        const vMap = chaps[chNum];
        const sortedVerses = Object.keys(vMap)
          .map(Number)
          .sort((a, b) => a - b);
        for (const vNum of sortedVerses) {
          const text = getSafeVerseText(vMap[vNum], activeTrans.isBundled);
          const refStr = `${book} ${chNum}:${vNum}`.toLowerCase();
          if (refStr.includes(q) || text.toLowerCase().includes(q)) {
            hits.push({ book, chapter: chNum, verse: vNum, text });
            if (hits.length >= 50) return hits;
          }
        }
      }
    }
    return hits;
  }, [activeTrans, searchQuery]);

  const handleSelectTranslation = (t: BibleTranslation, resetSearch = false) => {
    onChangeActiveTrans(t.id);
    setOnlineResults([]);
    setOnlineError('');
    setOnlineLabel('');
    setSelectedRange([]);
    if (resetSearch) {
      setSearchQuery('');
      setTestamentFilter('all');
    }
    const books = sortBookNames(Object.keys(t.books || {}));
    if (books.length > 0) {
      const matched = !resetSearch ? findMatchingBookKey(t.books, effectiveBook) : null;
      const nextBook = matched || books[0];
      const chaps = Object.keys(t.books[nextBook] || {})
        .map(Number)
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      setSelectedBook(nextBook);
      setSelectedChapter(
        !resetSearch && matched && chaps.includes(effectiveChapter)
          ? effectiveChapter
          : chaps[0] || 1,
      );
    }
  };

  const startRename = (t: BibleTranslation) => {
    setEditingTransId(t.id);
    setEditCode(t.code);
    setEditName(cleanDisplayName(t.name));
  };

  const commitRename = async (t: BibleTranslation) => {
    const cleanCode = editCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12);
    const cleanName = editName.trim().slice(0, 80);
    if (!cleanCode || !cleanName) return;
    setEditSaving(true);
    try {
      await onUpdateTranslation({
        ...t,
        code: cleanCode,
        name: cleanName,
      });
      setEditingTransId(null);
      onShowToast(`Updated translation to ${cleanCode} · ${cleanName}`);
    } finally {
      setEditSaving(false);
    }
  };

  const buildVerseSlide = (
    book: string,
    chapter: number,
    verseNum: number,
    text: string,
    transCode = activeTrans.code,
    transName = cleanDisplayName(activeTrans.name),
  ): SlidePayload => {
    const secBook = findMatchingBookKey(secondaryTrans?.books, book);
    const rawSec = secBook ? secondaryTrans?.books?.[secBook]?.[chapter]?.[verseNum] || '' : '';
    const secText = rawSec ? getSafeVerseText(rawSec, secondaryTrans?.isBundled) : '';
    return {
      id: `v_${transCode}_${book}_${chapter}_${verseNum}`.replace(/\s+/g, '_'),
      kind: 'verse',
      title: `${book} ${chapter}:${verseNum}`,
      body: text,
      subtitle: `${transCode} · ${transName}`,
      verseNumber: verseNum,
      translationCode: transCode,
      secondaryBody: secText || undefined,
      secondaryLabel: secondaryTrans
        ? `${secondaryTrans.code} · ${cleanDisplayName(secondaryTrans.name)}`
        : undefined,
    };
  };

  const pushVerse = (
    book: string,
    chapter: number,
    verseNum: number,
    text: string,
    _forceLive?: boolean,
    transCode?: string,
    transName?: string,
  ) => {
    setSelectedVerse(verseNum);
    const slide = buildVerseSlide(book, chapter, verseNum, text, transCode, transName);
    onStageSlide(slide, true); // Always single-click live projection with paired dual translation
  };

  const stepVerseLive = (dir: -1 | 1) => {
    if (!activeTrans || !effectiveBook) return;
    const bookMap = activeTrans.books?.[effectiveBook];
    if (!bookMap) return;
    const chapNums = Object.keys(bookMap)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    if (chapNums.length === 0) return;

    const curCh = effectiveChapter;
    const curVerseMap = bookMap[curCh] || {};
    const vNums = Object.keys(curVerseMap)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    if (vNums.length === 0) return;

    const curIdx = vNums.indexOf(selectedVerse);
    const nextIdx = curIdx < 0 ? (dir > 0 ? 0 : vNums.length - 1) : curIdx + dir;

    let targetCh = curCh;
    let targetV = vNums[0];

    if (nextIdx >= 0 && nextIdx < vNums.length) {
      targetV = vNums[nextIdx];
    } else {
      const chIdx = chapNums.indexOf(curCh);
      const nextChIdx = chIdx + dir;
      if (nextChIdx < 0 || nextChIdx >= chapNums.length) return;
      targetCh = chapNums[nextChIdx];
      const nextMap = bookMap[targetCh] || {};
      const nextVs = Object.keys(nextMap)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
      if (nextVs.length === 0) return;
      targetV = dir > 0 ? nextVs[0] : nextVs[nextVs.length - 1];
      setSelectedChapter(targetCh);
    }

    const rawText = bookMap[targetCh]?.[targetV] || '';
    if (!rawText) return;
    setSelectedVerse(targetV);
    const clean = getSafeVerseText(rawText, activeTrans.isBundled);
    const slide = buildVerseSlide(effectiveBook, targetCh, targetV, clean);
    onStageSlide(slide, true);
    window.requestAnimationFrame(() => {
      verseNodeRefs.current.get(targetV)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  const stepVerseRef = useRef(stepVerseLive);
  stepVerseRef.current = stepVerseLive;

  // Arrow-key navigation drives scripture verses live when Scripture deck is active
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        stepVerseRef.current(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        stepVerseRef.current(-1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const pushCombinedRange = (forceLive: boolean) => {
    if (selectedRange.length === 0 || !activeTrans) return;
    const sorted = [...selectedRange].sort((a, b) => a - b);
    const body = sorted
      .map((vn) => {
        const raw = activeTrans.books[effectiveBook]?.[effectiveChapter]?.[vn] || '';
        return `${vn} ${getSafeVerseText(raw, activeTrans.isBundled)}`;
      })
      .join(' ')
      .trim();
    const secBook = findMatchingBookKey(secondaryTrans?.books, effectiveBook);
    const secBody =
      secondaryTrans && secBook
        ? sorted
            .map((vn) => {
              const raw = secondaryTrans.books[secBook]?.[effectiveChapter]?.[vn] || '';
              return raw ? getSafeVerseText(raw, secondaryTrans.isBundled) : '';
            })
            .filter(Boolean)
            .join(' ')
        : '';
    const refLabel =
      sorted.length === 1
        ? `${effectiveBook} ${effectiveChapter}:${sorted[0]}`
        : `${effectiveBook} ${effectiveChapter}:${sorted[0]}-${sorted[sorted.length - 1]}`;
    onStageSlide(
      {
        id: `vr_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${sorted.join('_')}`,
        kind: 'verse',
        title: refLabel,
        body,
        subtitle: `${activeTrans.code} · ${cleanDisplayName(activeTrans.name)}`,
        translationCode: activeTrans.code,
        secondaryBody: secBody || undefined,
        secondaryLabel: secondaryTrans ? secondaryTrans.code : undefined,
      },
      forceLive,
    );
    setSelectedRange([]);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportBusy(true);
    setImportError('');
    try {
      let lastImported: BibleTranslation | null = null;
      for (const file of Array.from(files)) {
        const parsed = await parseBibleFile(file);
        await onImportTranslation(parsed);
        lastImported = parsed;
        onShowToast(
          `Imported ${parsed.code} (${parsed.verseCount.toLocaleString()} verses · ${parsed.format})`,
        );
      }
      if (lastImported) {
        const books = sortBookNames(Object.keys(lastImported.books || {}));
        const firstBook = books[0] || '';
        const firstChaps = firstBook
          ? Object.keys(lastImported.books[firstBook] || {})
              .map(Number)
              .filter((n) => Number.isFinite(n))
              .sort((a, b) => a - b)
          : [1];
        setSearchQuery('');
        setOnlineResults([]);
        setOnlineError('');
        setOnlineLabel('');
        setTestamentFilter('all');
        setSelectedRange([]);
        if (firstBook) {
          setSelectedBook(firstBook);
          setSelectedChapter(firstChaps[0] || 1);
          setSelectedVerse(1);
          setSelectedEndVerse(0);
          setFocusedVerse(null);
        }
        const firstChapNum = firstChaps[0] || 1;
        const firstVerseMap = firstBook ? lastImported.books[firstBook]?.[firstChapNum] || {} : {};
        const firstVerseNum = Object.keys(firstVerseMap)
          .map(Number)
          .filter((n) => Number.isFinite(n))
          .sort((a, b) => a - b)[0];
        const sampleRaw = firstVerseNum !== undefined ? firstVerseMap[firstVerseNum] || '' : '';
        const sampleText = getSafeVerseText(sampleRaw, false);
        setLastImportSummary({
          id: lastImported.id,
          code: lastImported.code,
          name: cleanDisplayName(lastImported.name),
          format: lastImported.format,
          bookCount: books.length,
          verseCount: lastImported.verseCount,
          sampleRef: firstBook && firstVerseNum !== undefined ? `${firstBook} ${firstChapNum}:${firstVerseNum}` : '',
          sampleText: sampleText.slice(0, 180) + (sampleText.length > 180 ? '…' : ''),
          hasEnglishBookNames: books.some((b) => b === 'Genesis' || b === 'John' || b === 'Psalms'),
        });
        onChangeActiveTrans(lastImported.id);
        setShowImporter(false);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse Bible file.');
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportSample = async (kind: 'osis' | 'zefania' | 'usfm' | 'json' | 'csv' | 'vpl') => {
    const sample = generateSampleBibleFile(kind);
    const file = new File([sample.content], sample.filename, { type: sample.mime });
    const dt = new DataTransfer();
    dt.items.add(file);
    await handleFiles(dt.files);
  };

  const handleDownloadSample = (kind: 'osis' | 'zefania' | 'usfm' | 'json' | 'csv' | 'vpl') => {
    const sample = generateSampleBibleFile(kind);
    const blob = new Blob([sample.content], { type: sample.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sample.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runOnlineLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const ref = (onlineRef || searchQuery).trim();
    if (!ref) return;
    setOnlineLoading(true);
    setOnlineError('');
    try {
      const resp = await fetch(
        `/api/bible/lookup?ref=${encodeURIComponent(ref)}&translation=${encodeURIComponent(onlineCode)}`,
      );
      const data = await resp.json();
      if (!resp.ok) {
        setOnlineError(data.error || 'Passage not found.');
        setOnlineResults([]);
        return;
      }
      const list = Array.isArray(data.verses)
        ? data.verses.map((v: Record<string, unknown>) => ({
            book: String(v.book_name || ''),
            chapter: Number(v.chapter || 1),
            verse: Number(v.verse || 1),
            text: String(v.text || '').replace(/\s+/g, ' ').trim(),
          }))
        : [];
      setOnlineResults(list);
      setOnlineLabel(`${data.reference || ref} · ${onlineCode.toUpperCase()}`);
    } catch {
      setOnlineError(
        'Could not connect to free online Bible lookup. Check network or import an offline Bible file.',
      );
      setOnlineResults([]);
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleDownloadOfflineBible = async (entry: CatalogBibleEntry) => {
    setDownloadingId(entry.id);
    setCatalogError('');
    try {
      const resp = await fetch(`/api/bible/download/${encodeURIComponent(entry.id)}`);
      const data = await resp.json();
      if (!resp.ok) {
        setCatalogError(data.error || `Failed to download ${entry.code}.`);
        return;
      }
      const downloaded = data as BibleTranslation;
      // Upgrade built-in KJV/WEB/ASV in-place when downloaded from catalog so there are no duplicates
      const matchedBundled = (Object.entries(BUNDLED_CATALOG_SOURCE) as Array<
        [BundledBibleId, { catalogId: string; code: string; name: string; language: string }]
      >).find(([, meta]) => meta.catalogId.toLowerCase() === entry.id.toLowerCase());

      const finalTrans: BibleTranslation = matchedBundled
        ? {
            ...downloaded,
            id: matchedBundled[0],
            code: matchedBundled[1].code,
            name: matchedBundled[1].name,
            language: matchedBundled[1].language,
            format: 'Full 66 Books · Offline',
            isBundled: true,
          }
        : downloaded;

      await onImportTranslation(finalTrans);
      const books = sortBookNames(Object.keys(finalTrans.books || {}));
      const firstBook = books[0] || '';
      const firstChaps = firstBook
        ? Object.keys(finalTrans.books[firstBook] || {})
            .map(Number)
            .filter((n) => Number.isFinite(n))
            .sort((a, b) => a - b)
        : [1];
      setSearchQuery('');
      setOnlineResults([]);
      setOnlineError('');
      setOnlineLabel('');
      setTestamentFilter('all');
      setSelectedRange([]);
      if (firstBook) {
        setSelectedBook(firstBook);
        setSelectedChapter(firstChaps[0] || 1);
      }
      onChangeActiveTrans(finalTrans.id);
      onShowToast(
        `Downloaded ${finalTrans.code} offline (${finalTrans.verseCount.toLocaleString()} verses · ${books.length} books)`,
      );
    } catch {
      setCatalogError(`Could not download ${entry.code}. Check your network connection and try again.`);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleExportTranslationJson = (t: BibleTranslation) => {
    const blob = new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t.code.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'bible'}_offline.json`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast(`Saved ${t.code} backup JSON to your computer`);
  };

  const installedNyo = useMemo(
    () =>
      translations.find(
        (t) =>
          !t.isBundled &&
          (t.id === 'nyo_custom' ||
            t.code.toUpperCase() === 'NYO' ||
            t.code.toUpperCase() === 'BRR' ||
            /runyoro|rutooro|ekirukwera/i.test(`${t.name} ${t.language}`)),
      ),
    [translations],
  );
  const installedNyn = useMemo(
    () => translations.find((t) => t.id === 'dl_nyn_bsu' || t.code.toUpperCase() === 'NYN'),
    [translations],
  );

  const parsedPastedVerses = useMemo(
    () => parsePastedPassage(pasteRawText, pasteBook, pasteChapter, pasteStartVerse),
    [pasteRawText, pasteBook, pasteChapter, pasteStartVerse],
  );

  const handleSavePastedVerses = async (goLiveFirst: boolean) => {
    if (parsedPastedVerses.length === 0) {
      onShowToast('Type or paste at least one verse first');
      return;
    }
    setPasteBusy(true);
    try {
      const existing =
        pasteTargetId === 'nyo_custom'
          ? installedNyo || null
          : translations.find((t) => t.id === pasteTargetId && !t.isBundled) || null;

      const nextBooks: BibleTranslation['books'] = {};
      if (existing) {
        for (const [b, chs] of Object.entries(existing.books)) {
          nextBooks[b] = {};
          for (const [ch, vs] of Object.entries(chs)) {
            nextBooks[b][Number(ch)] = { ...vs };
          }
        }
      }

      for (const item of parsedPastedVerses) {
        if (!nextBooks[item.book]) nextBooks[item.book] = {};
        if (!nextBooks[item.book][item.chapter]) nextBooks[item.book][item.chapter] = {};
        nextBooks[item.book][item.chapter][item.verse] = item.text;
      }

      let totalVerses = 0;
      for (const chs of Object.values(nextBooks)) {
        for (const vs of Object.values(chs)) {
          totalVerses += Object.keys(vs).length;
        }
      }

      const updated: BibleTranslation = existing
        ? {
            ...existing,
            books: nextBooks,
            verseCount: totalVerses,
            importedAt: Date.now(),
          }
        : {
            id: 'nyo_custom',
            code: 'NYO',
            name: 'Ekitabu Ekirukwera (Runyoro-Rutooro)',
            language: 'Runyoro-Rutooro',
            format: 'Offline Church Library',
            isBundled: false,
            verseCount: totalVerses,
            books: nextBooks,
            importedAt: Date.now(),
          };

      if (existing) {
        await onUpdateTranslation(updated);
      } else {
        await onImportTranslation(updated);
      }

      const first = parsedPastedVerses[0];
      onChangeActiveTrans(updated.id);
      setSelectedBook(first.book);
      setSelectedChapter(first.chapter);
      setSearchQuery('');
      setOnlineResults([]);
      setTestamentFilter('all');
      setSelectedRange([]);
      setPasteRawText('');
      setPasteStartVerse(parsedPastedVerses[parsedPastedVerses.length - 1].verse + 1);

      if (goLiveFirst) {
        const slide = buildVerseSlide(
          first.book,
          first.chapter,
          first.verse,
          first.text,
          updated.code,
          cleanDisplayName(updated.name),
        );
        onStageSlide(slide, true);
        setShowPasteDrawer(false);
        onShowToast(
          `Saved ${parsedPastedVerses.length} ${updated.code} verse(s) & aired ${first.book} ${first.chapter}:${first.verse}`,
        );
      } else {
        onShowToast(
          `Saved ${parsedPastedVerses.length} verse(s) to ${updated.code} (${totalVerses.toLocaleString()} offline)`,
        );
      }
    } finally {
      setPasteBusy(false);
    }
  };

  const handleQuickDownloadNyn = async () => {
    setNynQuickBusy(true);
    try {
      await handleDownloadOfflineBible({
        id: 'nyn_bsu',
        code: 'NYN',
        name: 'Baibuli Erikwera (Runyankore-Rukiga 1964)',
        englishName: 'Runyankore - Rukiga Bible 1964',
        language: 'nyn',
        languageName: 'Runyankore-Rukiga',
        languageEnglishName: 'Runyankore-Rukiga',
        books: 66,
        chapters: 1189,
        verses: 31101,
        direction: 'ltr',
        publicDomain: true,
      });
      setShowPasteDrawer(false);
    } finally {
      setNynQuickBusy(false);
    }
  };

  const handleApplyNyoBookNames = async (t: BibleTranslation) => {
    const renamedBooks = convertBooksToRunyoroRutooro(t.books);
    await onUpdateTranslation({
      ...t,
      language: 'Runyoro-Rutooro',
      books: renamedBooks,
    });
    const sorted = sortBookNames(Object.keys(renamedBooks));
    if (sorted[0]) setSelectedBook(sorted[0]);
    if (lastImportSummary?.id === t.id) {
      setLastImportSummary((prev) => (prev ? { ...prev, hasEnglishBookNames: false } : null));
    }
    onShowToast(`Applied native Runyoro-Rutooro book names to ${t.code}`);
  };

  const handleCleanTranslation = async (t: BibleTranslation) => {
    if (t.isBundled) return;
    setCleaningId(t.id);
    try {
      const cleaned = cleanEntireTranslation(t);
      await onUpdateTranslation(cleaned);
      onShowToast(
        `Cleaned formatting & encoding in ${cleaned.code} (${cleaned.verseCount.toLocaleString()} verses saved)`,
      );
    } finally {
      setCleaningId(null);
    }
  };

  const handleSaveEditedVerse = async (verseNum: number) => {
    if (!activeTrans || activeTrans.isBundled) return;
    const trimmed = editVerseDraft.trim();
    if (!trimmed) return;
    setEditVerseSaving(true);
    try {
      const bookObj = activeTrans.books[effectiveBook] || {};
      const chapObj = bookObj[effectiveChapter] || {};
      const updated: BibleTranslation = {
        ...activeTrans,
        books: {
          ...activeTrans.books,
          [effectiveBook]: {
            ...bookObj,
            [effectiveChapter]: {
              ...chapObj,
              [verseNum]: trimmed,
            },
          },
        },
      };
      await onUpdateTranslation(updated);
      setEditingVerseNum(null);
      setEditVerseDraft('');
      onShowToast(`Saved ${effectiveBook} ${effectiveChapter}:${verseNum}`);
    } finally {
      setEditVerseSaving(false);
    }
  };

  const toggleReadChapter = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      stopReadAloud();
      return;
    }
    if (verses.length === 0) return;

    speechAbortRef.current = false;
    window.speechSynthesis.cancel();

    const startIdx = Math.max(
      0,
      verses.findIndex((v) => v.number === (focusedVerse ?? effectiveVerse)),
    );
    const queue = verses.slice(startIdx);
    if (queue.length === 0) return;

    setIsSpeaking(true);
    const speakAt = (idx: number) => {
      if (speechAbortRef.current || idx >= queue.length) {
        setIsSpeaking(false);
        setSpeakingVerseNum(null);
        return;
      }
      const item = queue[idx];
      setSpeakingVerseNum(item.number);
      setSelectedVerse(item.number);
      scrollToVerse(item.number);
      const utter = new SpeechSynthesisUtterance(
        idx === 0
          ? `${effectiveBook} chapter ${effectiveChapter}, verse ${item.number}. ${item.text}`
          : item.text,
      );
      utter.rate = 0.96;
      utter.onend = () => speakAt(idx + 1);
      utter.onerror = () => {
        if (!speechAbortRef.current) {
          setIsSpeaking(false);
          setSpeakingVerseNum(null);
        }
      };
      window.speechSynthesis.speak(utter);
    };
    speakAt(0);
  };

  // Dropdown Quick-Jump handlers (Book / Chapter / Verse / Optional End Verse)
  const handleDropdownBookChange = (book: string) => {
    setSearchQuery('');
    setOnlineResults([]);
    setOnlineError('');
    setOnlineLabel('');
    setSelectedBook(book);
    const nextChaps = Object.keys(activeTrans?.books?.[book] || {})
      .map(Number)
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    const ch = nextChaps[0] || 1;
    setSelectedChapter(ch);
    const nextVerses = Object.keys(activeTrans?.books?.[book]?.[ch] || {})
      .map(Number)
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    setSelectedVerse(nextVerses[0] || 1);
    setSelectedEndVerse(0);
    setFocusedVerse(null);
    setSelectedRange([]);
    verseListScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDropdownChapterChange = (ch: number) => {
    setSearchQuery('');
    setOnlineResults([]);
    setOnlineError('');
    setOnlineLabel('');
    setSelectedChapter(ch);
    const nextVerses = Object.keys(activeTrans?.books?.[effectiveBook]?.[ch] || {})
      .map(Number)
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    setSelectedVerse(nextVerses[0] || 1);
    setSelectedEndVerse(0);
    setFocusedVerse(null);
    setSelectedRange([]);
    verseListScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDropdownVerseChange = (vn: number) => {
    setSearchQuery('');
    setOnlineResults([]);
    setOnlineError('');
    setOnlineLabel('');
    setSelectedVerse(vn);
    if (selectedEndVerse > 0 && selectedEndVerse <= vn) {
      setSelectedEndVerse(0);
    }
    setFocusedVerse(vn);
    scrollToVerse(vn);
    const match = verses.find((v) => v.number === vn);
    if (match) {
      // Stage into Preview safely when browsing dropdown so arrow keys never interrupt live air
      pushVerse(effectiveBook, effectiveChapter, match.number, match.text, false);
    }
  };

  const projectDropdownSelection = (forceLive: boolean) => {
    if (!activeTrans || verses.length === 0) return;
    if (effectiveEndVerse > effectiveVerse) {
      const rangeVerses = verses.filter(
        (v) => v.number >= effectiveVerse && v.number <= effectiveEndVerse,
      );
      if (rangeVerses.length === 0) return;
      const body = rangeVerses.map((v) => `${v.number} ${v.text}`).join(' ').trim();
      const secBook = findMatchingBookKey(secondaryTrans?.books, effectiveBook);
      const secBody =
        secondaryTrans && secBook
          ? rangeVerses
              .map((v) => {
                const raw = secondaryTrans.books[secBook]?.[effectiveChapter]?.[v.number] || '';
                return raw ? getSafeVerseText(raw, secondaryTrans.isBundled) : '';
              })
              .filter(Boolean)
              .join(' ')
          : '';
      const refLabel = `${effectiveBook} ${effectiveChapter}:${effectiveVerse}-${effectiveEndVerse}`;
      onStageSlide(
        {
          id: `vr_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${effectiveVerse}_${effectiveEndVerse}`,
          kind: 'verse',
          title: refLabel,
          body,
          subtitle: `${activeTrans.code} · ${cleanDisplayName(activeTrans.name)}`,
          translationCode: activeTrans.code,
          secondaryBody: secBody || undefined,
          secondaryLabel: secondaryTrans ? secondaryTrans.code : undefined,
        },
        forceLive,
      );
      setFocusedVerse(effectiveVerse);
      scrollToVerse(effectiveVerse);
      return;
    }

    const match = verses.find((v) => v.number === effectiveVerse) || verses[0];
    if (!match) return;
    setFocusedVerse(match.number);
    scrollToVerse(match.number);
    pushVerse(effectiveBook, effectiveChapter, match.number, match.text, forceLive);
  };

  const queueDropdownSelection = () => {
    if (!activeTrans || verses.length === 0) return;
    if (effectiveEndVerse > effectiveVerse) {
      const rangeVerses = verses.filter(
        (v) => v.number >= effectiveVerse && v.number <= effectiveEndVerse,
      );
      if (rangeVerses.length === 0) return;
      const refLabel = `${effectiveBook} ${effectiveChapter}:${effectiveVerse}-${effectiveEndVerse}`;
      onAddCue({
        id: makeSafeId('cue'),
        kind: 'verse',
        title: refLabel,
        body: rangeVerses.map((v) => `${v.number} ${v.text}`).join(' ').trim(),
        subtitle: `${activeTrans.code} · ${activeCleanName}`,
        obsScene: '',
        cameraId: '',
      });
      onShowToast(`Queued ${refLabel}`);
      return;
    }
    const match = verses.find((v) => v.number === effectiveVerse) || verses[0];
    if (!match) return;
    const refLabel = `${effectiveBook} ${effectiveChapter}:${match.number}`;
    onAddCue({
      id: makeSafeId('cue'),
      kind: 'verse',
      title: refLabel,
      body: match.text,
      subtitle: `${activeTrans.code} · ${activeCleanName}`,
      obsScene: '',
      cameraId: '',
    });
    onShowToast(`Queued ${refLabel}`);
  };

  // Prev / Next chapter navigation (smoothly steps across books at boundaries)
  const bookIdx = availableBooks.indexOf(effectiveBook);
  const chapIdx = chapters.indexOf(effectiveChapter);

  const prevTarget = useMemo<{ book: string; chapter: number } | null>(() => {
    if (chapIdx > 0) return { book: effectiveBook, chapter: chapters[chapIdx - 1] };
    if (bookIdx > 0) {
      const pb = availableBooks[bookIdx - 1];
      const pChaps = Object.keys(activeTrans?.books?.[pb] || {})
        .map(Number)
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      const lastCh = Math.max(
        getCanonicalChapterCount(pb),
        pChaps.length > 0 ? pChaps[pChaps.length - 1] : 0,
      );
      if (lastCh >= 1) return { book: pb, chapter: lastCh };
    }
    return null;
  }, [chapIdx, bookIdx, effectiveBook, chapters, availableBooks, activeTrans]);

  const nextTarget = useMemo<{ book: string; chapter: number } | null>(() => {
    if (chapIdx >= 0 && chapIdx < chapters.length - 1) {
      return { book: effectiveBook, chapter: chapters[chapIdx + 1] };
    }
    if (bookIdx >= 0 && bookIdx < availableBooks.length - 1) {
      const nb = availableBooks[bookIdx + 1];
      return { book: nb, chapter: 1 };
    }
    return null;
  }, [chapIdx, bookIdx, effectiveBook, chapters, availableBooks]);

  const goToChapterTarget = (target: { book: string; chapter: number } | null) => {
    if (!target) return;
    setSelectedBook(target.book);
    setSelectedChapter(target.chapter);
    setSelectedVerse(1);
    setSelectedEndVerse(0);
    setFocusedVerse(null);
    setSelectedRange([]);
    verseListScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeBookCount = availableBooks.length;
  const activeCleanName = activeTrans ? cleanDisplayName(activeTrans.name) : '';
  const activeHasEnglishBooks = useMemo(
    () => availableBooks.some((b) => b === 'Genesis' || b === 'John' || b === 'Psalms'),
    [availableBooks],
  );
  const readingTextClass =
    readingFont === 'serif'
      ? `font-serif ${READING_SIZE_CLASSES_SERIF[readingSize]}`
      : READING_SIZE_CLASSES_SANS[readingSize];

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Unified Bible Version Switcher Bar — Built-in & Imported side-by-side identically */}
      <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-white/8 bg-[#101319]">
        <div
          className="flex items-center gap-1.5 overflow-x-auto min-w-0 py-0.5"
          role="tablist"
          aria-label="Bible translations"
        >
          {translations.map((t) => {
            const isActive = t.id === activeTrans?.id;
            const bookCount = Object.keys(t.books || {}).length;
            const isHydrating = hydratingBibleIds.includes(t.id);
            const displayTitle = cleanDisplayName(t.name);
            const canRemove = translations.length > 1;
            const tabBookLabel =
              t.isBundled || bookCount >= 66 ? `${Math.max(bookCount, 66)}b` : `${bookCount}/66b`;
            return (
              <div
                key={t.id}
                className={`group/tab inline-flex items-center rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                    : 'bg-[#181C24] border-white/10 text-slate-200 hover:border-white/25 hover:text-white font-medium'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  title={`${t.code} — ${displayTitle} (${bookCount} loaded of 66 books · ${t.verseCount.toLocaleString()} verses · ${t.format})`}
                  onClick={() => {
                    setConfirmRemoveTrans(null);
                    handleSelectTranslation(t);
                  }}
                  className={`inline-flex items-center gap-1.5 py-1.5 cursor-pointer ${
                    canRemove ? 'pl-2.5 pr-1' : 'px-2.5'
                  }`}
                >
                  <span className="font-mono font-bold tracking-tight">{t.code}</span>
                  {isActive && displayTitle && displayTitle.toUpperCase() !== t.code.toUpperCase() && (
                    <span className="hidden sm:inline text-[11px] opacity-85 max-w-[140px] truncate font-normal">
                      · {displayTitle}
                    </span>
                  )}
                  {isHydrating ? (
                    <Loader2
                      className={`w-3 h-3 animate-spin ${
                        isActive ? 'text-[#0B0D11]/80' : 'text-[#E4B352]'
                      }`}
                    />
                  ) : (
                    !isActive && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {tabBookLabel}
                      </span>
                    )
                  )}
                </button>
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => {
                      if (t.isBundled && onHideBundledTranslation) {
                        onHideBundledTranslation(t.id);
                      } else {
                        setConfirmRemoveTrans((cur) => (cur?.id === t.id ? null : t));
                      }
                    }}
                    title={
                      t.isBundled
                        ? `Remove ${t.code} from tab bar (re-add anytime)`
                        : `Remove ${t.code} Bible version`
                    }
                    aria-label={`Remove ${t.code}`}
                    className={`p-1 mr-0.5 rounded transition-opacity cursor-pointer ${
                      isActive
                        ? 'text-[#0B0D11]/60 hover:text-[#0B0D11] hover:bg-black/10'
                        : 'text-slate-500 opacity-50 group-hover/tab:opacity-100 hover:text-red-300 hover:bg-white/10'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          {hiddenBundledList.length > 0 && onRestoreBundledTranslation && (
            <button
              type="button"
              onClick={() => setShowRestoreBar((v) => !v)}
              title="Re-add removed built-in Bible versions"
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-dashed text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showRestoreBar
                  ? 'border-[#D99B26] text-[#F5CB70] bg-[#D99B26]/12'
                  : 'border-white/18 text-slate-400 hover:text-white hover:border-white/35'
              }`}
            >
              <Plus className="w-3 h-3" />
              Restore ({hiddenBundledList.length})
            </button>
          )}
          {!installedNyo && (
            <button
              type="button"
              onClick={() => {
                setPasteTargetId('nyo_custom');
                setShowPasteDrawer((v) => !v);
                setShowCatalog(false);
                setShowImporter(false);
              }}
              title="Add Runyoro-Rutooro Bible (Ekitabu Ekirukwera) — import file or paste verses"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-dashed text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPasteDrawer
                  ? 'bg-[#D99B26]/20 border-[#D99B26] text-[#F5CB70] font-semibold'
                  : 'bg-[#141820] border-[#D99B26]/45 text-[#E4B352] hover:bg-[#D99B26]/12 font-medium'
              }`}
            >
              <span className="font-mono font-bold tracking-tight">+ NYO</span>
              <span className="hidden xl:inline text-[11px] font-normal opacity-90">
                Runyoro-Rutooro
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPasteTargetId(
                !activeTrans?.isBundled && activeTrans ? activeTrans.id : 'nyo_custom',
              );
              setShowPasteDrawer((v) => !v);
              setShowCatalog(false);
              setShowImporter(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showPasteDrawer
                ? 'bg-[#D99B26] text-[#0B0D11] border-[#D99B26] font-semibold'
                : 'border-white/12 text-slate-200 hover:bg-white/5'
            }`}
            title="Type or paste Runyoro-Rutooro (NYO) or custom Bible verses offline"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Paste Verses</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCatalog((v) => !v);
              setShowImporter(false);
              setShowPasteDrawer(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showCatalog
                ? 'bg-[#D99B26] text-[#0B0D11] border-[#D99B26] font-semibold'
                : 'border-[#D99B26]/40 text-[#F5CB70] bg-[#D99B26]/10 hover:bg-[#D99B26]/20'
            }`}
          >
            <CloudDownload className="w-3.5 h-3.5" />
            Download Online
          </button>
          <button
            type="button"
            onClick={() => {
              setShowImporter((v) => !v);
              setShowCatalog(false);
              setShowPasteDrawer(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showImporter
                ? 'bg-[#D99B26] text-[#0B0D11] border-[#D99B26] font-semibold'
                : 'border-white/12 text-slate-200 hover:bg-white/5'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            Import / Manage
          </button>
        </div>
      </div>

      {/* Inline Restore Bar for removed built-in versions */}
      {showRestoreBar && hiddenBundledList.length > 0 && onRestoreBundledTranslation && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-white/10 bg-[#12161E] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400">Re-add built-in versions:</span>
            {hiddenBundledList.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  onRestoreBundledTranslation(b.id);
                  if (hiddenBundledList.length <= 1) setShowRestoreBar(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D99B26]/40 bg-[#D99B26]/10 text-[#F5CB70] hover:bg-[#D99B26]/20 text-[11px] font-medium cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span className="font-mono font-bold">{b.code}</span>
                <span className="opacity-80">· {b.name} (66 books)</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowRestoreBar(false)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close restore bar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Safe Inline Removal Confirmation for imported/downloaded versions */}
      {confirmRemoveTrans && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-red-500/30 bg-red-950/35 text-xs">
          <span className="text-red-100">
            Remove <strong className="font-mono">{confirmRemoveTrans.code}</strong> ·{' '}
            {cleanDisplayName(confirmRemoveTrans.name)} (
            {confirmRemoveTrans.verseCount.toLocaleString()} offline verses)?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const targetId = confirmRemoveTrans.id;
                setConfirmRemoveTrans(null);
                void onDeleteTranslation(targetId);
              }}
              className="px-2.5 py-1 rounded bg-[#DC2626] text-white font-semibold text-[11px] hover:bg-red-500 cursor-pointer"
            >
              Remove Version
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemoveTrans(null)}
              className="px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Search & Split Translation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 border-b border-white/8 bg-[#13161C]">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && localSearchHits.length === 0 && searchQuery.trim()) {
                  setOnlineRef(searchQuery.trim());
                  void runOnlineLookup();
                }
              }}
              placeholder={`Search in ${activeTrans?.code || 'Bible'} (e.g. ${effectiveBook || 'John'} ${effectiveChapter}:1 or keyword)...`}
              className="w-full bg-[#1A1E26] border border-white/10 rounded-md pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const currentlyDual = Boolean(isDualActive && secondaryTransId);
                if (currentlyDual) {
                  onToggleDualBible?.(false, secondaryTransId);
                  return;
                }
                const chosenSecId =
                  secondaryTransId ||
                  translations.find((t) => t.id !== activeTransId)?.id ||
                  '';
                if (!chosenSecId) {
                  onShowToast('Add or import a second Bible version to enable Dual Bible');
                  return;
                }
                if (chosenSecId !== secondaryTransId) {
                  onChangeSecondaryTrans(chosenSecId);
                }
                const secTrans = translations.find((t) => t.id === chosenSecId);
                const chMap = activeTrans?.books?.[effectiveBook]?.[effectiveChapter] || {};
                const vNums = Object.keys(chMap)
                  .map(Number)
                  .filter(Boolean)
                  .sort((a, b) => a - b);
                // Prefer currently active verse if inside this chapter, else first verse
                const activeMatch = activeSlideId.match(/_(\d+)$/);
                const candidateV = activeMatch && chMap[Number(activeMatch[1])] ? Number(activeMatch[1]) : vNums[0];
                let immediateSlide: SlidePayload | undefined;
                if (activeTrans && candidateV && chMap[candidateV]) {
                  const rawPrim = chMap[candidateV];
                  const secBook = findMatchingBookKey(secTrans?.books, effectiveBook);
                  const rawSec = secBook ? secTrans?.books?.[secBook]?.[effectiveChapter]?.[candidateV] || '' : '';
                  immediateSlide = {
                    id: `v_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${candidateV}`.replace(/\s+/g, '_'),
                    kind: 'verse',
                    title: `${effectiveBook} ${effectiveChapter}:${candidateV}`,
                    body: getSafeVerseText(rawPrim, activeTrans.isBundled),
                    subtitle: `${activeTrans.code} · ${cleanDisplayName(activeTrans.name)}`,
                    verseNumber: candidateV,
                    translationCode: activeTrans.code,
                    secondaryBody: rawSec ? getSafeVerseText(rawSec, secTrans?.isBundled) : undefined,
                    secondaryLabel: secTrans ? `${secTrans.code} · ${cleanDisplayName(secTrans.name)}` : undefined,
                  };
                }
                onToggleDualBible?.(true, chosenSecId, immediateSlide);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isDualActive && secondaryTransId
                  ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11]'
                  : 'bg-[#1A1E26] border-white/12 text-slate-200 hover:border-[#D99B26]/60 hover:text-[#F5CB70]'
              }`}
              title="Single-click to immediately display two Bible translations side-by-side live on screen"
            >
              <span>Dual Bible</span>
              <span className="font-mono text-[10px] opacity-85">
                {isDualActive && secondaryTransId
                  ? `${activeTrans?.code || ''}+${secondaryTrans?.code || ''}`
                  : 'OFF'}
              </span>
            </button>

            <select
              id="secondary-trans"
              aria-label="Secondary Bible translation"
              value={secondaryTransId}
              onChange={(e) => {
                const nextId = e.target.value;
                onChangeSecondaryTrans(nextId);
                if (!nextId) {
                  if (isDualActive) onToggleDualBible?.(false, '');
                  return;
                }
                // Immediately project both chosen translations when picking a 2nd version
                const secTrans = translations.find((t) => t.id === nextId);
                const chMap = activeTrans?.books?.[effectiveBook]?.[effectiveChapter] || {};
                const vNums = Object.keys(chMap)
                  .map(Number)
                  .filter(Boolean)
                  .sort((a, b) => a - b);
                const activeMatch = activeSlideId.match(/_(\d+)$/);
                const candidateV = activeMatch && chMap[Number(activeMatch[1])] ? Number(activeMatch[1]) : vNums[0];
                let immediateSlide: SlidePayload | undefined;
                if (activeTrans && candidateV && chMap[candidateV]) {
                  const rawPrim = chMap[candidateV];
                  const secBook = findMatchingBookKey(secTrans?.books, effectiveBook);
                  const rawSec = secBook ? secTrans?.books?.[secBook]?.[effectiveChapter]?.[candidateV] || '' : '';
                  immediateSlide = {
                    id: `v_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${candidateV}`.replace(/\s+/g, '_'),
                    kind: 'verse',
                    title: `${effectiveBook} ${effectiveChapter}:${candidateV}`,
                    body: getSafeVerseText(rawPrim, activeTrans.isBundled),
                    subtitle: `${activeTrans.code} · ${cleanDisplayName(activeTrans.name)}`,
                    verseNumber: candidateV,
                    translationCode: activeTrans.code,
                    secondaryBody: rawSec ? getSafeVerseText(rawSec, secTrans?.isBundled) : undefined,
                    secondaryLabel: secTrans ? `${secTrans.code} · ${cleanDisplayName(secTrans.name)}` : undefined,
                  };
                }
                onToggleDualBible?.(true, nextId, immediateSlide);
              }}
              className="bg-[#1A1E26] border border-white/10 rounded-md px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#D99B26]"
            >
              <option value="">2nd Bible…</option>
              {translations.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {cleanDisplayName(t.name)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-md border border-white/10 overflow-hidden bg-[#1A1E26]">
            <button
              type="button"
              onClick={() => stepVerseLive(-1)}
              className="px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
              title="Previous verse live (← / ↑)"
            >
              ‹ Prev
            </button>
            <button
              type="button"
              onClick={() => stepVerseLive(1)}
              className="px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 hover:text-white border-l border-white/10 cursor-pointer"
              title="Next verse live (→ / ↓)"
            >
              Next ›
            </button>
          </div>
          {selectedRange.length > 0 && (
            <button
              type="button"
              onClick={() => pushCombinedRange(true)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#DC2626] text-white hover:bg-red-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              Project {selectedRange.length} Selected
            </button>
          )}
          <div className="inline-flex items-center rounded-md border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                viewMode === 'cards'
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Verse cards with 3-column book & chapter navigator"
            >
              <List className="w-3 h-3" />
              <span className="hidden sm:inline">Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('reader')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors border-l border-white/10 ${
                viewMode === 'reader'
                  ? 'bg-[#D99B26]/20 text-[#F5CB70]'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Clean chapter reader view (click any inline verse to stage/air)"
            >
              <AlignJustify className="w-3 h-3" />
              <span className="hidden sm:inline">Read</span>
            </button>
          </div>

          <div className="inline-flex items-center rounded-md border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setReadingSize((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2 | 3) : 0))}
              disabled={readingSize === 0}
              className="px-1.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-white/8 disabled:opacity-35 cursor-pointer transition-colors"
              title={`Decrease reading size (${READING_SIZE_PX_LABELS[readingSize]}px)`}
              aria-label="Decrease reading font size"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => setReadingSize((s) => (s < 3 ? ((s + 1) as 0 | 1 | 2 | 3) : 3))}
              disabled={readingSize === 3}
              className="px-1.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-white/8 disabled:opacity-35 border-l border-white/10 cursor-pointer transition-colors"
              title={`Increase reading size (${READING_SIZE_PX_LABELS[readingSize]}px)`}
              aria-label="Increase reading font size"
            >
              A+
            </button>
          </div>

          <div className="inline-flex items-center rounded-md border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setReadingFont('sans')}
              className={`px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                readingFont === 'sans'
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Clean sans-serif reading view"
            >
              Sans
            </button>
            <button
              type="button"
              onClick={() => setReadingFont('serif')}
              className={`px-2 py-1 text-[11px] font-serif cursor-pointer transition-colors border-l border-white/10 ${
                readingFont === 'serif'
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Classic serif scripture reading view"
            >
              Serif
            </button>
          </div>
        </div>
      </div>

      {/* Quick-Jump Dropdown Bar: Book · Chapter · Verse (optional Range) + Stage / Go Live / Queue */}
      {availableBooks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-white/8 bg-[#0E1117]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="bible-jump-book"
                className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
              >
                Book
              </label>
              <select
                id="bible-jump-book"
                value={effectiveBook}
                onChange={(e) => handleDropdownBookChange(e.target.value)}
                className="bg-[#171B23] border border-white/12 rounded-md px-2.5 py-1.5 text-xs font-medium text-white min-w-[155px] max-w-[230px] focus:outline-none focus:border-[#D99B26] cursor-pointer"
              >
                {showTestamentTabs ? (
                  <>
                    <optgroup label={`Old Testament (${otBooksList.length})`}>
                      {otBooksList.map((b) => {
                        const hint = getEnglishBookHint(b);
                        return (
                          <option key={b} value={b}>
                            {hint ? `${b} (${hint})` : b}
                          </option>
                        );
                      })}
                    </optgroup>
                    <optgroup label={`New Testament (${ntBooksList.length})`}>
                      {ntBooksList.map((b) => {
                        const hint = getEnglishBookHint(b);
                        return (
                          <option key={b} value={b}>
                            {hint ? `${b} (${hint})` : b}
                          </option>
                        );
                      })}
                    </optgroup>
                    {otherBooksList.length > 0 && (
                      <optgroup label={`Other (${otherBooksList.length})`}>
                        {otherBooksList.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                ) : (
                  availableBooks.map((b) => {
                    const hint = getEnglishBookHint(b);
                    return (
                      <option key={b} value={b}>
                        {hint ? `${b} (${hint})` : b}
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="bible-jump-chapter"
                className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
              >
                Ch
              </label>
              <select
                id="bible-jump-chapter"
                value={effectiveChapter}
                onChange={(e) => handleDropdownChapterChange(Number(e.target.value))}
                disabled={chapters.length === 0}
                className="bg-[#171B23] border border-white/12 rounded-md px-2 py-1.5 text-xs font-mono tabular-nums font-medium text-white min-w-[68px] focus:outline-none focus:border-[#D99B26] cursor-pointer"
              >
                {chapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label
                htmlFor="bible-jump-verse"
                className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
              >
                Verse
              </label>
              <select
                id="bible-jump-verse"
                value={effectiveVerse}
                onChange={(e) => handleDropdownVerseChange(Number(e.target.value))}
                disabled={verses.length === 0}
                className="bg-[#171B23] border border-white/12 rounded-md px-2 py-1.5 text-xs font-mono tabular-nums font-medium text-[#F5CB70] min-w-[68px] focus:outline-none focus:border-[#D99B26] cursor-pointer"
              >
                {verses.map((v) => (
                  <option key={v.number} value={v.number}>
                    {v.number}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <label
                htmlFor="bible-jump-end-verse"
                className="text-[11px] text-slate-500 whitespace-nowrap"
                title="Optional end verse for multi-verse projection"
              >
                to
              </label>
              <select
                id="bible-jump-end-verse"
                value={effectiveEndVerse}
                onChange={(e) => setSelectedEndVerse(Number(e.target.value))}
                disabled={verses.length <= 1}
                aria-label="End verse for range"
                className="bg-[#171B23] border border-white/10 rounded-md px-2 py-1.5 text-xs font-mono tabular-nums text-slate-300 min-w-[60px] focus:outline-none focus:border-[#D99B26] cursor-pointer"
              >
                <option value={0}>—</option>
                {verses
                  .filter((v) => v.number > effectiveVerse)
                  .map((v) => (
                    <option key={v.number} value={v.number}>
                      {v.number}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => projectDropdownSelection(false)}
              disabled={verses.length === 0}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-white/12 text-slate-200 hover:bg-white/8 disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors"
              title={`Stage ${effectiveBook} ${effectiveChapter}:${effectiveVerse}${effectiveEndVerse > effectiveVerse ? `-${effectiveEndVerse}` : ''} in Preview`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => projectDropdownSelection(true)}
              disabled={verses.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#DC2626] text-white hover:bg-red-500 disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors"
              title={`Send ${effectiveBook} ${effectiveChapter}:${effectiveVerse}${effectiveEndVerse > effectiveVerse ? `-${effectiveEndVerse}` : ''} straight to Live Program`}
            >
              <Play className="w-3 h-3" />
              Go Live
            </button>
            <button
              type="button"
              onClick={queueDropdownSelection}
              disabled={verses.length === 0}
              className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
              title={`Add ${effectiveBook} ${effectiveChapter}:${effectiveVerse}${effectiveEndVerse > effectiveVerse ? `-${effectiveEndVerse}` : ''} to Service Queue`}
              aria-label="Add selected verse to service queue"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Post-import confirmation & cleaned sample verse strip */}
      {lastImportSummary && lastImportSummary.id === activeTrans?.id && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-[#D99B26]/25 bg-[#D99B26]/[0.07] text-xs">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-slate-200">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-semibold text-white">
                Imported {lastImportSummary.code}
              </span>
              <span className="text-slate-400 tabular-nums">
                · {lastImportSummary.bookCount} books · {lastImportSummary.verseCount.toLocaleString()} verses · {lastImportSummary.format}
              </span>
            </div>
            {lastImportSummary.sampleText && (
              <p className="text-[11px] text-slate-300 truncate">
                <span className="font-mono text-[#F5CB70] mr-1.5">
                  {lastImportSummary.sampleRef}
                </span>
                {lastImportSummary.sampleText}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastImportSummary.hasEnglishBookNames && activeTrans && (
              <button
                type="button"
                onClick={() => void handleApplyNyoBookNames(activeTrans)}
                className="px-2 py-1 rounded text-[11px] font-medium bg-[#D99B26]/20 text-[#F5CB70] hover:bg-[#D99B26]/30 cursor-pointer whitespace-nowrap"
              >
                Use NYO Book Names
              </button>
            )}
            {viewMode !== 'reader' && (
              <button
                type="button"
                onClick={() => setViewMode('reader')}
                className="px-2 py-1 rounded text-[11px] font-medium border border-white/12 text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                Switch to Read Mode
              </button>
            )}
            {activeTrans && !activeTrans.isBundled && (
              <button
                type="button"
                onClick={() => startRename(activeTrans)}
                className="px-2 py-1 rounded text-[11px] font-medium border border-white/12 text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                Rename
              </button>
            )}
            <button
              type="button"
              onClick={() => setLastImportSummary(null)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss import summary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Runyoro-Rutooro (NYO · Ekitabu Ekirukwera) Hub & Quick Verse Paste Builder */}
      {showPasteDrawer && (
        <div className="border-b border-white/10 bg-[#101318] p-4 space-y-3 overflow-y-auto max-h-[70%]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Runyoro-Rutooro Bible (Ekitabu Ekirukwera · NYO) &amp; Paste Verses
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
                Complete digital Runyoro-Rutooro Bibles (<span className="font-mono text-slate-300">BRR64</span> / <span className="font-mono text-slate-300">BRR2008</span>) are copyrighted by the Bible Society of Uganda, so they cannot be auto-downloaded. Import your own <span className="font-mono text-slate-300">.SQLite3</span> / <span className="font-mono text-slate-300">.zip</span> file directly, paste Sunday&apos;s passages below to save permanently offline, or add <strong className="text-slate-200">Runyankore-Rukiga 1964 (NYN)</strong> in one click.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasteDrawer(false)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              aria-label="Close Runyoro-Rutooro panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Fast Action Strip: Full File Import + Free Sister Bible NYN */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-white/10 bg-[#141820] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Import Full Runyoro-Rutooro File
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Supports MyBible <span className="font-mono">.SQLite3</span> &amp; <span className="font-mono">.zip</span> (e.g. <span className="font-mono">NYOD&apos;08</span>), <span className="font-mono">.xml</span>, <span className="font-mono">.usfm</span>, <span className="font-mono">.bblx</span>, <span className="font-mono">.json</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPasteDrawer(false);
                  setShowImporter(true);
                  window.setTimeout(() => fileInputRef.current?.click(), 40);
                }}
                className="px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-[11px] font-semibold hover:bg-[#EAB308] whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                <FileUp className="w-3.5 h-3.5" />
                Choose File
              </button>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#141820] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Runyankore-Rukiga 1964 (NYN)
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Public-domain sister Western Ugandan Bible · 66 books · 31,101 verses
                </p>
              </div>
              {installedNyn ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectTranslation(installedNyn, true);
                    setShowPasteDrawer(false);
                  }}
                  className="px-3 py-1.5 rounded-md bg-emerald-600/20 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-600/35 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  Open NYN
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nynQuickBusy || downloadingId !== null}
                  onClick={() => void handleQuickDownloadNyn()}
                  className="px-3 py-1.5 rounded-md border border-[#D99B26]/50 bg-[#D99B26]/12 text-[#F5CB70] text-[11px] font-semibold hover:bg-[#D99B26]/25 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {nynQuickBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Downloading...
                    </>
                  ) : (
                    <>
                      <CloudDownload className="w-3.5 h-3.5" />
                      Download Full NYN
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Paste / Type Verses Builder (saves directly to IndexedDB NYO offline library) */}
          <div className="rounded-lg border border-white/10 bg-[#13161C] p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Save Into Version
                </label>
                <select
                  value={pasteTargetId}
                  onChange={(e) => setPasteTargetId(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                >
                  <option value="nyo_custom">
                    {installedNyo
                      ? `${installedNyo.code} · ${cleanDisplayName(installedNyo.name)} (${installedNyo.verseCount}v)`
                      : 'NYO · Ekitabu Ekirukwera (New)'}
                  </option>
                  {translations
                    .filter((t) => !t.isBundled && t.id !== installedNyo?.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} · {cleanDisplayName(t.name)}
                      </option>
                    ))}
                </select>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Book (Runyoro-Rutooro · English)
                </label>
                <select
                  value={pasteBook}
                  onChange={(e) => setPasteBook(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                >
                  {RUNYORO_RUTOORO_BOOKS.map((b) => (
                    <option key={b.number} value={b.nyo}>
                      {b.number}. {b.nyo} ({b.english})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Chapter
                </label>
                <input
                  type="number"
                  min={1}
                  max={150}
                  value={pasteChapter}
                  onChange={(e) => setPasteChapter(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#D99B26]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Start Verse
                </label>
                <input
                  type="number"
                  min={1}
                  max={176}
                  value={pasteStartVerse}
                  onChange={(e) => setPasteStartVerse(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#D99B26]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Type or paste numbered verses (e.g. <span className="font-mono text-slate-300">1 Okubanza Ruhanga...</span>), full references (<span className="font-mono text-slate-300">Yohana 3:16 ...</span>), or copied chapters. Dual-language Split auto-pairs with English <span className="font-mono text-slate-300">KJV/WEB</span>.
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clip = await navigator.clipboard.readText();
                    if (clip) {
                      setPasteRawText((prev) => (prev.trim() ? `${prev.trim()}\n${clip}` : clip));
                      onShowToast('Pasted text from clipboard');
                    }
                  } catch {
                    onShowToast('Press Ctrl+V / Cmd+V inside the box to paste');
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/8 text-slate-200 hover:bg-white/14 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardPaste className="w-3 h-3 text-[#E4B352]" />
                Paste Clipboard
              </button>
            </div>

            <textarea
              rows={4}
              value={pasteRawText}
              onChange={(e) => setPasteRawText(e.target.value)}
              placeholder={`Paste or type ${pasteBook} ${pasteChapter} verses here...\nExample:\n1 Okubanza Ruhanga akahanga iguru n'ensi.\n2 ...`}
              className="w-full bg-[#0B0D11] border border-white/12 rounded-md p-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26] leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {parsedPastedVerses.length > 0
                  ? `${parsedPastedVerses.length} verse${parsedPastedVerses.length === 1 ? '' : 's'} detected · first: ${parsedPastedVerses[0].book} ${parsedPastedVerses[0].chapter}:${parsedPastedVerses[0].verse}`
                  : 'Waiting for verses — saved permanently offline in this browser'}
              </span>
              <div className="flex items-center gap-1.5">
                {pasteRawText && (
                  <button
                    type="button"
                    onClick={() => setPasteRawText('')}
                    className="px-2.5 py-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  disabled={pasteBusy || parsedPastedVerses.length === 0}
                  onClick={() => void handleSavePastedVerses(false)}
                  className="px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-[11px] font-semibold hover:bg-[#EAB308] disabled:opacity-45 cursor-pointer"
                >
                  {pasteBusy ? 'Saving...' : 'Save Offline'}
                </button>
                <button
                  type="button"
                  disabled={pasteBusy || parsedPastedVerses.length === 0}
                  onClick={() => void handleSavePastedVerses(true)}
                  className="px-3 py-1.5 rounded-md bg-[#DC2626] text-white text-[11px] font-semibold hover:bg-red-500 disabled:opacity-45 cursor-pointer inline-flex items-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  Save &amp; Go Live
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Free Online Full-Bible Offline-Pack Download Catalog */}
      {showCatalog && (
        <div className="border-b border-white/10 bg-[#101318] p-4 space-y-3 overflow-y-auto max-h-[65%]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Download Full Bible Versions for Offline Use
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {catalogTotal > 0
                  ? `${catalogTotal.toLocaleString()} free complete translations ready to save directly into your browser for 100% offline worship services.`
                  : 'Save complete 66-book Bible translations directly into your browser database for 100% offline use.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCatalog(false)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              aria-label="Close download catalog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search by version or language (e.g. KJV, BSB, Luganda, Swahili, Runyankore, Kinyarwanda, French)..."
                className="w-full bg-[#161A22] border border-white/12 rounded-md pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  aria-label="Clear catalog search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATALOG_GROUPS.map((g) => {
              const active = !catalogSearch.trim() && catalogGroup === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setCatalogSearch('');
                    setCatalogGroup(g.id);
                  }}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                      : 'bg-[#161A22] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
            {catalogMatched > 0 && (
              <span className="ml-auto text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap pl-2">
                {catalogMatched.toLocaleString()} shown
              </span>
            )}
          </div>

          {(catalogGroup === 'east-africa' ||
            /runyoro|rutooro|rutoro|lunyoro|nyoro|tooro|\bnyo\b|\bttj\b|brr|ekirukwera|baibuli/i.test(
              catalogSearch,
            )) && (
            <div className="rounded-md border border-[#D99B26]/30 bg-[#D99B26]/8 px-3 py-2.5 text-[11px] text-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 max-w-2xl">
                <div className="font-semibold text-[#F5CB70]">
                  Runyoro-Rutooro Bible (Ekitabu Ekirukwera · BRR64 / BRR2008)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Published under copyright by the Bible Society of Uganda, so it is not redistributed in free open-license archives. If you have a licensed MyBible (<span className="font-mono">.SQLite3</span>), <span className="font-mono">.xml</span>, <span className="font-mono">.usfm</span>, <span className="font-mono">.bblx</span>, or <span className="font-mono">.json</span> copy, import it directly—native Runyoro-Rutooro book order (<span className="italic">Okubanza → Okusukuurwa</span>) and OT/NT tabs are built in. Sister Ugandan translations like <strong className="text-white">Runyankore-Rukiga 1964 (NYN)</strong>, <strong className="text-white">Luganda (LUG)</strong>, and <strong className="text-white">Acholi (ACH)</strong> are public-domain below.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowCatalog(false);
                    setPasteTargetId('nyo_custom');
                    setShowPasteDrawer(true);
                  }}
                  className="px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] font-semibold hover:bg-[#EAB308] cursor-pointer whitespace-nowrap"
                >
                  Paste / Build NYO
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCatalog(false);
                    setShowImporter(true);
                  }}
                  className="px-2.5 py-1 rounded border border-white/15 text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
                >
                  Import File
                </button>
                {catalogSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogSearch('');
                      setCatalogGroup('east-africa');
                    }}
                    className="px-2.5 py-1 rounded border border-white/15 text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
                  >
                    Browse East Africa
                  </button>
                )}
              </div>
            </div>
          )}

          {catalogError && (
            <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/25 rounded-md px-3 py-2">
              {catalogError}
            </p>
          )}

          {catalogLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#D99B26]" />
              Loading free Bible archive...
            </div>
          ) : catalogItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 space-y-2">
              <p>No free open-license translations matched &ldquo;{catalogSearch}&rdquo;.</p>
              <p className="text-[11px] text-slate-500">
                Try another language name, browse <strong className="text-slate-300">East Africa</strong>, or import a local Bible file.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/6 border border-white/8 rounded-lg bg-[#13161C] max-h-[290px] overflow-y-auto">
              {catalogItems.map((entry) => {
                const expectedId = `dl_${entry.id.toLowerCase()}`;
                const bundledMatch = (Object.entries(BUNDLED_CATALOG_SOURCE) as Array<
                  [BundledBibleId, { catalogId: string }]
                >).find(([, meta]) => meta.catalogId.toLowerCase() === entry.id.toLowerCase());
                const installed =
                  translations.find((t) => t.id === expectedId) ||
                  (bundledMatch
                    ? translations.find((t) => t.id === bundledMatch[0] && isBundledBibleFull(t))
                    : undefined);
                const isHiddenBundled = Boolean(
                  bundledMatch && hiddenBundledIds.includes(bundledMatch[0]),
                );
                const isDownloading = downloadingId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-[#E4B352] shrink-0">
                          {entry.code}
                        </span>
                        <span className="text-slate-100 font-medium truncate">
                          {entry.englishName}
                        </span>
                        {entry.name &&
                          entry.name.toLowerCase() !== entry.englishName.toLowerCase() && (
                            <span className="text-slate-400 truncate hidden md:inline">
                              · {entry.name}
                            </span>
                          )}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {entry.languageEnglishName || entry.languageName || entry.language.toUpperCase()}
                        {' · '}
                        {entry.books} books
                        {' · '}
                        {entry.verses.toLocaleString()} verses
                        {installed ? ' · Saved offline' : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {installed ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectTranslation(installed, true);
                              setShowCatalog(false);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/35 text-[11px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportTranslationJson(installed)}
                            className="p-1 text-slate-400 hover:text-white cursor-pointer"
                            title={`Save ${installed.code} .json backup file`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteTranslation(installed.id)}
                            className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                            title={`Remove offline ${installed.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : isHiddenBundled && bundledMatch && onRestoreBundledTranslation ? (
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreBundledTranslation(bundledMatch[0]);
                            setShowCatalog(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Restore to Bar
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={downloadingId !== null}
                          onClick={() => void handleDownloadOfflineBible(entry)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] text-[11px] font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {isDownloading ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Downloading...
                            </>
                          ) : (
                            <>
                              <CloudDownload className="w-3 h-3" />
                              Download Offline
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Universal Multi-Format Bible Importer Drawer */}
      {showImporter && (
        <div className="border-b border-white/10 bg-[#101318] p-4 space-y-4 overflow-y-auto max-h-[62%]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Universal Bible Importer — All Extensions Supported
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Stored offline in your browser database for zero-latency search across 31,000+ verses. Footnotes, Strong&apos;s tags, and RTF markup are automatically cleaned on import.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              aria-label="Close importer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-[#D99B26] bg-[#D99B26]/10'
                : 'border-white/15 hover:border-white/30 bg-[#13161C]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={SUPPORTED_EXTENSIONS.join(',')}
              onChange={(e) => void handleFiles(e.target.files)}
              className="hidden"
            />
            <FileUp className="w-5 h-5 text-[#D99B26] mx-auto mb-2" />
            <p className="text-xs font-medium text-white">
              {importBusy ? 'Parsing and indexing Bible file...' : 'Drop Bible file here or click to browse'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 font-mono">
              MyBible (.SQLite3, .zip) · e-Sword (.bblx, .bbli) · FreeShow (.fsb) · OpenLP (.sqlite, .db) · OSIS / Zefania / OpenSong / USFX (.xml) · USFM (.usfm, .sfm) · SQL (.sql) · JSON · CSV · TSV · TXT / VPL · EPUB · DOCX
            </p>
          </div>

          {importError && (
            <p className="text-xs text-red-400 bg-red-950/40 border border-red-500/25 rounded-md px-3 py-2">
              {importError}
            </p>
          )}

          {/* Quick-Test & Download Samples */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Test parser instantly:</span>
              {(['osis', 'zefania', 'usfm', 'json', 'csv', 'vpl'] as const).map((fmt) => (
                <span key={fmt} className="inline-flex items-center border border-white/10 rounded-md overflow-hidden">
                  <button
                    type="button"
                    onClick={() => void handleImportSample(fmt)}
                    className="px-2 py-1 text-[11px] text-slate-200 hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    + {fmt.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSample(fmt)}
                    title={`Download sample ${fmt.toUpperCase()}`}
                    className="px-1.5 py-1 text-slate-400 hover:text-white border-l border-white/10 hover:bg-white/8 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Manage Installed Translations */}
          <div className="border-t border-white/8 pt-3">
            <p className="text-xs font-medium text-slate-300 mb-2">
              Installed Library · <span className="tabular-nums text-slate-400">{translations.length} versions</span>
            </p>
            <div className="divide-y divide-white/6">
              {translations.map((t) => {
                const isEditing = editingTransId === t.id;
                const bCount = Object.keys(t.books || {}).length;
                const isCurrent = t.id === activeTrans?.id;
                return (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitRename(t);
                        }}
                        className="flex flex-wrap items-center gap-2 flex-1 min-w-0"
                      >
                        <input
                          type="text"
                          value={editCode}
                          onChange={(e) =>
                            setEditCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))
                          }
                          placeholder="CODE"
                          aria-label="Translation short code"
                          className="w-24 bg-[#1A1E26] border border-[#D99B26]/60 rounded px-2 py-1 font-mono text-xs text-[#E4B352] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value.slice(0, 80))}
                          placeholder="Display name"
                          aria-label="Translation display name"
                          className="flex-1 min-w-[160px] bg-[#1A1E26] border border-white/15 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                        />
                        <button
                          type="submit"
                          disabled={editSaving || !editCode.trim() || !editName.trim()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] font-semibold text-[11px] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTransId(null)}
                          className="px-2 py-1 rounded text-[11px] text-slate-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-semibold text-[#E4B352]">{t.code}</span>
                          <span className="text-slate-100 truncate">{cleanDisplayName(t.name)}</span>
                          <span className="text-slate-500 whitespace-nowrap tabular-nums">
                            · {t.format} · {bCount} books · {t.verseCount.toLocaleString()} verses
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectTranslation(t, true);
                              setShowImporter(false);
                            }}
                            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                              isCurrent
                                ? 'bg-[#D99B26]/20 text-[#F5CB70]'
                                : 'bg-white/6 text-slate-200 hover:bg-white/12'
                            }`}
                          >
                            {isCurrent ? 'Active' : 'Open'}
                          </button>
                          {!t.isBundled && (
                            <>
                              <button
                                type="button"
                                disabled={cleaningId === t.id}
                                onClick={() => void handleCleanTranslation(t)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-white/6 text-slate-200 hover:bg-white/14 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                title="Strip leftover XML/HTML tags, decode apostrophes, and remove duplicate verse numbers"
                              >
                                <Sparkles className="w-3 h-3 text-[#E4B352]" />
                                {cleaningId === t.id ? 'Cleaning…' : 'Clean text'}
                              </button>
                              {Object.keys(t.books || {}).some((b) => b === 'Genesis' || b === 'John' || b === 'Psalms') && (
                                <button
                                  type="button"
                                  onClick={() => void handleApplyNyoBookNames(t)}
                                  className="px-2 py-1 rounded text-[10px] font-medium bg-[#D99B26]/12 text-[#F5CB70] hover:bg-[#D99B26]/25 whitespace-nowrap cursor-pointer"
                                  title="Rename book headers to native Runyoro-Rutooro (Okubanza -> Okusukuurwa)"
                                >
                                  NYO books
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleExportTranslationJson(t)}
                                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                                title={`Save ${t.code} .json backup`}
                                aria-label={`Export ${t.name}`}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startRename(t)}
                                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                                title={`Rename ${t.code}`}
                                aria-label={`Rename ${t.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={translations.length <= 1}
                                onClick={() => void onDeleteTranslation(t.id)}
                                className="text-slate-400 hover:text-red-400 disabled:opacity-30 p-1 cursor-pointer"
                                title={
                                  translations.length <= 1
                                    ? 'Keep at least one active Bible version'
                                    : `Remove ${t.code}`
                                }
                                aria-label={`Remove ${t.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {t.isBundled && onHideBundledTranslation && (
                            <button
                              type="button"
                              disabled={translations.length <= 1}
                              onClick={() => onHideBundledTranslation(t.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium text-slate-400 hover:text-red-300 hover:bg-red-950/40 disabled:opacity-30 cursor-pointer"
                              title={
                                translations.length <= 1
                                  ? 'Keep at least one active Bible version'
                                  : `Remove ${t.code} from tab bar (can be re-added anytime)`
                              }
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            {hiddenBundledList.length > 0 && onRestoreBundledTranslation && (
              <div className="mt-3 pt-2.5 border-t border-white/8 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400 text-[11px]">Removed built-in versions:</span>
                {hiddenBundledList.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onRestoreBundledTranslation(b.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D99B26]/35 bg-[#D99B26]/10 text-[#F5CB70] hover:bg-[#D99B26]/20 text-[11px] font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add {b.code}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Online Full-Bible Free Lookup Bar */}
      <form
        onSubmit={(e) => void runOnlineLookup(e)}
        className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-white/8 bg-[#0E1116]"
      >
        <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-xs text-slate-400 whitespace-nowrap">Full Bible Online Lookup</span>
        <input
          type="text"
          value={onlineRef}
          onChange={(e) => setOnlineRef(e.target.value)}
          placeholder="Any book/chapter/verse e.g. Exodus 14:13-14, Luke 2:8-14"
          className="flex-1 min-w-[200px] bg-[#161A22] border border-white/10 rounded-md px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
        />
        <select
          value={onlineCode}
          onChange={(e) => setOnlineCode(e.target.value)}
          className="bg-[#161A22] border border-white/10 rounded-md px-2 py-1 text-xs text-slate-200 focus:outline-none"
        >
          {ONLINE_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={onlineLoading}
          className="px-3 py-1 text-xs font-medium rounded-md bg-white/8 text-white hover:bg-white/14 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          {onlineLoading ? 'Fetching...' : 'Fetch Passage'}
        </button>
        {onlineResults.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setOnlineResults([]);
              setOnlineLabel('');
            }}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Clear
          </button>
        )}
      </form>

      {onlineError && (
        <div className="px-4 py-2 text-xs text-amber-300 bg-amber-950/30 border-b border-amber-500/20">
          {onlineError}
        </div>
      )}

      {/* Main Content Area: Online Results OR Search Results OR 3-Column Browser */}
      {onlineResults.length > 0 ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-white/8">
            <span className="font-medium text-[#E4B352]">{onlineLabel}</span>
            <span className="tabular-nums">
              {onlineResults.length} verses · Click to {autoLive ? 'project live' : 'stage in preview'}
            </span>
          </div>
          {onlineResults.map((v) => {
            const sid = `v_${onlineCode.toUpperCase()}_${v.book}_${v.chapter}_${v.verse}`.replace(/\s+/g, '_');
            const isLive = activeSlideId === sid;
            return (
              <div
                key={sid}
                onClick={() =>
                  pushVerse(v.book, v.chapter, v.verse, v.text, undefined, onlineCode.toUpperCase(), 'Public Domain Online')
                }
                onDoubleClick={() =>
                  pushVerse(v.book, v.chapter, v.verse, v.text, true, onlineCode.toUpperCase(), 'Public Domain Online')
                }
                className={`group flex items-start justify-between gap-4 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  isLive
                    ? 'bg-[#DC2626]/12 border-[#DC2626]/50'
                    : 'bg-[#13161C] border-white/6 hover:border-white/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <span className="font-mono font-semibold text-[#E4B352] tabular-nums">
                      {v.book} {v.chapter}:{v.verse}
                    </span>
                    {isLive && <span className="text-[11px] font-semibold text-red-400">· On Air</span>}
                  </div>
                  <p
                    className={`text-slate-100 leading-relaxed ${
                      readingFont === 'serif' ? 'font-serif text-[16px]' : 'text-[14px]'
                    }`}
                  >
                    {v.text}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0 opacity-75 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      pushVerse(v.book, v.chapter, v.verse, v.text, true, onlineCode.toUpperCase(), 'Public Domain Online');
                    }}
                    className="p-1.5 rounded bg-[#DC2626]/20 text-red-300 hover:bg-[#DC2626] hover:text-white transition-colors cursor-pointer"
                    title="Send directly to Live Program"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddCue({
                        id: makeSafeId('cue'),
                        kind: 'verse',
                        title: `${v.book} ${v.chapter}:${v.verse}`,
                        body: v.text,
                        subtitle: `${onlineCode.toUpperCase()} · Online Bible`,
                        obsScene: '',
                        cameraId: '',
                      });
                      onShowToast(`Added ${v.book} ${v.chapter}:${v.verse} to queue`);
                    }}
                    className="p-1.5 rounded bg-white/6 text-slate-300 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                    title="Add to Service Queue"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : searchQuery.trim().length >= 2 ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-white/8">
            <span>
              Matches in <strong className="text-white">{activeTrans.code}</strong>
              {activeCleanName ? ` · ${activeCleanName}` : ''}
            </span>
            <span className="tabular-nums">{localSearchHits.length} results</span>
          </div>
          {localSearchHits.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">
                No offline match for &ldquo;{searchQuery}&rdquo; in {activeTrans.code}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOnlineRef(searchQuery.trim());
                  void runOnlineLookup();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                Lookup &ldquo;{searchQuery}&rdquo; Online
              </button>
            </div>
          ) : (
            localSearchHits.map((h) => {
              const sid = `v_${activeTrans.code}_${h.book}_${h.chapter}_${h.verse}`.replace(/\s+/g, '_');
              const isLive = activeSlideId === sid;
              return (
                <div
                  key={sid}
                  onClick={() => pushVerse(h.book, h.chapter, h.verse, h.text)}
                  onDoubleClick={() => pushVerse(h.book, h.chapter, h.verse, h.text, true)}
                  className={`group flex items-start justify-between gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                    isLive
                      ? 'bg-[#DC2626]/12 border-[#DC2626]/50'
                      : 'bg-[#13161C] border-white/6 hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-[#E4B352] tabular-nums mb-0.5">
                      {h.book} {h.chapter}:{h.verse}
                    </div>
                    <p
                      className={`text-slate-100 leading-relaxed ${
                        readingFont === 'serif' ? 'font-serif text-[16px]' : 'text-[14px]'
                      }`}
                    >
                      {h.text}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pushVerse(h.book, h.chapter, h.verse, h.text, true);
                      }}
                      className="p-1.5 rounded bg-[#DC2626]/20 text-red-300 hover:bg-[#DC2626] hover:text-white cursor-pointer"
                      title="Go Live"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddCue({
                          id: makeSafeId('cue'),
                          kind: 'verse',
                          title: `${h.book} ${h.chapter}:${h.verse}`,
                          body: h.text,
                          subtitle: `${activeTrans.code} · ${activeCleanName}`,
                          obsScene: '',
                          cameraId: '',
                        });
                        onShowToast(`Added ${h.book} ${h.chapter}:${h.verse} to queue`);
                      }}
                      className="p-1.5 rounded bg-white/6 text-slate-300 hover:bg-white/15 cursor-pointer"
                      title="Queue verse"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Scripture Navigator (3-Column Cards or Wide Chapter Reader) */
        <div
          className={`flex-1 min-h-0 ${
            viewMode === 'cards' ? 'grid grid-cols-12 divide-x divide-white/8' : 'flex flex-col'
          }`}
        >
          {viewMode === 'cards' && (
            <>
              {/* Column 1: Books */}
              <div className="col-span-3 flex flex-col min-h-0 bg-[#0E1116]">
                {showTestamentTabs ? (
                  <div className="flex items-center gap-1 p-2 border-b border-white/8">
                    {(['all', 'OT', 'NT'] as const).map((tf) => (
                      <button
                        key={tf}
                        type="button"
                        onClick={() => setTestamentFilter(tf)}
                        className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                          testamentFilter === tf
                            ? 'bg-white/12 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tf === 'all' ? 'All' : tf}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="px-3 py-2.5 border-b border-white/8 text-[11px] font-medium text-slate-400 flex items-center justify-between">
                    <span>Books</span>
                    <span className="font-mono tabular-nums text-slate-500">{availableBooks.length}</span>
                  </div>
                )}
                <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredBooks.map((book) => {
                    const loadedChCount = Object.keys(activeTrans?.books?.[book] || {}).length;
                    const canonChCount = getCanonicalChapterCount(book);
                    const displayChCount = Math.max(loadedChCount, canonChCount);
                    const hasLoaded = loadedChCount > 0;
                    const engHint = getEnglishBookHint(book);
                    return (
                      <button
                        key={book}
                        type="button"
                        onClick={() => handleDropdownBookChange(book)}
                        className={`w-full flex items-center justify-between gap-2 text-left px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          effectiveBook === book
                            ? 'bg-[#D99B26]/18 text-[#F5CB70]'
                            : hasLoaded || activeTrans?.isBundled
                              ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                              : 'text-slate-500 hover:bg-white/5 hover:text-slate-300'
                        }`}
                      >
                        <span className="min-w-0 flex flex-col">
                          <span className="truncate leading-snug">{book}</span>
                          {engHint && (
                            <span
                              className={`text-[10px] font-normal truncate leading-tight ${
                                effectiveBook === book ? 'text-[#F5CB70]/70' : 'text-slate-500'
                              }`}
                            >
                              {engHint}
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[10px] font-mono tabular-nums shrink-0 ${
                            hasLoaded ? 'text-slate-400' : 'text-slate-600'
                          }`}
                          title={
                            hasLoaded
                              ? `${loadedChCount} of ${displayChCount} chapters saved offline`
                              : `${displayChCount} canonical chapters`
                          }
                        >
                          {displayChCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Column 2: Chapters */}
              <div className="col-span-2 flex flex-col min-h-0 bg-[#101319]">
                <div className="px-3 py-2.5 border-b border-white/8 text-[11px] font-medium text-slate-400 flex items-center justify-between">
                  <span>Chapter</span>
                  <span className="font-mono tabular-nums text-slate-500">{chapters.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-1 content-start">
                  {chapters.map((ch) => {
                    const hasChVerses =
                      Object.keys(activeTrans?.books?.[effectiveBook]?.[ch] || {}).length > 0;
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => handleDropdownChapterChange(ch)}
                        className={`py-2 rounded-md text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer ${
                          effectiveChapter === ch
                            ? 'bg-[#D99B26] text-[#0B0D11] font-semibold'
                            : hasChVerses || activeTrans?.isBundled
                              ? 'bg-[#161A22] text-slate-300 hover:bg-white/10 hover:text-white'
                              : 'bg-[#12151C] text-slate-600 hover:bg-white/8 hover:text-slate-300'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Column 3: Verses / Full-Width Chapter Reader */}
          <div
            className={`${
              viewMode === 'cards' ? 'col-span-7' : 'flex-1'
            } flex flex-col min-h-0 bg-[#0B0D11]`}
          >
            <div className="px-4 py-2.5 border-b border-white/8 bg-[#0E1116] space-y-2">
              {editingTransId === activeTrans?.id && !activeTrans.isBundled ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void commitRename(activeTrans);
                  }}
                  className="flex flex-wrap items-center gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={editCode}
                    onChange={(e) =>
                      setEditCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))
                    }
                    placeholder="CODE"
                    aria-label="Short code"
                    className="w-24 bg-[#1A1E26] border border-[#D99B26]/60 rounded px-2 py-1 font-mono text-xs text-[#E4B352] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value.slice(0, 80))}
                    placeholder="Bible version display name"
                    aria-label="Display name"
                    className="flex-1 min-w-[160px] bg-[#1A1E26] border border-white/15 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                  />
                  <button
                    type="submit"
                    disabled={editSaving || !editCode.trim() || !editName.trim()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] font-semibold text-[11px] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTransId(null)}
                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <BookOpen className="w-3.5 h-3.5 text-[#D99B26] shrink-0" />
                    <span className="font-semibold text-white whitespace-nowrap">
                      {effectiveBook ? `${effectiveBook} ${effectiveChapter}` : 'Empty translation'}
                    </span>
                    {effectiveBook && getEnglishBookHint(effectiveBook) && (
                      <span className="text-[11px] text-slate-500 whitespace-nowrap hidden sm:inline">
                        ({getEnglishBookHint(effectiveBook)})
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#E4B352] whitespace-nowrap">{activeTrans.code}</span>
                    {activeCleanName && (
                      <>
                        <span aria-hidden="true" className="hidden xl:inline">·</span>
                        <span className="hidden xl:inline truncate text-slate-300">{activeCleanName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums whitespace-nowrap">
                      {loadedBookCount >= 66 ? `${activeBookCount} books` : `${loadedBookCount}/${activeBookCount} books`} · {verses.length} v.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {speechSupported && verses.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleReadChapter}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          isSpeaking
                            ? 'bg-[#D99B26] text-[#0B0D11] font-semibold'
                            : 'bg-white/6 text-slate-200 hover:bg-white/12'
                        }`}
                        title={
                          isSpeaking
                            ? 'Stop reading chapter aloud'
                            : `Read ${effectiveBook} ${effectiveChapter} aloud from verse ${focusedVerse ?? effectiveVerse}`
                        }
                      >
                        {isSpeaking ? (
                          <>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3 text-[#E4B352]" />
                            Listen
                          </>
                        )}
                      </button>
                    )}
                    {!activeTrans.isBundled && (
                      <>
                        <button
                          type="button"
                          disabled={cleaningId === activeTrans.id}
                          onClick={() => void handleCleanTranslation(activeTrans)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                          title="Clean XML/HTML tags, apostrophes, mojibake, and duplicate leading verse numbers and save"
                        >
                          <Sparkles className="w-3 h-3 text-[#E4B352]" />
                          {cleaningId === activeTrans.id ? 'Cleaning…' : 'Clean Text'}
                        </button>
                        {activeHasEnglishBooks && (
                          <button
                            type="button"
                            onClick={() => void handleApplyNyoBookNames(activeTrans)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#E4B352] hover:text-[#F5CB70] transition-colors whitespace-nowrap cursor-pointer"
                            title="Rename English book headers to native Runyoro-Rutooro (Okubanza -> Okusukuurwa)"
                          >
                            NYO Books
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startRename(activeTrans)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                          title={`Edit code & name (${activeTrans.format})`}
                        >
                          <Pencil className="w-3 h-3" />
                          Rename
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div
              ref={verseListScrollRef}
              className="flex-1 overflow-y-auto p-3.5"
            >
              {verses.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  {isHydratingActive ? (
                    <div className="inline-flex items-center gap-2 text-xs text-slate-300">
                      <Loader2 className="w-4 h-4 animate-spin text-[#D99B26]" />
                      Downloading complete 66-book {activeTrans.code} offline (one-time sync)…
                    </div>
                  ) : activeTrans.isBundled ? (
                    <>
                      <p className="text-xs text-slate-400">
                        {effectiveBook} {effectiveChapter} is waiting for the full 66-book {activeTrans.code} download.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {onRequestHydrateBundled && (
                          <button
                            type="button"
                            onClick={() => onRequestHydrateBundled(activeTrans.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
                          >
                            <CloudDownload className="w-3.5 h-3.5" />
                            Load All 66 Books ({activeTrans.code})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const ref = `${getEnglishBookHint(effectiveBook) || effectiveBook} ${effectiveChapter}`;
                            setOnlineCode(activeTrans.id === 'web' || activeTrans.id === 'asv' ? activeTrans.id : 'kjv');
                            setOnlineRef(ref);
                            void runOnlineLookup();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-slate-200 text-xs hover:bg-white/8 cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Lookup Chapter Online
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-slate-400">
                        No verses saved yet for <strong className="text-slate-200">{effectiveBook} {effectiveChapter}</strong> in {activeTrans.code}.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPasteTargetId(activeTrans.id);
                            setPasteBook(effectiveBook);
                            setPasteChapter(effectiveChapter);
                            setPasteStartVerse(1);
                            setShowPasteDrawer(true);
                            setShowCatalog(false);
                            setShowImporter(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5" />
                          Paste {effectiveBook} {effectiveChapter} Verses
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowImporter(true);
                            setShowPasteDrawer(false);
                            setShowCatalog(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-slate-200 text-xs hover:bg-white/8 cursor-pointer"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                          Import Full File
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : viewMode === 'reader' ? (
                /* Clean Pulpit Chapter Reader Mode */
                <article className="max-w-[74ch] mx-auto py-4 px-2 sm:px-5 space-y-5">
                  <header className="border-b border-white/10 pb-3 flex items-baseline justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-white tracking-tight">
                        {effectiveBook} {effectiveChapter}
                      </h2>
                      {getEnglishBookHint(effectiveBook) && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {getEnglishBookHint(effectiveBook)} {effectiveChapter} · {activeTrans.code}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {autoLive ? 'Click verse goes live' : 'Click previews · Double-click goes live'}
                    </span>
                  </header>

                  <div className={`text-[#F4F6FA] leading-[1.9] ${readingTextClass}`}>
                    {verses.map((v) => {
                      const sid = `v_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${v.number}`.replace(/\s+/g, '_');
                      const isLive = activeSlideId === sid;
                      const isPreview = previewSlideId === sid && !isLive;
                      const isSpoken = speakingVerseNum === v.number;
                      const isFocused = focusedVerse === v.number && !isLive && !isPreview;
                      return (
                        <span
                          key={v.number}
                          ref={(el) => {
                            if (el) verseNodeRefs.current.set(v.number, el);
                            else verseNodeRefs.current.delete(v.number);
                          }}
                          onClick={() => {
                            setSelectedVerse(v.number);
                            setFocusedVerse(v.number);
                            pushVerse(effectiveBook, effectiveChapter, v.number, v.text);
                          }}
                          onDoubleClick={() => {
                            setSelectedVerse(v.number);
                            setFocusedVerse(v.number);
                            pushVerse(effectiveBook, effectiveChapter, v.number, v.text, true);
                          }}
                          className={`inline rounded px-1 py-0.5 cursor-pointer transition-colors ${
                            isLive
                              ? 'bg-[#DC2626]/28 text-white ring-1 ring-[#DC2626]/70'
                              : isSpoken
                                ? 'bg-[#D99B26]/25 text-white ring-1 ring-[#D99B26]/70'
                                : isPreview
                                  ? 'bg-[#16A34A]/22 text-white ring-1 ring-[#16A34A]/60'
                                  : isFocused
                                    ? 'bg-white/10 text-white'
                                    : 'hover:bg-white/[0.06]'
                          }`}
                        >
                          <sup className="font-mono text-[0.68em] font-bold text-[#F0B94D] mr-1 select-none tabular-nums">
                            {v.number}
                          </sup>
                          {v.text}{' '}
                        </span>
                      );
                    })}
                  </div>
                </article>
              ) : (
                /* Verse Cards View */
                <div className="space-y-2">
                  {verses.map((v) => {
                    const sid = `v_${activeTrans.code}_${effectiveBook}_${effectiveChapter}_${v.number}`.replace(/\s+/g, '_');
                    const isLive = activeSlideId === sid;
                    const isPreview = previewSlideId === sid && !isLive;
                    const isSpoken = speakingVerseNum === v.number;
                    const isFocused = focusedVerse === v.number && !isLive && !isPreview;
                    const isInDropdownRange =
                      effectiveEndVerse > effectiveVerse &&
                      v.number >= effectiveVerse &&
                      v.number <= effectiveEndVerse;
                    const isChecked = selectedRange.includes(v.number);
                    const isEditingThisVerse = editingVerseNum === v.number && !activeTrans.isBundled;
                    const secBookKey = findMatchingBookKey(secondaryTrans?.books, effectiveBook);
                    const rawSecondary = secBookKey
                      ? secondaryTrans?.books?.[secBookKey]?.[effectiveChapter]?.[v.number] || ''
                      : '';
                    const secondaryPreview = rawSecondary
                      ? getSafeVerseText(rawSecondary, secondaryTrans?.isBundled)
                      : '';
                    return (
                      <div
                        key={v.number}
                        ref={(el) => {
                          if (el) verseNodeRefs.current.set(v.number, el);
                          else verseNodeRefs.current.delete(v.number);
                        }}
                        onClick={() => {
                          if (isEditingThisVerse) return;
                          setSelectedVerse(v.number);
                          setFocusedVerse(v.number);
                          pushVerse(effectiveBook, effectiveChapter, v.number, v.text);
                        }}
                        onDoubleClick={() => {
                          if (isEditingThisVerse) return;
                          setSelectedVerse(v.number);
                          setFocusedVerse(v.number);
                          pushVerse(effectiveBook, effectiveChapter, v.number, v.text, true);
                        }}
                        className={`group flex items-start gap-3 px-4 py-3.5 rounded-lg border cursor-pointer transition-colors ${
                          isLive
                            ? 'bg-[#DC2626]/12 border-[#DC2626]/60'
                            : isSpoken
                              ? 'bg-[#D99B26]/14 border-[#D99B26]/60'
                              : isPreview
                                ? 'bg-[#16A34A]/10 border-[#16A34A]/50'
                                : isInDropdownRange || isFocused
                                  ? 'bg-[#171C26] border-[#D99B26]/45'
                                  : 'bg-[#13161C] border-white/7 hover:border-white/20'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            setSelectedRange((prev) =>
                              e.target.checked
                                ? [...prev, v.number]
                                : prev.filter((x) => x !== v.number),
                            );
                          }}
                          aria-label={`Select verse ${v.number} for multi-verse projection`}
                          className="mt-1.5 accent-[#D99B26] cursor-pointer shrink-0"
                        />
                        <span className="font-mono text-xs font-bold tabular-nums text-[#F0B94D] w-7 shrink-0 pt-1 text-right">
                          {v.number}
                        </span>
                        <div className="flex-1 min-w-0">
                          {isEditingThisVerse ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="space-y-2"
                            >
                              <textarea
                                value={editVerseDraft}
                                onChange={(e) => setEditVerseDraft(e.target.value)}
                                rows={3}
                                autoFocus
                                aria-label={`Edit text for verse ${v.number}`}
                                className="w-full bg-[#0B0D11] border border-[#D99B26]/60 rounded-md px-3 py-2 text-sm text-white leading-relaxed focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={editVerseSaving || !editVerseDraft.trim()}
                                  onClick={() => void handleSaveEditedVerse(v.number)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] font-semibold text-xs hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  {editVerseSaving ? 'Saving…' : 'Save Verse'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingVerseNum(null);
                                    setEditVerseDraft('');
                                  }}
                                  className="px-2 py-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className={`text-[#F4F6FA] leading-[1.72] ${readingTextClass}`}>
                                {v.text}
                              </p>
                              {secondaryPreview && secondaryTrans && (
                                <p className="text-[13px] text-slate-300/85 leading-relaxed mt-2 pt-1.5 border-t border-white/6">
                                  <span className="font-mono text-[11px] text-[#E4B352]/80 mr-1.5">
                                    {secondaryTrans.code}
                                  </span>
                                  {secondaryPreview}
                                </p>
                              )}
                              {(isLive || isPreview || isSpoken) && (
                                <p
                                  className={`text-[11px] font-medium mt-1.5 ${
                                    isLive
                                      ? 'text-red-400'
                                      : isSpoken
                                        ? 'text-[#F5CB70]'
                                        : 'text-emerald-400'
                                  }`}
                                >
                                  {isLive
                                    ? 'On Air · Live Program'
                                    : isSpoken
                                      ? 'Reading aloud…'
                                      : 'Staged in Preview'}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                        {!isEditingThisVerse && (
                          <div className="flex items-center gap-1 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
                            {!activeTrans.isBundled && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingVerseNum(v.number);
                                  setEditVerseDraft(v.text);
                                }}
                                className="p-1.5 rounded bg-white/6 text-slate-400 hover:bg-white/15 hover:text-white cursor-pointer"
                                title={`Edit verse ${v.number} text`}
                                aria-label={`Edit verse ${v.number}`}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedVerse(v.number);
                                setFocusedVerse(v.number);
                                pushVerse(effectiveBook, effectiveChapter, v.number, v.text, true);
                              }}
                              className="px-2 py-1 rounded text-[11px] font-semibold bg-[#DC2626]/20 text-red-300 hover:bg-[#DC2626] hover:text-white transition-colors cursor-pointer"
                              title="Send to Live Program"
                            >
                              Live
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAddCue({
                                  id: makeSafeId('cue'),
                                  kind: 'verse',
                                  title: `${effectiveBook} ${effectiveChapter}:${v.number}`,
                                  body: v.text,
                                  subtitle: `${activeTrans.code} · ${activeCleanName}`,
                                  obsScene: '',
                                  cameraId: '',
                                });
                                onShowToast(`Queued ${effectiveBook} ${effectiveChapter}:${v.number}`);
                              }}
                              className="p-1.5 rounded bg-white/6 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                              title="Add to Service Queue"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Prev / Next Chapter Navigation Footer */}
              {(prevTarget || nextTarget) && (
                <div className="mt-5 pt-3 border-t border-white/8 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={!prevTarget}
                    onClick={() => goToChapterTarget(prevTarget)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 text-xs text-slate-300 hover:bg-white/6 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    {prevTarget ? `${prevTarget.book} ${prevTarget.chapter}` : 'Start'}
                  </button>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {effectiveBook} {effectiveChapter} · {verses.length} verses
                  </span>
                  <button
                    type="button"
                    disabled={!nextTarget}
                    onClick={() => goToChapterTarget(nextTarget)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 text-xs text-slate-300 hover:bg-white/6 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                  >
                    {nextTarget ? `${nextTarget.book} ${nextTarget.chapter}` : 'End'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
