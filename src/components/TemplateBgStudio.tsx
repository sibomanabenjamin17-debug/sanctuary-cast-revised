import { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  Check,
  Copy,
  ImagePlus,
  Layers,
  Music,
  Paintbrush,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  UserSquare2,
} from 'lucide-react';
import {
  makeSafeId,
  type BackgroundTemplate,
  type CustomBackground,
  type CustomBgPattern,
  type FontFamilyChoice,
  type LiveLayersMap,
  type LowerThirdStyle,
  type OverlayLayout,
  type OverlayTheme,
  type OverlayTransition,
  type SectionTemplate,
  type SectionThemeMap,
  type SectionThemeTarget,
  type SlidePayload,
} from '../types';
import { PRESET_THEMES } from '../lib/templates';
import {
  WORSHIP_PALETTE_PRESETS,
  buildCustomBackgroundCss,
  buildPatternCss,
  getAllBackgroundTemplates,
  toBackgroundTemplate,
} from '../lib/customStudioStore';
import { isSafeImageUrl, processBackgroundImage } from '../lib/imageUtils';
import { LayeredOverlayStage } from './LayeredOverlayStage';

interface TemplateBgStudioProps {
  activeTheme: OverlayTheme;
  churchName: string;
  customBackgrounds: CustomBackground[];
  sectionTemplates: SectionTemplate[];
  sectionThemes: SectionThemeMap;
  onSaveCustomBackground: (bg: CustomBackground) => void;
  onDeleteCustomBackground: (id: string) => void;
  onSaveSectionTemplate: (tpl: SectionTemplate) => void;
  onDeleteSectionTemplate: (id: string) => void;
  onApplySectionTheme: (target: SectionThemeTarget, theme: OverlayTheme, label?: string) => void;
  onApplySectionBackground: (target: SectionThemeTarget, bgId: string, bgName?: string) => void;
  onClearSectionTheme: (target: 'scripture' | 'songs' | 'preacher') => void;
  onShowToast: (msg: string) => void;
}

const SAMPLE_SCRIPTURE: SlidePayload = {
  id: 'sample_scripture',
  kind: 'verse',
  title: 'Psalms 23:1-2',
  body: 'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures.',
  subtitle: 'KJV · King James Version',
  verseNumber: 1,
  translationCode: 'KJV',
  secondaryBody: 'The LORD is my shepherd: I shall lack nothing. He makes me lie down in green pastures.',
  secondaryLabel: 'WEB · World English Bible',
};

const SAMPLE_SONG: SlidePayload = {
  id: 'song_sample_1',
  kind: 'quote',
  title: 'Amazing Grace',
  body: 'Amazing grace, how sweet the sound\nThat saved a wretch like me',
  subtitle: 'Verse 1 · Traditional Hymn',
};

const SAMPLE_PREACHER: SlidePayload = {
  id: 'preacher_sample_1',
  kind: 'lower-third',
  title: 'Ps. Daniel Okafor',
  body: 'Senior Pastor',
  sermonHeading: 'Walking Beside Still Waters',
  subtitle: 'Psalms 23',
  preacherStyle: 'broadcast-plate',
  preacherAlign: 'left',
  showChurchTag: true,
};

const LAYOUT_OPTIONS: Array<{ id: OverlayLayout; label: string }> = [
  { id: 'fullscreen', label: 'Full Screen' },
  { id: 'lower-third', label: 'Lower Third' },
  { id: 'upper-ribbon', label: 'Upper Ribbon' },
  { id: 'side-card', label: 'Side Pillar' },
  { id: 'dual-split', label: 'Dual Split' },
];

const L3_STYLES: Array<{ id: LowerThirdStyle; label: string }> = [
  { id: 'broadcast-bar', label: 'Broadcast Bar' },
  { id: 'cinema-scrim', label: 'Cinema Scrim' },
  { id: 'floating-glass', label: 'Floating Glass' },
  { id: 'minimal-subtitle', label: 'Minimal Sub' },
];

const TRANSITIONS: Array<{ id: OverlayTransition; label: string }> = [
  { id: 'crossfade', label: 'Fade' },
  { id: 'rise', label: 'Rise' },
  { id: 'blur', label: 'Blur' },
  { id: 'slide', label: 'Slide' },
  { id: 'scale', label: 'Scale' },
  { id: 'word-reveal', label: 'Words' },
  { id: 'cut', label: 'Cut' },
];

const PATTERNS: Array<{ id: CustomBgPattern; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'rays', label: 'Light Rays' },
  { id: 'bokeh', label: 'Warm Bokeh' },
  { id: 'arch', label: 'Sanctuary Arch' },
  { id: 'grid', label: 'Subtle Grid' },
  { id: 'bars', label: 'Broadcast Bars' },
];

const SOLID_SWATCHES = [
  '#07090d',
  '#0e1422',
  '#191124',
  '#231217',
  '#0b1d17',
  '#1d160e',
  '#1b1f27',
  '#0f172a',
];

function createBlankBackground(): CustomBackground {
  return {
    id: makeSafeId('cbg'),
    name: 'Sanctuary Velvet Glow',
    mode: 'gradient',
    gradientType: 'linear',
    angle: 155,
    colorA: '#231a0e',
    colorB: '#0c1018',
    colorC: '#06070b',
    useThirdColor: true,
    pattern: 'rays',
    patternOpacity: 0.22,
    vignette: 0.45,
    animated: true,
    imageUrl: '',
    imageBlur: 0,
    imageBrightness: 0.85,
    createdAt: Date.now(),
  };
}

export function TemplateBgStudio({
  activeTheme,
  churchName,
  customBackgrounds,
  sectionTemplates,
  sectionThemes,
  onSaveCustomBackground,
  onDeleteCustomBackground,
  onSaveSectionTemplate,
  onDeleteSectionTemplate,
  onApplySectionTheme,
  onApplySectionBackground,
  onClearSectionTheme,
  onShowToast,
}: TemplateBgStudioProps) {
  const [subView, setSubView] = useState<'templates' | 'backgrounds'>('templates');

  // --- Template Designer State ---
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('Sunday Sanctuary Look');
  const [tplTarget, setTplTarget] = useState<SectionThemeTarget>('all');
  const [draftTheme, setDraftTheme] = useState<OverlayTheme>(() => ({
    ...activeTheme,
    id: makeSafeId('tpl'),
    isPreset: false,
  }));
  const [previewSample, setPreviewSample] = useState<'scripture' | 'songs' | 'preacher' | 'all'>('scripture');
  const [tplFilter, setTplFilter] = useState<'all' | 'scripture' | 'songs' | 'preacher'>('all');
  const [bgPickerFilter, setBgPickerFilter] = useState<'all' | 'custom' | 'motion' | 'photo' | 'key'>('all');

  // --- Background Creator State ---
  const [editingBgId, setEditingBgId] = useState<string | null>(null);
  const [bgDraft, setBgDraft] = useState<CustomBackground>(() => createBlankBackground());
  const [bgPreviewText, setBgPreviewText] = useState<'none' | 'scripture' | 'songs' | 'preacher'>('scripture');
  const [uploadingImg, setUploadingImg] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const customBgTemplates = useMemo(
    () => customBackgrounds.map(toBackgroundTemplate),
    [customBackgrounds],
  );
  const allBackgrounds = useMemo(
    () => getAllBackgroundTemplates(customBgTemplates),
    [customBgTemplates],
  );
  const filteredPickerBgs = useMemo(() => {
    if (bgPickerFilter === 'all') return allBackgrounds;
    return allBackgrounds.filter((b) => b.category === bgPickerFilter);
  }, [allBackgrounds, bgPickerFilter]);

  const filteredTemplates = useMemo(() => {
    if (tplFilter === 'all') return sectionTemplates;
    return sectionTemplates.filter((t) => t.target === tplFilter || t.target === 'all');
  }, [sectionTemplates, tplFilter]);

  const patchDraft = (partial: Partial<OverlayTheme>) => {
    setDraftTheme((prev) => ({ ...prev, ...partial }));
  };

  const handleSaveTemplate = (asCopy = false) => {
    const cleanName = tplName.trim() || 'Custom Section Template';
    const existing = editingTplId
      ? sectionTemplates.find((t) => t.id === editingTplId)
      : null;
    const id = !asCopy && existing && !existing.isStarter ? existing.id : makeSafeId('stpl');
    const saved: SectionTemplate = {
      id,
      name: asCopy ? `${cleanName} Copy` : cleanName,
      target: tplTarget,
      isStarter: false,
      createdAt: Date.now(),
      theme: {
        ...draftTheme,
        id,
        name: asCopy ? `${cleanName} Copy` : cleanName,
        isPreset: false,
      },
    };
    onSaveSectionTemplate(saved);
    setEditingTplId(saved.id);
    if (asCopy) setTplName(saved.name);
    onShowToast(`Saved template "${saved.name}"`);
  };

  const handleLoadTemplate = (tpl: SectionTemplate) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplTarget(tpl.target);
    setDraftTheme({ ...tpl.theme });
    if (tpl.target === 'scripture' || tpl.target === 'songs' || tpl.target === 'preacher') {
      setPreviewSample(tpl.target);
    }
    onShowToast(`Loaded "${tpl.name}" into editor`);
  };

  const handleSaveBackground = (applyTarget?: SectionThemeTarget) => {
    const cleanName = bgDraft.name.trim() || 'Custom Background';
    const id = editingBgId || makeSafeId('cbg');
    const toSave: CustomBackground = {
      ...bgDraft,
      id,
      name: cleanName,
      createdAt: Date.now(),
    };
    onSaveCustomBackground(toSave);
    setEditingBgId(id);
    setBgDraft(toSave);
    if (applyTarget) {
      onApplySectionBackground(applyTarget, id, cleanName);
    } else {
      onShowToast(`Saved background "${cleanName}"`);
    }
  };

  const handleUploadBgFile = async (file: File) => {
    setUploadingImg(true);
    try {
      const dataUrl = await processBackgroundImage(file);
      setBgDraft((prev) => ({
        ...prev,
        mode: 'image',
        imageUrl: dataUrl,
        name: prev.name === 'Sanctuary Velvet Glow' ? file.name.replace(/\.[^.]+$/, '').slice(0, 40) : prev.name,
      }));
      onShowToast('Background photo loaded & optimized for live sync');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not load image');
    } finally {
      setUploadingImg(false);
    }
  };

  // Build live preview layers for the Template Designer stage
  const previewLayers: LiveLayersMap = useMemo(() => {
    const now = Date.now();
    if (previewSample === 'all') {
      return {
        scripture: { slide: SAMPLE_SCRIPTURE, visible: true, updatedAt: now },
        songs: { slide: SAMPLE_SONG, visible: true, updatedAt: now - 1 },
        preacher: { slide: SAMPLE_PREACHER, visible: true, updatedAt: now - 2 },
      };
    }
    if (previewSample === 'songs') {
      return { songs: { slide: SAMPLE_SONG, visible: true, updatedAt: now } };
    }
    if (previewSample === 'preacher') {
      return { preacher: { slide: SAMPLE_PREACHER, visible: true, updatedAt: now } };
    }
    return { scripture: { slide: SAMPLE_SCRIPTURE, visible: true, updatedAt: now } };
  }, [previewSample]);

  const previewSectionThemes: SectionThemeMap = useMemo(() => {
    if (previewSample === 'all') {
      return {
        scripture:
          tplTarget === 'scripture' || tplTarget === 'all'
            ? draftTheme
            : sectionThemes.scripture || activeTheme,
        songs:
          tplTarget === 'songs' || tplTarget === 'all'
            ? draftTheme
            : sectionThemes.songs || activeTheme,
        preacher:
          tplTarget === 'preacher'
            ? draftTheme
            : sectionThemes.preacher || {
                ...draftTheme,
                layout: 'lower-third',
                transparentBg: true,
              },
      };
    }
    return {
      scripture: draftTheme,
      songs: draftTheme,
      preacher: draftTheme,
    };
  }, [previewSample, tplTarget, draftTheme, sectionThemes, activeTheme]);

  // Live preview BackgroundTemplate for Background Creator
  const draftBgTemplate: BackgroundTemplate = useMemo(
    () => toBackgroundTemplate({ ...bgDraft, id: '__draft_bg_preview__' }),
    [bgDraft],
  );

  const bgPreviewTheme: OverlayTheme = useMemo(
    () => ({
      ...PRESET_THEMES[0],
      id: '__bg_preview_theme__',
      layout: bgPreviewText === 'preacher' ? 'lower-third' : 'fullscreen',
      backgroundId: '__draft_bg_preview__',
      transparentBg: false,
      chromaKey: false,
      customBgUrl: '',
      scrimOpacity: bgPreviewText === 'none' ? 0 : 0.24,
      panelOpacity: bgPreviewText === 'preacher' ? 0.88 : 0.22,
      fontFamily: bgPreviewText === 'songs' ? 'sans' : 'serif',
      fontSize: bgPreviewText === 'songs' ? 46 : 42,
    }),
    [bgPreviewText],
  );

  return (
    <div className="h-full flex flex-col bg-[#0E1116] overflow-hidden">
      {/* Studio Sub-Header */}
      <div className="shrink-0 px-4 py-2.5 border-b border-white/8 bg-[#13161C] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-md border border-white/10 bg-[#0B0D11] overflow-hidden">
            <button
              type="button"
              onClick={() => setSubView('templates')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                subView === 'templates'
                  ? 'bg-[#D99B26] text-[#0B0D11]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Template Designer
            </button>
            <button
              type="button"
              onClick={() => setSubView('backgrounds')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border-l border-white/10 transition-colors cursor-pointer ${
                subView === 'backgrounds'
                  ? 'bg-[#D99B26] text-[#0B0D11]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              Background Creator
            </button>
          </div>
        </div>

        {/* Active Per-Section Assignments Readout (clean typographic, zero pills) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono">
          {(['scripture', 'songs', 'preacher'] as const).map((sec) => {
            const assigned = sectionThemes[sec];
            const label = sec === 'scripture' ? 'Scripture' : sec === 'songs' ? 'Songs' : 'Preacher L3';
            return (
              <div key={sec} className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">{label}:</span>
                <span className={assigned ? 'text-[#E4B352] font-medium' : 'text-slate-400'}>
                  {assigned ? assigned.name : 'Studio Default'}
                </span>
                {assigned && (
                  <button
                    type="button"
                    onClick={() => onClearSectionTheme(sec)}
                    className="text-slate-500 hover:text-white cursor-pointer"
                    title={`Reset ${label} to default studio theme`}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      {subView === 'templates' ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left: Live 16:9 Multi-Section Preview & Apply Actions */}
            <div className="xl:col-span-5 space-y-3 xl:sticky xl:top-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Live Template Preview
                </span>
                <div className="inline-flex rounded-md border border-white/10 bg-[#13161C] overflow-hidden text-[10px]">
                  {([
                    { id: 'scripture', label: 'Scripture' },
                    { id: 'songs', label: 'Songs' },
                    { id: 'preacher', label: 'Preacher L3' },
                    { id: 'all', label: 'All 3 Live' },
                  ] as const).map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPreviewSample(m.id)}
                      className={`px-2 py-1 font-medium cursor-pointer transition-colors ${
                        idx > 0 ? 'border-l border-white/10' : ''
                      } ${
                        previewSample === m.id
                          ? 'bg-white/14 text-[#F5CB70]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-white/14 bg-black">
                <LayeredOverlayStage
                  slide={
                    previewSample === 'songs'
                      ? SAMPLE_SONG
                      : previewSample === 'preacher'
                        ? SAMPLE_PREACHER
                        : SAMPLE_SCRIPTURE
                  }
                  theme={draftTheme}
                  liveLayers={previewLayers}
                  sectionThemes={previewSectionThemes}
                  customBackgrounds={customBgTemplates}
                  isLiveVisible={true}
                  isBlackout={false}
                  isHoldLogo={false}
                  churchName={churchName}
                  isPreviewMonitor
                  showAlphaChecker
                />
              </div>

              {/* Save Row */}
              <div className="p-3 rounded-lg border border-white/8 bg-[#13161C] space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Template name..."
                    className="sm:col-span-7 bg-[#0B0D11] border border-white/12 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                  />
                  <select
                    value={tplTarget}
                    onChange={(e) => setTplTarget(e.target.value as SectionThemeTarget)}
                    className="sm:col-span-5 bg-[#0B0D11] border border-white/12 rounded-md px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#D99B26]"
                  >
                    <option value="all">For: All Sections</option>
                    <option value="scripture">For: Scripture</option>
                    <option value="songs">For: Songs</option>
                    <option value="preacher">For: Preacher L3</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSaveTemplate(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#D99B26] hover:bg-[#e5a935] text-[#0B0D11] text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {editingTplId && !sectionTemplates.find((t) => t.id === editingTplId)?.isStarter
                      ? 'Update Template'
                      : 'Save Template'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveTemplate(true)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-md border border-white/12 bg-[#1A1E26] hover:bg-white/10 text-slate-200 text-xs font-medium cursor-pointer"
                    title="Save as a new template copy"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>

                {/* Per-Section Instant Live Assign */}
                <div className="pt-2 border-t border-white/8 space-y-1.5">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Apply Live Immediately To
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onApplySectionTheme(
                          'scripture',
                          { ...draftTheme, name: tplName.trim() || draftTheme.name },
                          tplName.trim() || draftTheme.name,
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-white/12 bg-[#1A1E26] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[11px] font-medium text-slate-200 cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      Scripture
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplySectionTheme(
                          'songs',
                          { ...draftTheme, name: tplName.trim() || draftTheme.name },
                          tplName.trim() || draftTheme.name,
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-white/12 bg-[#1A1E26] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[11px] font-medium text-slate-200 cursor-pointer"
                    >
                      <Music className="w-3 h-3" />
                      Songs
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplySectionTheme(
                          'preacher',
                          { ...draftTheme, name: tplName.trim() || draftTheme.name },
                          tplName.trim() || draftTheme.name,
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-white/12 bg-[#1A1E26] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[11px] font-medium text-slate-200 cursor-pointer"
                    >
                      <UserSquare2 className="w-3 h-3" />
                      Preacher L3
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplySectionTheme(
                          'all',
                          { ...draftTheme, name: tplName.trim() || draftTheme.name },
                          tplName.trim() || draftTheme.name,
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      All 3
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Template Controls */}
            <div className="xl:col-span-7 space-y-4">
              {/* Layout & Transition */}
              <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">Layout & Motion</h3>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {draftTheme.transitionMs}ms
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {LAYOUT_OPTIONS.map((lo) => (
                    <button
                      key={lo.id}
                      type="button"
                      onClick={() =>
                        patchDraft({
                          layout: lo.id,
                          transparentBg:
                            lo.id === 'lower-third'
                              ? true
                              : draftTheme.backgroundId === 'alpha-transparent',
                        })
                      }
                      className={`py-1.5 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        draftTheme.layout === lo.id
                          ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                          : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {lo.label}
                    </button>
                  ))}
                </div>

                {draftTheme.layout === 'lower-third' && (
                  <div className="pt-2 border-t border-white/8 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {L3_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => patchDraft({ lowerThirdStyle: st.id })}
                          className={`py-1 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                            (draftTheme.lowerThirdStyle || 'broadcast-bar') === st.id
                              ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70]'
                              : 'border-white/10 bg-[#0B0D11] text-slate-400 hover:text-white'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draftTheme.lowerThirdShowDual)}
                        onChange={(e) => patchDraft({ lowerThirdShowDual: e.target.checked })}
                        className="accent-[#D99B26]"
                      />
                      Show Dual Bible inside lower-third bar
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 pt-1">
                  {TRANSITIONS.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => patchDraft({ transition: tr.id })}
                      className={`py-1 rounded border text-[10px] font-medium cursor-pointer ${
                        draftTheme.transition === tr.id
                          ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70]'
                          : 'border-white/10 bg-[#0B0D11] text-slate-400 hover:text-white'
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={80}
                  max={1400}
                  step={20}
                  value={draftTheme.transitionMs}
                  onChange={(e) => patchDraft({ transitionMs: Number(e.target.value) })}
                  className="w-full accent-[#D99B26]"
                />
              </div>

              {/* Background Picker (Includes ALL custom created backgrounds!) */}
              <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white">
                    Template Background ({filteredPickerBgs.length})
                  </h3>
                  <div className="flex items-center gap-1 text-[10px]">
                    {(['all', 'custom', 'motion', 'photo', 'key'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setBgPickerFilter(cat)}
                        className={`px-2 py-0.5 rounded capitalize cursor-pointer ${
                          bgPickerFilter === cat
                            ? 'bg-white/14 text-[#F5CB70] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredPickerBgs.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-white/10 rounded-md">
                    No custom backgrounds saved yet.{' '}
                    <button
                      type="button"
                      onClick={() => setSubView('backgrounds')}
                      className="text-[#E4B352] underline cursor-pointer"
                    >
                      Create one in Background Creator
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[210px] overflow-y-auto pr-1">
                    {filteredPickerBgs.map((bg) => {
                      const active =
                        draftTheme.backgroundId === bg.id &&
                        !(bg.id === 'alpha-transparent' ? !draftTheme.transparentBg : draftTheme.transparentBg);
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() =>
                            patchDraft({
                              backgroundId: bg.id,
                              customBgUrl: '',
                              customBgCss: undefined,
                              transparentBg: bg.id === 'alpha-transparent',
                              chromaKey: bg.id === 'chroma-green',
                            })
                          }
                          className={`group relative aspect-video rounded-md overflow-hidden border text-left cursor-pointer transition-all ${
                            active
                              ? 'border-[#D99B26] ring-1 ring-[#D99B26]'
                              : 'border-white/12 hover:border-white/35'
                          } ${bg.id === 'alpha-transparent' ? 'alpha-checkerboard' : ''}`}
                          style={
                            bg.id === 'alpha-transparent'
                              ? undefined
                              : { background: bg.gradientCss }
                          }
                        >
                          {bg.imageUrl && (
                            <img
                              src={bg.imageUrl}
                              alt={bg.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                          {bg.patternCss && (
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{ backgroundImage: bg.patternCss }}
                            />
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-1.5 py-1">
                            <span className="block text-[9px] font-medium text-white truncate">
                              {bg.name}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Typography & Panel Styling */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-3">
                  <h3 className="text-xs font-semibold text-white">Typography & Colors</h3>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'serif', label: 'Serif', cls: 'font-serif' },
                      { id: 'sans', label: 'Sans', cls: 'font-sans' },
                      { id: 'mono', label: 'Mono', cls: 'font-mono' },
                    ] as Array<{ id: FontFamilyChoice; label: string; cls: string }>).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => patchDraft({ fontFamily: f.id })}
                        className={`py-1.5 rounded-md border text-xs cursor-pointer ${f.cls} ${
                          draftTheme.fontFamily === f.id
                            ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70] font-semibold'
                            : 'border-white/10 bg-[#0B0D11] text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-md border border-white/10 overflow-hidden bg-[#0B0D11]">
                      {([
                        { id: 'left', icon: AlignLeft },
                        { id: 'center', icon: AlignCenter },
                        { id: 'right', icon: AlignRight },
                      ] as const).map((a) => {
                        const Icon = a.icon;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => patchDraft({ textAlign: a.id })}
                            className={`p-1.5 cursor-pointer ${
                              draftTheme.textAlign === a.id
                                ? 'bg-white/15 text-[#F5CB70]'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300 ml-auto cursor-pointer">
                      <span>Text</span>
                      <input
                        type="color"
                        value={draftTheme.textColor}
                        onChange={(e) => patchDraft({ textColor: e.target.value })}
                        className="w-6 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                      <span>Accent</span>
                      <input
                        type="color"
                        value={draftTheme.accentColor}
                        onChange={(e) => patchDraft({ accentColor: e.target.value })}
                        className="w-6 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="space-y-2 text-[11px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Font Size</span>
                      <span className="font-mono tabular-nums text-slate-200">{draftTheme.fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={24}
                      max={68}
                      value={draftTheme.fontSize}
                      onChange={(e) => patchDraft({ fontSize: Number(e.target.value) })}
                      className="w-full accent-[#D99B26]"
                    />
                    <div className="flex justify-between text-slate-400">
                      <span>Line Height</span>
                      <span className="font-mono tabular-nums text-slate-200">{draftTheme.lineHeight.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={1.1}
                      max={1.8}
                      step={0.02}
                      value={draftTheme.lineHeight}
                      onChange={(e) => patchDraft({ lineHeight: Number(e.target.value) })}
                      className="w-full accent-[#D99B26]"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">Card & Contrast</h3>
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <span>Panel</span>
                      <input
                        type="color"
                        value={draftTheme.panelColor}
                        onChange={(e) => patchDraft({ panelColor: e.target.value })}
                        className="w-6 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>Panel Opacity</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round(draftTheme.panelOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.96}
                    step={0.02}
                    value={draftTheme.panelOpacity}
                    onChange={(e) => patchDraft({ panelOpacity: Number(e.target.value) })}
                    className="w-full accent-[#D99B26]"
                  />

                  <div className="flex justify-between text-slate-400">
                    <span>Backdrop Blur</span>
                    <span className="font-mono tabular-nums text-slate-200">{draftTheme.backdropBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={28}
                    value={draftTheme.backdropBlur}
                    onChange={(e) => patchDraft({ backdropBlur: Number(e.target.value) })}
                    className="w-full accent-[#D99B26]"
                  />

                  <div className="flex justify-between text-slate-400">
                    <span>Corner Radius</span>
                    <span className="font-mono tabular-nums text-slate-200">{draftTheme.borderRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={28}
                    value={draftTheme.borderRadius}
                    onChange={(e) => patchDraft({ borderRadius: Number(e.target.value) })}
                    className="w-full accent-[#D99B26]"
                  />

                  <div className="flex justify-between text-slate-400">
                    <span>Background Scrim</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round(draftTheme.scrimOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.02}
                    value={draftTheme.scrimOpacity}
                    onChange={(e) => patchDraft({ scrimOpacity: Number(e.target.value) })}
                    className="w-full accent-[#D99B26]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Saved Section Templates Library */}
          <div className="space-y-3 pt-2 border-t border-white/8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Saved Templates ({filteredTemplates.length})
              </h3>
              <div className="flex items-center gap-1 text-[11px]">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'scripture', label: 'Scripture' },
                  { id: 'songs', label: 'Songs' },
                  { id: 'preacher', label: 'Preacher L3' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTplFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      tplFilter === f.id
                        ? 'bg-white/14 text-[#F5CB70] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTemplates.map((tpl) => {
                const bg = allBackgrounds.find((b) => b.id === tpl.theme.backgroundId);
                const assignedList = (['scripture', 'songs', 'preacher'] as const)
                  .filter((k) => sectionThemes[k]?.id === tpl.theme.id || sectionThemes[k]?.name === tpl.name)
                  .map((k) => (k === 'scripture' ? 'Scripture' : k === 'songs' ? 'Songs' : 'Preacher'));

                return (
                  <div
                    key={tpl.id}
                    className={`rounded-lg border bg-[#13161C] overflow-hidden flex flex-col ${
                      editingTplId === tpl.id ? 'border-[#D99B26]' : 'border-white/10'
                    }`}
                  >
                    <div
                      className={`h-16 relative flex items-center justify-between px-3 ${
                        tpl.theme.transparentBg ? 'alpha-checkerboard' : ''
                      }`}
                      style={
                        tpl.theme.transparentBg
                          ? undefined
                          : { background: bg?.gradientCss || '#0e1116' }
                      }
                    >
                      {!tpl.theme.transparentBg && bg?.imageUrl && (
                        <img
                          src={bg.imageUrl}
                          alt={bg.name}
                          className="absolute inset-0 w-full h-full object-cover opacity-80"
                        />
                      )}
                      <div className="relative z-10 min-w-0">
                        <p
                          className={`text-sm font-semibold truncate drop-shadow ${
                            tpl.theme.fontFamily === 'serif'
                              ? 'font-serif'
                              : tpl.theme.fontFamily === 'mono'
                                ? 'font-mono'
                                : 'font-sans'
                          }`}
                          style={{ color: tpl.theme.textColor }}
                        >
                          {tpl.name}
                        </p>
                        <p
                          className="text-[10px] font-mono capitalize drop-shadow"
                          style={{ color: tpl.theme.accentColor }}
                        >
                          {tpl.theme.layout.replace('-', ' ')} · {tpl.theme.transition}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadTemplate(tpl)}
                        className="relative z-10 px-2 py-1 rounded bg-black/70 hover:bg-black text-[10px] font-medium text-white border border-white/20 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-slate-400">
                          {assignedList.length > 0 ? (
                            <span className="text-[#E4B352]">Active: {assignedList.join(', ')}</span>
                          ) : (
                            `Tag: ${tpl.target === 'all' ? 'All sections' : tpl.target}`
                          )}
                        </span>
                        {!tpl.isStarter && (
                          <button
                            type="button"
                            onClick={() => onDeleteSectionTemplate(tpl.id)}
                            className="text-slate-500 hover:text-red-400 cursor-pointer"
                            title="Delete template"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {([
                          { t: 'scripture', label: 'Scripture' },
                          { t: 'songs', label: 'Songs' },
                          { t: 'preacher', label: 'Preacher' },
                          { t: 'all', label: 'All' },
                        ] as const).map((btn) => (
                          <button
                            key={btn.t}
                            type="button"
                            onClick={() => onApplySectionTheme(btn.t, tpl.theme, tpl.name)}
                            className="py-1 rounded border border-white/10 bg-[#0B0D11] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[10px] font-medium text-slate-300 cursor-pointer transition-colors"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* BACKGROUND CREATOR SUB-VIEW */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left: Live 16:9 Background Preview */}
            <div className="xl:col-span-6 space-y-3 xl:sticky xl:top-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Live 16:9 Background Preview
                </span>
                <div className="inline-flex rounded-md border border-white/10 bg-[#13161C] overflow-hidden text-[10px]">
                  {([
                    { id: 'none', label: 'Clean' },
                    { id: 'scripture', label: 'Scripture' },
                    { id: 'songs', label: 'Songs' },
                    { id: 'preacher', label: 'Preacher L3' },
                  ] as const).map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBgPreviewText(m.id)}
                      className={`px-2 py-1 font-medium cursor-pointer ${
                        idx > 0 ? 'border-l border-white/10' : ''
                      } ${
                        bgPreviewText === m.id
                          ? 'bg-white/14 text-[#F5CB70]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-white/14 bg-black">
                <LayeredOverlayStage
                  slide={
                    bgPreviewText === 'songs'
                      ? SAMPLE_SONG
                      : bgPreviewText === 'preacher'
                        ? SAMPLE_PREACHER
                        : SAMPLE_SCRIPTURE
                  }
                  theme={bgPreviewTheme}
                  customBackgrounds={[draftBgTemplate]}
                  isLiveVisible={bgPreviewText !== 'none'}
                  isBlackout={false}
                  isHoldLogo={false}
                  churchName={churchName}
                  isPreviewMonitor
                />
              </div>

              <div className="p-3 rounded-lg border border-white/8 bg-[#13161C] space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={bgDraft.name}
                    onChange={(e) => setBgDraft((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Background name..."
                    className="flex-1 bg-[#0B0D11] border border-white/12 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveBackground()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] hover:bg-[#e5a935] text-[#0B0D11] text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {editingBgId ? 'Update BG' : 'Save BG'}
                  </button>
                  {editingBgId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBgId(null);
                        setBgDraft(createBlankBackground());
                      }}
                      className="px-2.5 py-1.5 rounded-md border border-white/12 bg-[#1A1E26] text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      New
                    </button>
                  )}
                </div>

                <div className="pt-2 border-t border-white/8 space-y-1.5">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Save & Apply Immediately To
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {([
                      { id: 'scripture', label: 'Scripture BG' },
                      { id: 'songs', label: 'Songs BG' },
                      { id: 'preacher', label: 'Preacher BG' },
                      { id: 'all', label: 'All 3 BGs' },
                    ] as const).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSaveBackground(b.id)}
                        className="py-1.5 px-2 rounded-md border border-white/12 bg-[#1A1E26] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[11px] font-medium text-slate-200 cursor-pointer"
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Background Recipe Controls */}
            <div className="xl:col-span-6 space-y-4">
              {/* Mode Selector */}
              <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-3">
                <div className="grid grid-cols-3 rounded-md border border-white/10 overflow-hidden bg-[#0B0D11]">
                  {([
                    { id: 'gradient', label: 'Gradient Studio' },
                    { id: 'image', label: 'Upload / Photo' },
                    { id: 'solid', label: 'Solid Stage' },
                  ] as const).map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBgDraft((p) => ({ ...p, mode: m.id }))}
                      className={`py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        idx > 0 ? 'border-l border-white/10' : ''
                      } ${
                        bgDraft.mode === m.id
                          ? 'bg-[#D99B26] text-[#0B0D11]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {bgDraft.mode === 'gradient' && (
                  <div className="space-y-3">
                    {/* Curated worship swatches */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        Quick Sanctuary Palettes
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {WORSHIP_PALETTE_PRESETS.map((p) => {
                          const css = buildCustomBackgroundCss({
                            ...bgDraft,
                            mode: 'gradient',
                            ...p,
                          });
                          return (
                            <button
                              key={p.name}
                              type="button"
                              onClick={() =>
                                setBgDraft((prev) => ({
                                  ...prev,
                                  colorA: p.colorA,
                                  colorB: p.colorB,
                                  colorC: p.colorC,
                                  useThirdColor: p.useThirdColor,
                                  angle: p.angle,
                                  gradientType: p.gradientType,
                                }))
                              }
                              className="h-9 rounded-md border border-white/14 hover:border-[#D99B26] relative overflow-hidden cursor-pointer"
                              style={{ background: css }}
                            >
                              <span className="absolute inset-x-0 bottom-0 bg-black/60 text-[9px] text-white px-1 py-0.5 truncate block">
                                {p.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(['linear', 'radial', 'conic'] as const).map((gt) => (
                        <button
                          key={gt}
                          type="button"
                          onClick={() => setBgDraft((p) => ({ ...p, gradientType: gt }))}
                          className={`py-1.5 rounded border text-xs capitalize cursor-pointer ${
                            bgDraft.gradientType === gt
                              ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70] font-semibold'
                              : 'border-white/10 bg-[#0B0D11] text-slate-300'
                          }`}
                        >
                          {gt}
                        </button>
                      ))}
                    </div>

                    {bgDraft.gradientType !== 'radial' && (
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between text-slate-400">
                          <span>Gradient Angle</span>
                          <span className="font-mono tabular-nums text-slate-200">{bgDraft.angle}°</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          value={bgDraft.angle}
                          onChange={(e) => setBgDraft((p) => ({ ...p, angle: Number(e.target.value) }))}
                          className="w-full accent-[#D99B26]"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <label className="flex items-center gap-2 p-2 rounded-md border border-white/10 bg-[#0B0D11] text-[11px] cursor-pointer">
                        <input
                          type="color"
                          value={bgDraft.colorA}
                          onChange={(e) => setBgDraft((p) => ({ ...p, colorA: e.target.value }))}
                          className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="block text-slate-400 text-[10px]">Stop 1</span>
                          <span className="font-mono text-white text-[10px] uppercase">{bgDraft.colorA}</span>
                        </div>
                      </label>
                      <label className="flex items-center gap-2 p-2 rounded-md border border-white/10 bg-[#0B0D11] text-[11px] cursor-pointer">
                        <input
                          type="color"
                          value={bgDraft.colorB}
                          onChange={(e) => setBgDraft((p) => ({ ...p, colorB: e.target.value }))}
                          className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="block text-slate-400 text-[10px]">Stop 2</span>
                          <span className="font-mono text-white text-[10px] uppercase">{bgDraft.colorB}</span>
                        </div>
                      </label>
                      <label
                        className={`flex items-center gap-2 p-2 rounded-md border border-white/10 bg-[#0B0D11] text-[11px] cursor-pointer ${
                          bgDraft.useThirdColor ? '' : 'opacity-45'
                        }`}
                      >
                        <input
                          type="color"
                          value={bgDraft.colorC}
                          disabled={!bgDraft.useThirdColor}
                          onChange={(e) => setBgDraft((p) => ({ ...p, colorC: e.target.value }))}
                          className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="block text-slate-400 text-[10px]">Stop 3</span>
                          <span className="font-mono text-white text-[10px] uppercase">{bgDraft.colorC}</span>
                        </div>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bgDraft.useThirdColor}
                          onChange={(e) => setBgDraft((p) => ({ ...p, useThirdColor: e.target.checked }))}
                          className="accent-[#D99B26]"
                        />
                        Use 3rd color stop
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bgDraft.animated}
                          onChange={(e) => setBgDraft((p) => ({ ...p, animated: e.target.checked }))}
                          className="accent-[#D99B26]"
                        />
                        <Sparkles className="w-3 h-3 text-[#E4B352]" />
                        Slow ambient motion drift
                      </label>
                    </div>
                  </div>
                )}

                {bgDraft.mode === 'image' && (
                  <div className="space-y-3">
                    <input
                      ref={imgInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadBgFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImg}
                      onClick={() => imgInputRef.current?.click()}
                      className="w-full py-5 rounded-lg border border-dashed border-white/20 hover:border-[#D99B26] bg-[#0B0D11] flex flex-col items-center justify-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      <ImagePlus className="w-5 h-5 text-[#E4B352]" />
                      <span>{uploadingImg ? 'Optimizing image...' : 'Click to upload JPG, PNG, or WebP photo'}</span>
                      <span className="text-[10px] text-slate-500">
                        Auto-compressed for fast OBS WebSocket live sync
                      </span>
                    </button>

                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-slate-400">
                        Or Paste Image URL (HTTPS)
                      </label>
                      <input
                        type="url"
                        value={bgDraft.imageUrl.startsWith('data:') ? '' : bgDraft.imageUrl}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          if (!v || isSafeImageUrl(v)) {
                            setBgDraft((p) => ({ ...p, imageUrl: v }));
                          }
                        }}
                        placeholder="https://..."
                        className="w-full bg-[#0B0D11] border border-white/12 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Soft Blur</span>
                          <span className="font-mono tabular-nums text-slate-200">{bgDraft.imageBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={bgDraft.imageBlur}
                          onChange={(e) => setBgDraft((p) => ({ ...p, imageBlur: Number(e.target.value) }))}
                          className="w-full accent-[#D99B26]"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Brightness</span>
                          <span className="font-mono tabular-nums text-slate-200">
                            {Math.round(bgDraft.imageBrightness * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={1.3}
                          step={0.05}
                          value={bgDraft.imageBrightness}
                          onChange={(e) => setBgDraft((p) => ({ ...p, imageBrightness: Number(e.target.value) }))}
                          className="w-full accent-[#D99B26]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {bgDraft.mode === 'solid' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={bgDraft.colorA}
                        onChange={(e) => setBgDraft((p) => ({ ...p, colorA: e.target.value }))}
                        className="w-12 h-10 rounded border border-white/15 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-xs text-white uppercase">{bgDraft.colorA}</span>
                    </div>
                    <div className="grid grid-cols-8 gap-1.5">
                      {SOLID_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setBgDraft((p) => ({ ...p, colorA: hex }))}
                          className={`h-8 rounded border cursor-pointer ${
                            bgDraft.colorA.toLowerCase() === hex
                              ? 'border-[#D99B26] ring-1 ring-[#D99B26]'
                              : 'border-white/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Atmospheric Overlay Patterns & Vignette */}
              <div className="p-3.5 rounded-lg border border-white/8 bg-[#13161C] space-y-3">
                <h3 className="text-xs font-semibold text-white">Atmospheric Texture & Vignette</h3>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {PATTERNS.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setBgDraft((p) => ({ ...p, pattern: pt.id }))}
                      className={`py-1.5 px-1.5 rounded border text-[10px] font-medium cursor-pointer ${
                        bgDraft.pattern === pt.id
                          ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70]'
                          : 'border-white/10 bg-[#0B0D11] text-slate-400 hover:text-white'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Texture Strength</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {Math.round(bgDraft.patternOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.65}
                      step={0.02}
                      value={bgDraft.patternOpacity}
                      disabled={bgDraft.pattern === 'none'}
                      onChange={(e) => setBgDraft((p) => ({ ...p, patternOpacity: Number(e.target.value) }))}
                      className="w-full accent-[#D99B26] disabled:opacity-40"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Edge Vignette</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {Math.round(bgDraft.vignette * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.02}
                      value={bgDraft.vignette}
                      onChange={(e) => setBgDraft((p) => ({ ...p, vignette: Number(e.target.value) }))}
                      className="w-full accent-[#D99B26]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Saved Custom Backgrounds Gallery */}
          <div className="space-y-3 pt-2 border-t border-white/8">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Your Custom Backgrounds ({customBackgrounds.length})
            </h3>
            {customBackgrounds.length === 0 ? (
              <div className="p-6 rounded-lg border border-dashed border-white/12 text-center text-xs text-slate-400">
                Design a gradient, upload a church graphic, or pick a palette above and click{' '}
                <strong className="text-white">Save BG</strong>. Saved backgrounds appear in Scripture, Songs, Preacher L3, Themes, and the OBS Control Dock.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {customBackgrounds.map((bg) => {
                  const css = buildCustomBackgroundCss(bg);
                  const pat = buildPatternCss(bg.pattern, bg.patternOpacity);
                  return (
                    <div
                      key={bg.id}
                      className={`rounded-lg border bg-[#13161C] overflow-hidden ${
                        editingBgId === bg.id ? 'border-[#D99B26]' : 'border-white/10'
                      }`}
                    >
                      <div
                        className="aspect-video relative overflow-hidden"
                        style={{ background: css }}
                      >
                        {bg.mode === 'image' && bg.imageUrl && (
                          <img
                            src={bg.imageUrl}
                            alt={bg.name}
                            className="w-full h-full object-cover"
                            style={{
                              filter: `blur(${bg.imageBlur * 0.4}px) brightness(${bg.imageBrightness})`,
                            }}
                          />
                        )}
                        {pat && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{ backgroundImage: pat }}
                          />
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-white truncate">
                            {bg.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBgId(bg.id);
                                setBgDraft(bg);
                              }}
                              className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white border border-white/20 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomBackground(bg.id)}
                              className="p-1 rounded bg-black/75 text-slate-300 hover:text-red-400 border border-white/20 cursor-pointer"
                              title="Delete custom background"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="p-2 grid grid-cols-4 gap-1">
                        {([
                          { t: 'scripture', label: 'Scripture' },
                          { t: 'songs', label: 'Songs' },
                          { t: 'preacher', label: 'Preacher' },
                          { t: 'all', label: 'All' },
                        ] as const).map((btn) => (
                          <button
                            key={btn.t}
                            type="button"
                            onClick={() => onApplySectionBackground(btn.t, bg.id, bg.name)}
                            className="py-1 rounded border border-white/10 bg-[#0B0D11] hover:border-[#D99B26]/60 hover:text-[#F5CB70] text-[10px] font-medium text-slate-300 cursor-pointer"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
