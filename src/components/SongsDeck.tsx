import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Download,
  FileUp,
  Globe,
  ListPlus,
  Loader2,
  Music,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SermonCue, SlidePayload, WorshipSong } from '../types';
import { makeSafeId } from '../types';
import {
  parseLyricsToSections,
  parseSongFile,
  serializeSectionsToText,
  splitSectionsByLineLimit,
} from '../lib/songStore';

const LINES_PER_SLIDE_OPTIONS = [
  { value: 0, label: 'Auto' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 6, label: '6' },
  { value: 8, label: '8' },
];

const QUICK_SECTION_TAGS = ['[Verse 1]', '[Verse 2]', '[Chorus]', '[Pre-Chorus]', '[Bridge]', '[Tag]'];

interface SongsDeckProps {
  songs: WorshipSong[];
  onSaveSong: (song: WorshipSong) => Promise<void>;
  onDeleteSong: (id: string) => Promise<void>;
  autoLive: boolean;
  onStageSlide: (slide: SlidePayload, forceLive?: boolean) => void;
  onAddCue: (cue: SermonCue) => void;
  onAddCuesBulk: (cues: SermonCue[]) => void;
  activeSlideId: string;
  previewSlideId: string;
  onShowToast: (msg: string) => void;
}

interface OnlineSongHit {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  lyrics: string;
  source: string;
}

const SUGGESTED_QUERIES = [
  'Way Maker Sinach',
  'Goodness of God',
  'What a Beautiful Name',
  '10,000 Reasons',
  'How Great Is Our God',
  'Oceans Hillsong',
  'Yesu Ni Bwana',
  'Nara Tim Godfrey',
];

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SongsDeck({
  songs,
  onSaveSong,
  onDeleteSong,
  autoLive,
  onStageSlide,
  onAddCue,
  onAddCuesBulk,
  activeSlideId,
  previewSlideId,
  onShowToast,
}: SongsDeckProps) {
  const [selectedId, setSelectedId] = useState<string>(songs[0]?.id || '');
  const [libraryFilter, setLibraryFilter] = useState('');
  const [mode, setMode] = useState<'library' | 'online' | 'edit'>('library');
  const [readingFont, setReadingFont] = useState<'sans' | 'serif'>('sans');
  const [linesPerSlide, setLinesPerSlide] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('sc_song_lines_per_slide'));
      if ([0, 1, 2, 3, 4, 6, 8].includes(saved)) return saved;
    } catch {
      // Ignore storage error
    }
    return 0;
  });

  useEffect(() => {
    try {
      localStorage.setItem('sc_song_lines_per_slide', String(linesPerSlide));
    } catch {
      // Ignore storage error
    }
  }, [linesPerSlide]);

  // Online search state
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [onlineHits, setOnlineHits] = useState<OnlineSongHit[]>([]);
  const [previewHit, setPreviewHit] = useState<OnlineSongHit | null>(null);
  const [savingHitId, setSavingHitId] = useState<string | null>(null);

  // Song editor (Type / Paste) state
  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editKey, setEditKey] = useState('');
  const [editLanguage, setEditLanguage] = useState('');
  const [editLyrics, setEditLyrics] = useState('');
  const [editSource, setEditSource] = useState('Manual');
  const [editSaving, setEditSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lyricsAreaRef = useRef<HTMLTextAreaElement>(null);

  const filteredSongs = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter((s) => {
      if (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.language || '').toLowerCase().includes(q)
      ) {
        return true;
      }
      return s.sections.some((sec) => sec.lines.toLowerCase().includes(q));
    });
  }, [songs, libraryFilter]);

  const activeSong =
    songs.find((s) => s.id === selectedId) || filteredSongs[0] || songs[0] || null;

  // Dynamically chunk active song's stanzas according to selected linesPerSlide
  const displaySections = useMemo(
    () => (activeSong ? splitSectionsByLineLimit(activeSong.sections, linesPerSlide) : []),
    [activeSong, linesPerSlide],
  );

  const savedSignatureSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of songs) {
      set.add(`${s.title.toLowerCase().trim()}__${s.artist.toLowerCase().trim()}`);
    }
    return set;
  }, [songs]);

  const previewHitSections = useMemo(
    () => (previewHit ? parseLyricsToSections(previewHit.lyrics, linesPerSlide) : []),
    [previewHit, linesPerSlide],
  );

  const editPreviewSections = useMemo(
    () => parseLyricsToSections(editLyrics, linesPerSlide),
    [editLyrics, linesPerSlide],
  );

  const buildSongSlide = (
    song: WorshipSong,
    sec: { id: string; label: string; lines: string },
  ): SlidePayload => ({
    id: `song_${song.id}_${sec.id}`,
    kind: 'quote',
    title: `${song.title} · ${sec.label}`,
    body: sec.lines,
    subtitle: song.artist || 'Worship Lyric',
  });

  const pushSection = (
    song: WorshipSong,
    sec: { id: string; label: string; lines: string },
    forceLive?: boolean,
  ) => {
    onStageSlide(buildSongSlide(song, sec), forceLive ?? autoLive);
  };

  const queueSingleSection = (
    song: WorshipSong,
    sec: { id: string; label: string; lines: string },
  ) => {
    onAddCue({
      id: makeSafeId('cue'),
      kind: 'quote',
      title: `${song.title} · ${sec.label}`,
      body: sec.lines,
      subtitle: song.artist || 'Worship Lyric',
      obsScene: '',
      cameraId: '',
    });
    onShowToast(`Queued ${song.title} (${sec.label})`);
  };

  const queueAllSections = (song: WorshipSong) => {
    const secs = splitSectionsByLineLimit(song.sections, linesPerSlide);
    const cues: SermonCue[] = secs.map((sec) => ({
      id: makeSafeId('cue'),
      kind: 'quote',
      title: `${song.title} · ${sec.label}`,
      body: sec.lines,
      subtitle: song.artist || 'Worship Lyric',
      obsScene: '',
      cameraId: '',
    }));
    onAddCuesBulk(cues);
    onShowToast(
      `Added all ${cues.length} slides of "${song.title}"${linesPerSlide > 0 ? ` (${linesPerSlide} lines/slide)` : ''} to Service Queue`,
    );
  };

  const exportSongTxt = (song: WorshipSong) => {
    const header = `${song.title}\n${song.artist}${song.key ? ` · Key: ${song.key}` : ''}\n\n`;
    const body = serializeSectionsToText(song.sections);
    const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${song.title.replace(/[^a-zA-Z0-9\s-]/g, '').trim().replace(/\s+/g, '_') || 'song'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startNewSong = () => {
    setEditId(null);
    setEditTitle('');
    setEditArtist('');
    setEditKey('');
    setEditLanguage('');
    setEditLyrics('');
    setEditSource('Typed / Pasted');
    setMode('edit');
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onShowToast('Clipboard is empty — copy song lyrics first, or press Ctrl+V.');
        return;
      }
      setEditLyrics((prev) => (prev.trim() ? `${prev.trim()}\n\n${text.trim()}` : text.trim()));
      if (!editTitle.trim()) {
        const firstLine = text
          .replace(/\r\n/g, '\n')
          .split('\n')
          .map((l) => l.trim())
          .find((l) => l && !/^\[[^\]]+\]$/.test(l));
        if (firstLine) {
          setEditTitle(firstLine.slice(0, 60));
        }
      }
      onShowToast('Pasted lyrics from clipboard');
    } catch {
      lyricsAreaRef.current?.focus();
      onShowToast('Click inside the lyrics box and press Ctrl+V (or Cmd+V) to paste.');
    }
  };

  const insertSectionTag = (tag: string) => {
    setEditLyrics((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n\n${tag}\n` : `${tag}\n`;
    });
    window.setTimeout(() => {
      const el = lyricsAreaRef.current;
      if (el) {
        el.focus();
        el.scrollTop = el.scrollHeight;
      }
    }, 0);
  };

  const startEditSong = (song: WorshipSong) => {
    setEditId(song.isBundled ? null : song.id);
    setEditTitle(song.isBundled ? `${song.title} (Custom)` : song.title);
    setEditArtist(song.artist);
    setEditKey(song.key || '');
    setEditLanguage(song.language || '');
    setEditLyrics(serializeSectionsToText(song.sections));
    setEditSource(song.isBundled ? 'Custom Copy' : song.source || 'Manual');
    setMode('edit');
  };

  const saveEditorSong = async (goLiveAfter = false) => {
    const inferredTitle =
      editTitle.trim() ||
      editLyrics
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l && !/^\[[^\]]+\]$/.test(l))
        ?.slice(0, 60) ||
      '';
    // Store natural stanzas (0) so user can switch 1/2/3/4/6/8 lines live at any time!
    const storedSections = parseLyricsToSections(editLyrics, 0);
    if (!inferredTitle || storedSections.length === 0) {
      onShowToast('Type or paste song lyrics (and a title) first.');
      return;
    }
    setEditSaving(true);
    try {
      const next: WorshipSong = {
        id: editId || makeSafeId('song'),
        title: inferredTitle,
        artist: editArtist.trim() || 'Worship Team',
        key: editKey.trim() || undefined,
        language: editLanguage.trim() || undefined,
        source: editSource,
        isBundled: false,
        sections: storedSections,
        savedAt: Date.now(),
      };
      await onSaveSong(next);
      setSelectedId(next.id);
      setMode('library');
      const liveChunks = splitSectionsByLineLimit(storedSections, linesPerSlide);
      if (goLiveAfter && liveChunks[0]) {
        pushSection(next, liveChunks[0], true);
        onShowToast(`Saved "${next.title}" offline & aired Slide 1`);
      } else {
        onShowToast(`Saved "${next.title}" offline (${liveChunks.length} slides)`);
      }
    } finally {
      setEditSaving(false);
    }
  };

  const commitSongEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEditorSong(false);
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let total = 0;
    let lastId = '';
    try {
      for (const file of Array.from(files)) {
        const parsedList = await parseSongFile(file);
        for (const s of parsedList) {
          await onSaveSong(s);
          total++;
          lastId = s.id;
        }
      }
      if (total > 0) {
        setSelectedId(lastId);
        setMode('library');
        onShowToast(`Imported ${total} song${total === 1 ? '' : 's'} into offline library`);
      }
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to import song file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runOnlineSearch = async (queryOverride?: string, e?: React.FormEvent) => {
    e?.preventDefault();
    const q = (queryOverride ?? onlineQuery).trim();
    if (q.length < 2) return;
    if (queryOverride !== undefined) setOnlineQuery(queryOverride);
    setOnlineBusy(true);
    setOnlineError('');
    setPreviewHit(null);
    try {
      const resp = await fetch(`/api/songs/search?q=${encodeURIComponent(q)}`);
      const data = await resp.json();
      if (!resp.ok) {
        setOnlineError(data.error || 'Could not search songs online.');
        setOnlineHits([]);
        return;
      }
      const list = Array.isArray(data.songs) ? (data.songs as OnlineSongHit[]) : [];
      setOnlineHits(list);
      if (list.length > 0) setPreviewHit(list[0]);
      else setOnlineError(`No online lyrics found for "${q}". Try adding artist name (e.g. "Artist - Song Title").`);
    } catch {
      setOnlineError('Online song search is unreachable right now. Check your connection or create/import a song offline.');
      setOnlineHits([]);
    } finally {
      setOnlineBusy(false);
    }
  };

  const saveOnlineHitOffline = async (hit: OnlineSongHit, projectFirst = false) => {
    const sections = parseLyricsToSections(hit.lyrics);
    if (sections.length === 0) {
      onShowToast('No readable lyric stanzas in this track.');
      return;
    }
    setSavingHitId(hit.id);
    try {
      const song: WorshipSong = {
        id: `song_dl_${hit.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
        title: hit.title,
        artist: hit.artist,
        source: `Offline · ${hit.source}`,
        isBundled: false,
        sections,
        savedAt: Date.now(),
      };
      await onSaveSong(song);
      setSelectedId(song.id);
      const liveChunks = splitSectionsByLineLimit(sections, linesPerSlide);
      if (projectFirst && liveChunks[0]) {
        pushSection(song, liveChunks[0], true);
        setMode('library');
        onShowToast(`Saved "${song.title}" offline & sent Slide 1 live`);
      } else {
        onShowToast(`Saved "${song.title}" offline (${liveChunks.length} slides)`);
      }
    } finally {
      setSavingHitId(null);
    }
  };

  const offlineSavedCount = songs.filter((s) => !s.isBundled).length;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top Songs Mode Bar + Persistent Lines-Per-Slide Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 border-b border-white/8 bg-[#101319]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('library')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'library'
                ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                : 'bg-[#181C24] border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            Offline Library ({songs.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (mode !== 'edit') startNewSong();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'edit'
                ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                : 'bg-[#181C24] border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Type / Paste Song
          </button>
          <button
            type="button"
            onClick={() => setMode('online')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'online'
                ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                : 'bg-[#181C24] border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Find Online
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Lines Per Slide Selector */}
          <div className="inline-flex items-center gap-1.5 bg-[#161A22] border border-white/10 rounded-md px-2 py-1">
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              Lines/slide:
            </span>
            <div className="inline-flex items-center gap-0.5">
              {LINES_PER_SLIDE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLinesPerSlide(opt.value)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer transition-colors ${
                    linesPerSlide === opt.value
                      ? 'bg-[#D99B26] text-[#0B0D11] font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-white/8'
                  }`}
                  title={
                    opt.value === 0
                      ? 'Keep original stanzas (splits very long stanzas into 4 lines)'
                      : `Display max ${opt.value} line${opt.value === 1 ? '' : 's'} per slide`
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.xml,.json,.cho,.pro,.usr"
            onChange={(e) => void handleImportFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap cursor-pointer"
            title="Import .txt, ChordPro, OpenLyrics .xml, or .json song files"
          >
            <FileUp className="w-3.5 h-3.5" />
            Import
          </button>
        </div>
      </div>

      {/* Main Split View */}
      {mode === 'online' ? (
        <div className="flex-1 min-h-0 flex flex-col bg-[#0B0D11]">
          {/* Online Search Bar */}
          <form
            onSubmit={(e) => void runOnlineSearch(undefined, e)}
            className="px-4 py-3 border-b border-white/8 bg-[#13161C] space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={onlineQuery}
                  onChange={(e) => setOnlineQuery(e.target.value)}
                  placeholder="Search worship songs, gospel tracks, or hymns (e.g. Way Maker Sinach, Goodness of God)..."
                  className="w-full bg-[#1A1E26] border border-white/12 rounded-md pl-8 pr-7 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
                {onlineQuery && (
                  <button
                    type="button"
                    onClick={() => setOnlineQuery('')}
                    aria-label="Clear song search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={onlineBusy || onlineQuery.trim().length < 2}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {onlineBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                {onlineBusy ? 'Searching...' : 'Search Online'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] text-slate-400">
              <span className="shrink-0 text-slate-500">Quick search:</span>
              {SUGGESTED_QUERIES.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => void runOnlineSearch(sq)}
                  className="px-2 py-1 rounded border border-white/10 bg-[#181C24] text-slate-300 hover:text-white hover:border-white/25 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {sq}
                </button>
              ))}
            </div>
          </form>

          {onlineError && (
            <div className="px-4 py-2 text-xs text-amber-300 bg-amber-950/30 border-b border-amber-500/20">
              {onlineError}
            </div>
          )}

          <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-white/8">
            {/* Online Search Results List */}
            <div className="col-span-5 flex flex-col min-h-0 bg-[#0E1116]">
              <div className="px-3.5 py-2 border-b border-white/8 text-[11px] text-slate-400 flex items-center justify-between">
                <span>Online Results</span>
                <span className="font-mono tabular-nums text-slate-500">{onlineHits.length} found</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {onlineBusy ? (
                  <div className="py-12 text-center text-xs text-slate-400 inline-flex items-center justify-center gap-2 w-full">
                    <Loader2 className="w-4 h-4 animate-spin text-[#D99B26]" />
                    Searching lyrics archive...
                  </div>
                ) : onlineHits.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2 text-xs text-slate-500">
                    <p>Search any worship song or hymn above to download lyrics for offline service projection.</p>
                    <p className="text-[11px]">Tip: For exact matches, type &ldquo;Artist - Song Title&rdquo;.</p>
                  </div>
                ) : (
                  onlineHits.map((hit) => {
                    const isSelected = previewHit?.id === hit.id;
                    const alreadySaved = savedSignatureSet.has(
                      `${hit.title.toLowerCase().trim()}__${hit.artist.toLowerCase().trim()}`,
                    );
                    const dur = formatDuration(hit.duration);
                    return (
                      <button
                        key={hit.id}
                        type="button"
                        onClick={() => setPreviewHit(hit)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D99B26]/14 border-[#D99B26]/55'
                            : 'bg-[#13161C] border-white/6 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-white line-clamp-1">
                            {hit.title}
                          </span>
                          {alreadySaved && (
                            <span className="text-[10px] font-medium text-emerald-400 shrink-0 whitespace-nowrap">
                              Saved
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {hit.artist}
                          {dur ? ` · ${dur}` : ''}
                          {hit.album ? ` · ${hit.album}` : ''}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Online Song Lyric Preview & Save Offline */}
            <div className="col-span-7 flex flex-col min-h-0 bg-[#0B0D11]">
              {previewHit ? (
                <>
                  <div className="px-4 py-3 border-b border-white/8 bg-[#101319] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white truncate">{previewHit.title}</h3>
                      <p className="text-xs text-slate-400 truncate">
                        {previewHit.artist} · <span className="tabular-nums">{previewHitSections.length} slides</span> · {previewHit.source}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={savingHitId === previewHit.id}
                        onClick={() => void saveOnlineHitOffline(previewHit, false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {savingHitId === previewHit.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        Save Offline
                      </button>
                      <button
                        type="button"
                        disabled={savingHitId === previewHit.id}
                        onClick={() => void saveOnlineHitOffline(previewHit, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Save &amp; Go Live
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {previewHitSections.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className="px-3.5 py-2.5 rounded-lg bg-[#13161C] border border-white/6"
                      >
                        <div className="text-[11px] font-mono text-[#E4B352] mb-1">
                          {String(idx + 1).padStart(2, '0')} · {sec.label}
                        </div>
                        <p className="text-[13.5px] text-slate-100 whitespace-pre-line leading-relaxed">
                          {sec.lines}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500 p-6 text-center">
                  Select a search result on the left to preview its auto-split projection slides and save it offline.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : mode === 'edit' ? (
        /* Type or Paste New Song — Split Editor + Live Slide Split Preview */
        <form
          onSubmit={(e) => void commitSongEditor(e)}
          className="flex-1 min-h-0 flex flex-col bg-[#0B0D11] overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-white/8 bg-[#13161C] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {editId ? 'Edit Offline Song' : 'Type or Paste a New Song'}
              </h3>
              <p className="text-[11px] text-slate-400">
                Paste from WhatsApp, Word, or web — blank lines start a new stanza, and{' '}
                <strong className="text-slate-200">
                  {linesPerSlide === 0 ? 'Auto' : `${linesPerSlide} line${linesPerSlide === 1 ? '' : 's'}/slide`}
                </strong>{' '}
                splits slides automatically.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D99B26]/50 bg-[#D99B26]/12 text-[#F5CB70] hover:bg-[#D99B26]/20 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste Lyrics
              </button>
              <button
                type="button"
                onClick={() => setMode('library')}
                className="px-2.5 py-1.5 rounded-md border border-white/12 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                {editSaving ? 'Saving...' : 'Save Offline'}
              </button>
              <button
                type="button"
                disabled={editSaving}
                onClick={() => void saveEditorSong(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Save &amp; Go Live
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/8 overflow-hidden">
            {/* Left 7 cols: Metadata + Typing / Pasting Textarea */}
            <div className="lg:col-span-7 flex flex-col min-h-0 p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Song Title</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="e.g. Tukuhimbise Mukama / Way Maker"
                    className="w-full bg-[#161A22] border border-white/12 rounded-md px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Artist / Choir</label>
                  <input
                    type="text"
                    value={editArtist}
                    onChange={(e) => setEditArtist(e.target.value)}
                    placeholder="e.g. Nyakisi RGC Choir"
                    className="w-full bg-[#161A22] border border-white/12 rounded-md px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Key</label>
                    <input
                      type="text"
                      value={editKey}
                      onChange={(e) => setEditKey(e.target.value.slice(0, 12))}
                      placeholder="G"
                      className="w-full bg-[#161A22] border border-white/12 rounded-md px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Language</label>
                    <input
                      type="text"
                      value={editLanguage}
                      onChange={(e) => setEditLanguage(e.target.value.slice(0, 24))}
                      placeholder="Rutooro"
                      className="w-full bg-[#161A22] border border-white/12 rounded-md px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-slate-500 mr-1">Insert tag:</span>
                  {QUICK_SECTION_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => insertSectionTag(tag)}
                      className="px-2 py-0.5 rounded border border-white/10 bg-[#161A22] text-slate-300 hover:text-white hover:border-[#D99B26]/50 font-mono text-[10px] cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                {editLyrics.trim() && (
                  <button
                    type="button"
                    onClick={() => setEditLyrics('')}
                    className="text-slate-500 hover:text-red-300 text-[11px] cursor-pointer"
                  >
                    Clear text
                  </button>
                )}
              </div>

              <textarea
                ref={lyricsAreaRef}
                value={editLyrics}
                onChange={(e) => setEditLyrics(e.target.value)}
                onPaste={(e) => {
                  if (!editTitle.trim()) {
                    const pasted = e.clipboardData?.getData('text') || '';
                    const firstLine = pasted
                      .replace(/\r\n/g, '\n')
                      .split('\n')
                      .map((l) => l.trim())
                      .find((l) => l && !/^\[[^\]]+\]$/.test(l));
                    if (firstLine) setEditTitle(firstLine.slice(0, 60));
                  }
                }}
                required
                placeholder={
                  'Type or paste your song lyrics here (Ctrl+V)...\n\n[Verse 1]\nLine one of the verse\nLine two of the verse\nLine three of the verse\nLine four of the verse\n\n[Chorus]\nLine one of the chorus\nLine two of the chorus'
                }
                className="flex-1 min-h-[220px] w-full bg-[#13161C] border border-white/12 rounded-lg p-3.5 text-[13px] font-sans text-slate-100 leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26] resize-none"
              />
            </div>

            {/* Right 5 cols: Real-Time Slide Split Preview */}
            <div className="lg:col-span-5 flex flex-col min-h-0 bg-[#0E1116]">
              <div className="px-3.5 py-2 border-b border-white/8 flex items-center justify-between text-[11px] text-slate-400">
                <span>Live Slide Preview</span>
                <span className="font-mono tabular-nums text-[#E4B352]">
                  {editPreviewSections.length} slide{editPreviewSections.length === 1 ? '' : 's'}
                  {linesPerSlide > 0 ? ` · max ${linesPerSlide}L` : ' · Auto'}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {editPreviewSections.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500 space-y-1.5">
                    <p>Start typing or click <strong className="text-slate-300">Paste Lyrics</strong> above.</p>
                    <p className="text-[11px]">
                      Each projection slide appears here in real time. Change <strong className="text-slate-300">Lines/slide</strong> at the top to test 1, 2, 3, 4, 6, or 8 lines per screen.
                    </p>
                  </div>
                ) : (
                  editPreviewSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="px-3 py-2.5 rounded-lg bg-[#13161C] border border-white/8"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#E4B352] mb-1">
                        <span>
                          {String(idx + 1).padStart(2, '0')} · {sec.label}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {sec.lines.split('\n').length}L
                        </span>
                      </div>
                      <p className="text-xs text-slate-100 whitespace-pre-line leading-relaxed">
                        {sec.lines}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* Offline Song Library 2-Column Browser */
        <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-white/8">
          {/* Left: Offline Song List */}
          <div className="col-span-4 flex flex-col min-h-0 bg-[#0E1116]">
            <div className="p-2.5 border-b border-white/8 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={libraryFilter}
                  onChange={(e) => setLibraryFilter(e.target.value)}
                  placeholder="Filter offline songs or lyric line..."
                  className="w-full bg-[#161A22] border border-white/10 rounded-md pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
                {libraryFilter && (
                  <button
                    type="button"
                    onClick={() => setLibraryFilter('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
                <span className="tabular-nums">
                  {filteredSongs.length} song{filteredSongs.length === 1 ? '' : 's'}
                  {offlineSavedCount > 0 ? ` · ${offlineSavedCount} saved` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (libraryFilter.trim().length >= 2) {
                      setOnlineQuery(libraryFilter.trim());
                      setMode('online');
                      void runOnlineSearch(libraryFilter.trim());
                    } else {
                      setMode('online');
                    }
                  }}
                  className="text-[#E4B352] hover:underline cursor-pointer"
                >
                  Search online
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {filteredSongs.length === 0 ? (
                <div className="py-10 px-3 text-center space-y-2.5 text-xs text-slate-400">
                  <p>No offline song matches &ldquo;{libraryFilter}&rdquo;.</p>
                  <button
                    type="button"
                    onClick={() => {
                      const q = libraryFilter.trim();
                      setMode('online');
                      if (q.length >= 2) void runOnlineSearch(q);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Find &ldquo;{libraryFilter}&rdquo; Online
                  </button>
                </div>
              ) : (
                filteredSongs.map((s) => {
                  const isActive = activeSong?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#D99B26]/18 text-[#F5CB70]'
                          : 'text-slate-200 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-medium">
                        <span className="truncate">{s.title}</span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-500 shrink-0">
                          {s.sections.length}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {s.artist}
                        {s.key ? ` · ${s.key}` : ''}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Active Song Stanza Slides */}
          <div className="col-span-8 flex flex-col min-h-0 bg-[#0B0D11]">
            {activeSong ? (
              <>
                <div className="px-4 py-2.5 border-b border-white/8 bg-[#101319] flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <Music className="w-3.5 h-3.5 text-[#D99B26] shrink-0" />
                      <span className="font-semibold text-white truncate">{activeSong.title}</span>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="text-slate-300 truncate">{activeSong.artist}</span>
                      {activeSong.key && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="font-mono text-[#E4B352]">Key {activeSong.key}</span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {displaySections.length} projection slides
                      {linesPerSlide > 0 ? ` · max ${linesPerSlide} line${linesPerSlide === 1 ? '' : 's'}/slide` : ''}
                      {' · '}
                      {activeSong.source || 'Offline Ready'} · {autoLive ? 'Click goes live' : 'Click previews · Double-click live'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex items-center rounded-md border border-white/10 overflow-hidden mr-1">
                      <button
                        type="button"
                        onClick={() => setReadingFont('sans')}
                        className={`px-2 py-1 text-[10px] font-medium cursor-pointer ${
                          readingFont === 'sans' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Sans
                      </button>
                      <button
                        type="button"
                        onClick={() => setReadingFont('serif')}
                        className={`px-2 py-1 text-[10px] font-serif border-l border-white/10 cursor-pointer ${
                          readingFont === 'serif' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Serif
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => queueAllSections(activeSong)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-[11px] font-medium text-white whitespace-nowrap cursor-pointer"
                      title="Add all slides to Service Queue"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      Queue All
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditSong(activeSong)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/6 cursor-pointer"
                      title={activeSong.isBundled ? 'Duplicate & Edit' : 'Edit Song'}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => exportSongTxt(activeSong)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/6 cursor-pointer"
                      title="Export .txt backup"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {!activeSong.isBundled && (
                      <button
                        type="button"
                        onClick={() => void onDeleteSong(activeSong.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-white/6 cursor-pointer"
                        title="Remove from offline library"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 xl:grid-cols-2 gap-2 content-start">
                  {displaySections.map((sec, idx) => {
                    const sid = `song_${activeSong.id}_${sec.id}`;
                    const isLive = activeSlideId === sid;
                    const isPreview = previewSlideId === sid && !isLive;
                    return (
                      <div
                        key={sec.id}
                        onClick={() => pushSection(activeSong, sec)}
                        onDoubleClick={() => pushSection(activeSong, sec, true)}
                        className={`group flex flex-col justify-between gap-2 px-3.5 py-3 rounded-lg border cursor-pointer transition-colors ${
                          isLive
                            ? 'bg-[#DC2626]/12 border-[#DC2626]/60'
                            : isPreview
                              ? 'bg-[#16A34A]/10 border-[#16A34A]/50'
                              : 'bg-[#13161C] border-white/8 hover:border-white/22'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[#E4B352] tabular-nums">
                              {String(idx + 1).padStart(2, '0')} · {sec.label}
                            </span>
                            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushSection(activeSong, sec, true);
                                }}
                                className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#DC2626]/20 text-red-300 hover:bg-[#DC2626] hover:text-white transition-colors cursor-pointer"
                                title="Send stanza to Live Program"
                              >
                                Live
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  queueSingleSection(activeSong, sec);
                                }}
                                className="p-1 rounded bg-white/6 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                                title="Add stanza to Service Queue"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p
                            className={`text-slate-100 whitespace-pre-line leading-relaxed ${
                              readingFont === 'serif' ? 'font-serif text-[16px]' : 'text-[13.5px]'
                            }`}
                          >
                            {sec.lines}
                          </p>
                        </div>

                        {(isLive || isPreview) && (
                          <p className={`text-[11px] font-medium ${isLive ? 'text-red-400' : 'text-emerald-400'}`}>
                            {isLive ? 'On Air · Live Program' : 'Staged in Preview'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 text-xs text-slate-400">
                <p>No songs selected. Choose a hymn on the left or find songs online to store offline.</p>
                <button
                  type="button"
                  onClick={() => setMode('online')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] font-semibold cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Find Songs Online
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
