import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Download,
  FileText,
  ListPlus,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LIMITS,
  makeSafeId,
  type BibleTranslation,
  type CueKind,
  type Sermon,
  type SermonCue,
  type SermonStatus,
} from '../types';
import { extractScriptureReferences } from '../lib/bibleParser';

interface SermonDatabaseProps {
  sermons: Sermon[];
  activeTrans: BibleTranslation;
  obsScenes: string[];
  isCloudSignedIn: boolean;
  onSaveSermon: (sermon: Sermon, isNew: boolean) => Promise<void>;
  onRestoreSermon: (sermonId: string) => Promise<void>;
  onDeleteSermon: (sermonId: string) => Promise<void>;
  onLoadToQueue: (sermon: Sermon) => void;
  onTriggerCue: (cue: SermonCue, forceLive: boolean) => void;
  onShowToast: (msg: string) => void;
}

const CUE_KIND_LABELS: Record<CueKind, string> = {
  verse: 'Scripture',
  point: 'Main Point',
  quote: 'Quote',
  'lower-third': 'Lower Third',
  camera: 'Camera Cue',
  announcement: 'Announcement',
  note: 'Operator Note',
};

export function SermonDatabase({
  sermons,
  activeTrans,
  obsScenes,
  isCloudSignedIn,
  onSaveSermon,
  onRestoreSermon,
  onDeleteSermon,
  onLoadToQueue,
  onTriggerCue,
  onShowToast,
}: SermonDatabaseProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | SermonStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(sermons[0]?.id || '');
  const [draft, setDraft] = useState<Sermon | null>(sermons[0] ? { ...sermons[0] } : null);
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sermons.filter((s) => {
      if (filterStatus !== 'all' && s.status !== filterStatus) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.speaker.toLowerCase().includes(q) ||
        s.series.toLowerCase().includes(q) ||
        s.keyPassage.toLowerCase().includes(q)
      );
    });
  }, [sermons, filterStatus, search]);

  const selectSermon = (s: Sermon) => {
    setSelectedId(s.id);
    setDraft({ ...s, cues: s.cues.map((c) => ({ ...c })) });
    setIsNewDraft(false);
  };

  const createNewSermon = () => {
    const fresh: Sermon = {
      id: makeSafeId('sermon'),
      title: 'New Sunday Message',
      speaker: '',
      series: '',
      serviceDate: new Date().toISOString().slice(0, 10),
      keyPassage: '',
      status: 'draft',
      obsScene: obsScenes[0] || 'CAM 1 - Pulpit Wide',
      notes: '',
      cues: [],
    };
    setSelectedId(fresh.id);
    setDraft(fresh);
    setIsNewDraft(true);
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await onSaveSermon(draft, isNewDraft);
      setIsNewDraft(false);
      onShowToast(isCloudSignedIn ? 'Sermon synced to cloud database' : 'Sermon saved locally');
    } finally {
      setSaving(false);
    }
  };

  const handleExtractScriptures = async () => {
    if (!draft) return;
    const refs = extractScriptureReferences(`${draft.keyPassage}\n${draft.notes}`);
    if (refs.length === 0) {
      onShowToast('No inline references detected (try format like "John 3:16" or "Psalm 23:1-4").');
      return;
    }
    setExtracting(true);
    const newCues: SermonCue[] = [];
    for (const r of refs) {
      const localParts: string[] = [];
      for (let v = r.startVerse; v <= r.endVerse; v++) {
        const txt = activeTrans.books?.[r.book]?.[r.chapter]?.[v];
        if (txt) localParts.push(r.endVerse > r.startVerse ? `${v} ${txt}` : txt);
      }
      let body = localParts.join(' ');
      let transLabel = `${activeTrans.code} · ${activeTrans.name.split('(')[0].trim()}`;

      if (!body) {
        try {
          const resp = await fetch(
            `/api/bible/lookup?ref=${encodeURIComponent(r.raw)}&translation=${encodeURIComponent(activeTrans.code.toLowerCase())}`,
          );
          if (resp.ok) {
            const data = await resp.json();
            if (typeof data.text === 'string' && data.text.trim()) {
              body = data.text.replace(/\s+/g, ' ').trim();
              transLabel = `${activeTrans.code} · Online Lookup`;
            }
          }
        } catch {
          // Leave editable placeholder if offline
        }
      }

      newCues.push({
        id: makeSafeId('cue'),
        kind: 'verse',
        title: r.raw,
        body: body || `Open ${r.raw} from Scripture Deck or paste verse text here.`,
        subtitle: transLabel,
        obsScene: draft.obsScene || '',
        cameraId: '',
      });
    }

    setDraft((prev) =>
      prev
        ? {
            ...prev,
            cues: [...prev.cues, ...newCues].slice(0, LIMITS.CUES_MAX),
          }
        : prev,
    );
    setExtracting(false);
    onShowToast(`Extracted ${newCues.length} scripture cue${newCues.length === 1 ? '' : 's'} from notes`);
  };

  const addBlankCue = (kind: CueKind) => {
    if (!draft) return;
    const cue: SermonCue = {
      id: makeSafeId('cue'),
      kind,
      title:
        kind === 'lower-third'
          ? draft.speaker || 'Speaker Name'
          : kind === 'camera'
            ? 'Camera Switch'
            : kind === 'note'
              ? 'Operator Cue Note'
              : 'New Slide Title',
      body: '',
      subtitle: draft.series || '',
      obsScene: obsScenes[0] || '',
      cameraId: kind === 'camera' ? 'cam-1' : '',
    };
    setDraft({ ...draft, cues: [...draft.cues, cue].slice(0, LIMITS.CUES_MAX) });
  };

  const updateCue = (idx: number, patch: Partial<SermonCue>) => {
    if (!draft) return;
    const next = draft.cues.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    setDraft({ ...draft, cues: next });
  };

  const moveCue = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = idx + dir;
    if (target < 0 || target >= draft.cues.length) return;
    const next = [...draft.cues];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, cues: next });
  };

  const removeCue = (idx: number) => {
    if (!draft) return;
    setDraft({ ...draft, cues: draft.cues.filter((_, i) => i !== idx) });
  };

  const exportSermonJson = () => {
    if (!draft) return;
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'sermon'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importSermonNotes = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    if (file.name.endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        const imported: Sermon = {
          id: makeSafeId('sermon'),
          title: String(parsed.title || file.name.replace(/\.json$/i, '')),
          speaker: String(parsed.speaker || ''),
          series: String(parsed.series || ''),
          serviceDate: String(parsed.serviceDate || new Date().toISOString().slice(0, 10)),
          keyPassage: String(parsed.keyPassage || ''),
          status: 'draft',
          obsScene: String(parsed.obsScene || ''),
          notes: String(parsed.notes || ''),
          cues: Array.isArray(parsed.cues) ? parsed.cues : [],
        };
        setDraft(imported);
        setSelectedId(imported.id);
        setIsNewDraft(true);
        onShowToast('Imported sermon script JSON — click Save to persist');
        return;
      } catch {
        // Fall through to plain text import
      }
    }
    const fresh: Sermon = {
      id: makeSafeId('sermon'),
      title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      speaker: '',
      series: '',
      serviceDate: new Date().toISOString().slice(0, 10),
      keyPassage: '',
      status: 'draft',
      obsScene: obsScenes[0] || '',
      notes: text.slice(0, LIMITS.NOTES_MAX),
      cues: [],
    };
    setDraft(fresh);
    setSelectedId(fresh.id);
    setIsNewDraft(true);
    onShowToast('Imported notes file — use Extract Bible Cues to parse verses');
  };

  const isLockedArchived = draft?.status === 'archived' && !isNewDraft;

  return (
    <div className="flex h-full min-h-0 divide-x divide-white/8">
      {/* Left List Sidebar */}
      <div className="w-[300px] shrink-0 flex flex-col min-h-0 bg-[#0E1116]">
        <div className="p-3 border-b border-white/8 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-white">Sermon Library</h2>
            <div className="flex items-center gap-1">
              <input
                ref={importRef}
                type="file"
                accept=".txt,.md,.json"
                onChange={(e) => {
                  void importSermonNotes(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="p-1.5 rounded-md border border-white/10 text-slate-300 hover:text-white hover:bg-white/6 cursor-pointer"
                title="Import .txt, .md, or .json script"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={createNewSermon}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter sermons or speakers..."
              className="w-full bg-[#161A22] border border-white/10 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#161A22] p-0.5 rounded-md">
            {(['all', 'ready', 'draft', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`flex-1 py-1 text-[11px] font-medium rounded capitalize transition-colors cursor-pointer ${
                  filterStatus === st ? 'bg-[#262C38] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 space-y-2">
              <FileText className="w-5 h-5 mx-auto opacity-40" />
              <p>No sermons match this filter.</p>
            </div>
          ) : (
            filtered.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => selectSermon(s)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  selectedId === s.id
                    ? 'bg-[#1A1E26] border-[#D99B26]/50'
                    : 'bg-transparent border-transparent hover:bg-white/4'
                }`}
              >
                <div className="text-xs font-semibold text-white truncate">{s.title}</div>
                <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                  <span>{s.speaker || 'Unassigned'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{s.serviceDate || 'TBD'}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                  <span className="capitalize">{s.status}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{s.cues.length} cues</span>
                  {s.keyPassage && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate text-[#E4B352]/80">{s.keyPassage}</span>
                    </>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Editor Workspace */}
      {!draft ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
          <BookMarked className="w-8 h-8 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">Select or create a sermon script</p>
          <button
            type="button"
            onClick={createNewSermon}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D99B26] text-[#0B0D11] cursor-pointer"
          >
            Create First Sermon
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 bg-[#0B0D11]">
          {/* Editor Action Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-white/8 bg-[#13161C]">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span className="text-white font-semibold truncate max-w-[260px]">{draft.title || 'Untitled'}</span>
              <span aria-hidden="true">·</span>
              <span>{isCloudSignedIn ? 'Cloud Database' : 'Local Draft'}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onLoadToQueue(draft)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-200 hover:bg-white/6 cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5 text-[#D99B26]" />
                Send Cues to Queue
              </button>
              <button
                type="button"
                onClick={exportSermonJson}
                className="p-1.5 rounded-md border border-white/12 text-slate-300 hover:text-white hover:bg-white/6 cursor-pointer"
                title="Export Sermon JSON"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              {!isNewDraft && (
                <button
                  type="button"
                  onClick={() => {
                    void onDeleteSermon(draft.id);
                    const rest = sermons.filter((x) => x.id !== draft.id);
                    if (rest[0]) selectSermon(rest[0]);
                    else setDraft(null);
                  }}
                  className="p-1.5 rounded-md border border-white/12 text-slate-400 hover:text-red-400 hover:border-red-500/30 cursor-pointer"
                  title="Delete Sermon"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              {isLockedArchived ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onRestoreSermon(draft.id);
                    setDraft({ ...draft, status: 'draft' });
                    onShowToast('Sermon restored to draft');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 text-xs font-semibold text-white hover:bg-white/18 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore to Draft
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Script'}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {isLockedArchived && (
              <div className="text-xs text-slate-300 bg-[#13161C] border border-white/12 rounded-lg px-4 py-2.5">
                This sermon is archived and read-only. Click <strong>Restore to Draft</strong> above to edit notes or cues.
              </div>
            )}

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Sermon Title</label>
                <input
                  type="text"
                  disabled={isLockedArchived}
                  maxLength={LIMITS.SERMON_TITLE_MAX}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-2 text-sm font-medium text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                <select
                  disabled={isLockedArchived}
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as SermonStatus })}
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                >
                  <option value="draft">Draft</option>
                  <option value="ready">Ready for Service</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Speaker</label>
                <input
                  type="text"
                  disabled={isLockedArchived}
                  maxLength={LIMITS.SPEAKER_MAX}
                  value={draft.speaker}
                  onChange={(e) => setDraft({ ...draft, speaker: e.target.value })}
                  placeholder="Pastor / Preacher"
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Series</label>
                <input
                  type="text"
                  disabled={isLockedArchived}
                  maxLength={LIMITS.SERIES_MAX}
                  value={draft.series}
                  onChange={(e) => setDraft({ ...draft, series: e.target.value })}
                  placeholder="Teaching series"
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Service Date</label>
                <input
                  type="date"
                  disabled={isLockedArchived}
                  value={draft.serviceDate}
                  onChange={(e) => setDraft({ ...draft, serviceDate: e.target.value })}
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Key Passage</label>
                <input
                  type="text"
                  disabled={isLockedArchived}
                  maxLength={LIMITS.KEY_PASSAGE_MAX}
                  value={draft.keyPassage}
                  onChange={(e) => setDraft({ ...draft, keyPassage: e.target.value })}
                  placeholder="e.g. Psalm 23:1-6"
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Default OBS Scene</label>
                <input
                  type="text"
                  list="obs-scene-suggestions"
                  disabled={isLockedArchived}
                  maxLength={LIMITS.SCENE_MAX}
                  value={draft.obsScene}
                  onChange={(e) => setDraft({ ...draft, obsScene: e.target.value })}
                  placeholder="Exact OBS scene name (e.g. CAM 2 - Pastor Close)"
                  className="w-full bg-[#13161C] border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
                />
                <datalist id="obs-scene-suggestions">
                  {obsScenes.map((sc) => (
                    <option key={sc} value={sc} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Manuscript / Sermon Notes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-semibold text-white">Sermon Notes &amp; Manuscript</label>
                {!isLockedArchived && (
                  <button
                    type="button"
                    onClick={() => void handleExtractScriptures()}
                    disabled={extracting}
                    className="px-3 py-1 rounded-md border border-[#D99B26]/40 text-[11px] font-medium text-[#E4B352] hover:bg-[#D99B26]/12 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {extracting ? 'Extracting verses...' : 'Extract Bible Cues from Notes'}
                  </button>
                )}
              </div>
              <textarea
                rows={5}
                disabled={isLockedArchived}
                maxLength={LIMITS.NOTES_MAX}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Paste sermon notes containing references like John 3:16, Psalm 23:1-4, Romans 8:28 — then click Extract Bible Cues to build instant OBS slides."
                className="w-full bg-[#13161C] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
              />
            </div>

            {/* Ordered Broadcast Cues */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  Ordered Broadcast Cues{' '}
                  <span className="text-slate-400 font-normal tabular-nums">· {draft.cues.length} / {LIMITS.CUES_MAX}</span>
                </div>
                {!isLockedArchived && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['verse', 'point', 'quote', 'lower-third', 'camera', 'announcement', 'note'] as CueKind[]).map(
                      (k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => addBlankCue(k)}
                          className="px-2 py-1 rounded text-[11px] font-medium bg-[#1A1E26] text-slate-300 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                        >
                          + {CUE_KIND_LABELS[k]}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>

              {draft.cues.length === 0 ? (
                <div className="border border-dashed border-white/12 rounded-lg p-6 text-center text-xs text-slate-500">
                  No cues added yet. Add a cue button above or extract verses directly from your notes.
                </div>
              ) : (
                <div className="space-y-2">
                  {draft.cues.map((cue, idx) => (
                    <div
                      key={cue.id}
                      className="bg-[#13161C] border border-white/8 rounded-lg p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono tabular-nums text-slate-500 w-5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <select
                            disabled={isLockedArchived}
                            value={cue.kind}
                            onChange={(e) => updateCue(idx, { kind: e.target.value as CueKind })}
                            className="bg-[#1A1E26] border border-white/10 rounded px-2 py-1 text-[11px] font-medium text-[#E4B352] focus:outline-none"
                          >
                            {Object.entries(CUE_KIND_LABELS).map(([val, lbl]) => (
                              <option key={val} value={val}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            disabled={isLockedArchived}
                            value={cue.obsScene}
                            onChange={(e) => updateCue(idx, { obsScene: e.target.value })}
                            placeholder="Optional OBS Scene"
                            className="bg-[#1A1E26] border border-white/8 rounded px-2 py-1 text-[11px] text-slate-300 w-40 focus:outline-none focus:border-[#D99B26]"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          {cue.kind !== 'note' && (
                            <button
                              type="button"
                              onClick={() => onTriggerCue(cue, true)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-[#DC2626]/20 text-red-300 hover:bg-[#DC2626] hover:text-white cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              Live
                            </button>
                          )}
                          {!isLockedArchived && (
                            <>
                              <button
                                type="button"
                                onClick={() => moveCue(idx, -1)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                aria-label="Move cue up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCue(idx, 1)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                aria-label="Move cue down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeCue(idx)}
                                className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                                aria-label="Remove cue"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          type="text"
                          disabled={isLockedArchived}
                          value={cue.title}
                          onChange={(e) => updateCue(idx, { title: e.target.value })}
                          placeholder="Title / Verse reference / Speaker"
                          className="bg-[#0E1116] border border-white/8 rounded px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#D99B26]"
                        />
                        <input
                          type="text"
                          disabled={isLockedArchived}
                          value={cue.subtitle}
                          onChange={(e) => updateCue(idx, { subtitle: e.target.value })}
                          placeholder="Subtitle / Translation / Attribution"
                          className="bg-[#0E1116] border border-white/8 rounded px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-[#D99B26]"
                        />
                      </div>
                      <textarea
                        rows={2}
                        disabled={isLockedArchived}
                        value={cue.body}
                        onChange={(e) => updateCue(idx, { body: e.target.value })}
                        placeholder={
                          cue.kind === 'note'
                            ? 'Private media operator / worship leader note (never displayed on stream)...'
                            : 'Text displayed on the live OBS overlay...'
                        }
                        className="w-full bg-[#0E1116] border border-white/8 rounded px-2.5 py-1.5 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-[#D99B26]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
