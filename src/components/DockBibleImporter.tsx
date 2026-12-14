import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  CloudDownload,
  FileUp,
  Library,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { makeSafeId, type BibleTranslation } from '../types';
import {
  BUNDLED_CATALOG_SOURCE,
  BUNDLED_TRANSLATIONS,
  CANONICAL_BOOKS,
  SUPPORTED_EXTENSIONS,
  type BundledBibleId,
} from '../lib/bibleData';
import { parseBibleFile, parsePastedPassage } from '../lib/bibleParser';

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
  { id: 'all', label: 'All' },
] as const;

type ImportSubTab = 'file' | 'catalog' | 'paste' | 'installed';

interface DockBibleImporterProps {
  translations: BibleTranslation[];
  activeTransId: string;
  hiddenBundledIds: string[];
  onImportTranslation: (translation: BibleTranslation) => Promise<void>;
  onDeleteTranslation: (id: string) => Promise<void>;
  onHideBundled: (id: string) => void;
  onRestoreBundled: (id: string) => void;
  onSelectActive: (id: string) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function DockBibleImporter({
  translations,
  activeTransId,
  hiddenBundledIds,
  onImportTranslation,
  onDeleteTranslation,
  onHideBundled,
  onRestoreBundled,
  onSelectActive,
  onNotify,
  onClose,
}: DockBibleImporterProps) {
  const [subTab, setSubTab] = useState<ImportSubTab>('file');

  // Local file upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [lastResult, setLastResult] = useState<{
    code: string;
    name: string;
    format: string;
    verses: number;
    books: number;
  } | null>(null);

  // Free online catalog state
  const [catalogGroup, setCatalogGroup] = useState<string>('featured');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogItems, setCatalogItems] = useState<CatalogBibleEntry[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Paste verses state
  const [pasteTargetId, setPasteTargetId] = useState<string>('__new__');
  const [pasteCode, setPasteCode] = useState('');
  const [pasteName, setPasteName] = useState('');
  const [pasteBook, setPasteBook] = useState('Psalms');
  const [pasteChapter, setPasteChapter] = useState(23);
  const [pasteStartVerse, setPasteStartVerse] = useState(1);
  const [pasteText, setPasteText] = useState('');
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteError, setPasteError] = useState('');

  const installedIds = useMemo(
    () => new Set(translations.map((t) => t.id.toLowerCase())),
    [translations],
  );
  const installedCodes = useMemo(
    () => new Set(translations.map((t) => t.code.toUpperCase())),
    [translations],
  );
  const importedOnly = useMemo(
    () => translations.filter((t) => !t.isBundled),
    [translations],
  );
  const hiddenBundledList = useMemo(
    () => BUNDLED_TRANSLATIONS.filter((b) => hiddenBundledIds.includes(b.id)),
    [hiddenBundledIds],
  );

  // Fetch online catalog when Catalog tab is open
  useEffect(() => {
    if (subTab !== 'catalog') return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      setCatalogError('');
      try {
        const params = new URLSearchParams({
          group: catalogGroup,
          limit: catalogQuery.trim() ? '60' : '35',
        });
        if (catalogQuery.trim()) params.set('q', catalogQuery.trim());
        const resp = await fetch(`/api/bible/catalog?${params.toString()}`);
        const data = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setCatalogError(data.error || 'Could not load online Bible catalog.');
          setCatalogItems([]);
          return;
        }
        setCatalogTotal(Number(data.totalAvailable || 0));
        setCatalogItems(Array.isArray(data.translations) ? data.translations : []);
      } catch {
        if (!cancelled) {
          setCatalogError('Offline or catalog unreachable. Use File Upload to import Bibles offline.');
          setCatalogItems([]);
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }, catalogQuery.trim() ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [subTab, catalogGroup, catalogQuery]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFileBusy(true);
    setFileError('');
    try {
      let last: BibleTranslation | null = null;
      for (const file of Array.from(files)) {
        const parsed = await parseBibleFile(file);
        await onImportTranslation(parsed);
        last = parsed;
      }
      if (last) {
        const bookCount = Object.keys(last.books || {}).length;
        setLastResult({
          code: last.code,
          name: last.name,
          format: last.format,
          verses: last.verseCount,
          books: bookCount,
        });
        onSelectActive(last.id);
        onNotify(`Imported ${last.code} (${last.verseCount.toLocaleString()} verses)`);
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Failed to parse Bible file.');
    } finally {
      setFileBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadCatalog = async (entry: CatalogBibleEntry) => {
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
      const matchedBundled = (
        Object.entries(BUNDLED_CATALOG_SOURCE) as Array<
          [BundledBibleId, { catalogId: string; code: string; name: string; language: string }]
        >
      ).find(([, meta]) => meta.catalogId.toLowerCase() === entry.id.toLowerCase());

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
      onSelectActive(finalTrans.id);
      onNotify(`Saved ${finalTrans.code} offline (${finalTrans.verseCount.toLocaleString()} verses)`);
    } catch {
      setCatalogError(`Could not download ${entry.code}. Check your connection.`);
    } finally {
      setDownloadingId(null);
    }
  };

  const parsedPaste = useMemo(
    () => parsePastedPassage(pasteText, pasteBook, pasteChapter, pasteStartVerse),
    [pasteText, pasteBook, pasteChapter, pasteStartVerse],
  );

  const handleSavePasted = async () => {
    if (parsedPaste.length === 0) {
      setPasteError('Paste at least one verse line first.');
      return;
    }
    setPasteBusy(true);
    setPasteError('');
    try {
      let target: BibleTranslation;
      if (pasteTargetId === '__new__') {
        const cleanCode = (pasteCode.trim() || 'CUSTOM').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'CUSTOM';
        const cleanLabel = pasteName.trim() || `${cleanCode} Bible`;
        target = {
          id: makeSafeId(`bible_${cleanCode.toLowerCase()}`),
          code: cleanCode,
          name: cleanLabel,
          language: 'Custom',
          format: 'Pasted · Offline',
          isBundled: false,
          verseCount: 0,
          importedAt: Date.now(),
          books: {},
        };
      } else {
        const existing = importedOnly.find((t) => t.id === pasteTargetId);
        if (!existing) {
          setPasteError('Choose a valid Bible or create a new one.');
          return;
        }
        target = {
          ...existing,
          books: { ...existing.books },
        };
      }

      for (const item of parsedPaste) {
        const bookMap = { ...(target.books[item.book] || {}) };
        const chMap = { ...(bookMap[item.chapter] || {}) };
        chMap[item.verse] = item.text;
        bookMap[item.chapter] = chMap;
        target.books[item.book] = bookMap;
      }

      let count = 0;
      for (const chMap of Object.values(target.books)) {
        for (const vMap of Object.values(chMap)) {
          count += Object.keys(vMap).length;
        }
      }
      target.verseCount = count;

      await onImportTranslation(target);
      onSelectActive(target.id);
      setPasteText('');
      onNotify(`Saved ${parsedPaste.length} verse(s) to ${target.code}`);
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'Could not save pasted verses.');
    } finally {
      setPasteBusy(false);
    }
  };

  return (
    <div className="rounded-md border border-[#D99B26]/45 bg-[#12161E] p-2 space-y-2">
      <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
        <span className="text-[10px] uppercase tracking-wider font-bold text-[#F5CB70]">
          Import &amp; Manage Bibles
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close Bible importer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-4 rounded border border-white/10 overflow-hidden bg-[#0B0D11] text-[9px] font-semibold">
        {([
          { id: 'file', label: 'File', icon: FileUp },
          { id: 'catalog', label: 'Catalog', icon: CloudDownload },
          { id: 'paste', label: 'Paste', icon: ClipboardPaste },
          { id: 'installed', label: `List (${translations.length})`, icon: Library },
        ] as Array<{ id: ImportSubTab; label: string; icon: typeof FileUp }>).map((t, i) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`py-1 px-0.5 flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                i > 0 ? 'border-l border-white/10' : ''
              } ${
                active
                  ? 'bg-[#D99B26] text-[#0B0D11]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. LOCAL FILE UPLOAD (OFFLINE) */}
      {subTab === 'file' && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={SUPPORTED_EXTENSIONS.join(',')}
            onChange={(e) => void handleFiles(e.target.files)}
            className="hidden"
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void handleFiles(e.dataTransfer.files);
            }}
            onClick={() => !fileBusy && fileInputRef.current?.click()}
            className={`rounded border border-dashed p-3 text-center space-y-1.5 cursor-pointer transition-colors ${
              dragOver
                ? 'border-[#D99B26] bg-[#D99B26]/12'
                : 'border-white/20 bg-[#0B0D11] hover:border-[#D99B26]/65'
            }`}
          >
            {fileBusy ? (
              <Loader2 className="w-4 h-4 text-[#D99B26] animate-spin mx-auto" />
            ) : (
              <FileUp className="w-4 h-4 text-[#D99B26] mx-auto" />
            )}
            <p className="text-[11px] font-semibold text-white">
              {fileBusy ? 'Parsing & saving offline…' : 'Drop Bible file or click to browse'}
            </p>
            <p className="text-[9px] text-slate-400 leading-snug">
              XML (OSIS / Zefania / USFX), USFM, JSON, SQLite / MyBible (.bblx, .SQLite3), CSV, TXT/VPL, or ZIP — saved permanently offline &amp; synced to Studio.
            </p>
          </div>

          {fileError && (
            <p className="text-[10px] text-red-400 bg-red-950/35 border border-red-500/30 rounded px-2 py-1">
              {fileError}
            </p>
          )}

          {lastResult && (
            <div className="rounded border border-emerald-500/35 bg-emerald-950/25 px-2 py-1.5 text-[10px] text-emerald-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold truncate">
                  {lastResult.code} · {lastResult.name}
                </p>
                <p className="text-[9px] text-emerald-300/80 font-mono">
                  {lastResult.books} books · {lastResult.verses.toLocaleString()} verses · {lastResult.format}
                </p>
              </div>
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            </div>
          )}
        </div>
      )}

      {/* 2. FREE ONLINE BIBLE CATALOG */}
      {subTab === 'catalog' && (
        <div className="space-y-1.5">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder={`Search ${catalogTotal > 0 ? `${catalogTotal.toLocaleString()}+` : 'free'} Bibles (Swahili, Luganda, KJV…)`}
              className="w-full bg-[#0B0D11] border border-white/12 rounded pl-6 pr-6 py-1 text-[10px] text-white"
            />
            {catalogQuery && (
              <button
                type="button"
                onClick={() => setCatalogQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {CATALOG_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setCatalogGroup(g.id)}
                className={`px-1.5 py-0.5 rounded border text-[9px] font-medium cursor-pointer ${
                  catalogGroup === g.id
                    ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                    : 'border-white/10 bg-[#0B0D11] text-slate-400 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {catalogError && (
            <p className="text-[10px] text-red-400 bg-red-950/35 border border-red-500/30 rounded px-2 py-1">
              {catalogError}
            </p>
          )}

          <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
            {catalogLoading ? (
              <div className="flex items-center justify-center gap-1.5 py-5 text-[10px] text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D99B26]" />
                Loading catalog…
              </div>
            ) : catalogItems.length === 0 ? (
              <p className="text-[10px] text-slate-500 text-center py-4">
                No matching translations found.
              </p>
            ) : (
              catalogItems.map((entry) => {
                const isBusy = downloadingId === entry.id;
                const alreadyHave =
                  installedIds.has(entry.id.toLowerCase()) ||
                  installedIds.has(`cat_${entry.id.toLowerCase()}`) ||
                  installedCodes.has(entry.code.toUpperCase());
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-1.5 p-1.5 rounded border border-white/8 bg-[#0B0D11]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold text-white truncate">
                        <span className="font-mono text-[#E4B352] mr-1">{entry.code}</span>
                        {entry.englishName || entry.name}
                      </p>
                      <p className="text-[9px] text-slate-400 truncate">
                        {entry.languageEnglishName || entry.languageName || entry.language} · {entry.books} books
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy || Boolean(downloadingId)}
                      onClick={() => void handleDownloadCatalog(entry)}
                      className={`px-2 py-1 rounded text-[9px] font-semibold shrink-0 cursor-pointer inline-flex items-center gap-1 disabled:opacity-50 ${
                        alreadyHave
                          ? 'border border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                          : 'bg-[#D99B26] hover:bg-[#EAB308] text-[#0B0D11]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      ) : alreadyHave ? (
                        <Check className="w-2.5 h-2.5" />
                      ) : (
                        <CloudDownload className="w-2.5 h-2.5" />
                      )}
                      {isBusy ? 'Saving…' : alreadyHave ? 'Re-save' : 'Get'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. PASTE PASSAGE / CREATE TRANSLATION */}
      {subTab === 'paste' && (
        <div className="space-y-1.5">
          <select
            value={pasteTargetId}
            onChange={(e) => setPasteTargetId(e.target.value)}
            className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1 text-[10px] text-white"
            aria-label="Target Bible"
          >
            <option value="__new__">+ Create New Bible Translation</option>
            {importedOnly.map((t) => (
              <option key={t.id} value={t.id}>
                Append to: {t.code} ({t.name})
              </option>
            ))}
          </select>

          {pasteTargetId === '__new__' && (
            <div className="grid grid-cols-12 gap-1">
              <input
                type="text"
                value={pasteCode}
                onChange={(e) => setPasteCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. LUG)"
                maxLength={12}
                className="col-span-4 bg-[#0B0D11] border border-white/12 rounded px-1.5 py-1 text-[10px] font-mono text-white uppercase"
              />
              <input
                type="text"
                value={pasteName}
                onChange={(e) => setPasteName(e.target.value)}
                placeholder="Full Bible name (e.g. Luganda Bible)"
                className="col-span-8 bg-[#0B0D11] border border-white/12 rounded px-1.5 py-1 text-[10px] text-white"
              />
            </div>
          )}

          <div className="grid grid-cols-12 gap-1">
            <select
              value={pasteBook}
              onChange={(e) => setPasteBook(e.target.value)}
              className="col-span-6 bg-[#0B0D11] border border-white/12 rounded px-1.5 py-1 text-[10px] text-white"
              aria-label="Default book"
            >
              {CANONICAL_BOOKS.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={150}
              value={pasteChapter}
              onChange={(e) => setPasteChapter(Math.max(1, Number(e.target.value) || 1))}
              className="col-span-3 bg-[#0B0D11] border border-white/12 rounded px-1.5 py-1 text-[10px] font-mono text-white"
              title="Chapter"
              aria-label="Chapter"
            />
            <input
              type="number"
              min={1}
              max={176}
              value={pasteStartVerse}
              onChange={(e) => setPasteStartVerse(Math.max(1, Number(e.target.value) || 1))}
              className="col-span-3 bg-[#0B0D11] border border-white/12 rounded px-1.5 py-1 text-[10px] font-mono text-white"
              title="Start verse"
              aria-label="Start verse"
            />
          </div>

          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'1 The LORD is my shepherd...\n2 He maketh me to lie down...\nOr paste "John 3:16 For God so loved..."'}
            className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-[10px] text-white resize-y leading-snug"
          />

          {pasteError && (
            <p className="text-[10px] text-red-400">{pasteError}</p>
          )}

          <button
            type="button"
            disabled={pasteBusy || parsedPaste.length === 0}
            onClick={() => void handleSavePasted()}
            className="w-full py-1.5 rounded bg-[#D99B26] hover:bg-[#EAB308] disabled:opacity-45 text-[#0B0D11] text-[10px] font-bold cursor-pointer"
          >
            {pasteBusy
              ? 'Saving…'
              : `Save ${parsedPaste.length} Verse${parsedPaste.length === 1 ? '' : 's'} Offline`}
          </button>
        </div>
      )}

      {/* 4. INSTALLED BIBLES LIST */}
      {subTab === 'installed' && (
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
          {translations.map((t) => {
            const isActive = t.id === activeTransId;
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between gap-1.5 p-1.5 rounded border ${
                  isActive
                    ? 'border-[#D99B26] bg-[#D99B26]/10'
                    : 'border-white/8 bg-[#0B0D11]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectActive(t.id);
                    onNotify(`Active Bible: ${t.code}`);
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-white truncate">
                    <span className="font-mono text-[#E4B352] mr-1">{t.code}</span>
                    {t.name}
                  </p>
                  <p className="text-[9px] text-slate-400 font-mono truncate">
                    {t.verseCount.toLocaleString()} v · {t.isBundled ? 'Built-in' : t.format}
                  </p>
                </button>
                {translations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (t.isBundled) {
                        onHideBundled(t.id);
                      } else {
                        void onDeleteTranslation(t.id);
                      }
                    }}
                    className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                    title={t.isBundled ? `Hide ${t.code}` : `Delete ${t.code}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {hiddenBundledList.length > 0 && (
            <div className="pt-1 border-t border-white/8 space-y-1">
              <span className="text-[9px] uppercase tracking-wider text-slate-500 block">
                Hidden Built-in Bibles
              </span>
              <div className="flex flex-wrap gap-1">
                {hiddenBundledList.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onRestoreBundled(b.id)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/12 bg-[#0B0D11] text-[9px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5 text-[#D99B26]" />
                    Restore {b.code}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
