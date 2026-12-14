import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Film,
  RotateCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  makeSafeId,
  type BackgroundTemplate,
  type FontFamilyChoice,
  type LowerThirdStyle,
  type OverlayLayout,
  type OverlayTheme,
  type OverlayTransition,
} from '../types';
import { BACKGROUND_TEMPLATES, PRESET_THEMES } from '../lib/templates';
import { getAllBackgroundTemplates } from '../lib/customStudioStore';

interface ThemeDesignerProps {
  activeTheme: OverlayTheme;
  savedThemes: OverlayTheme[];
  customBackgrounds?: BackgroundTemplate[];
  customVideoUrl: string;
  kenBurns: boolean;
  isCloudSignedIn: boolean;
  onChangeTheme: (next: OverlayTheme) => void;
  onSaveCustomTheme: (theme: OverlayTheme, isNew: boolean) => Promise<void>;
  onDeleteCustomTheme: (themeId: string) => Promise<void>;
  onChangeCustomVideoUrl: (url: string) => void;
  onToggleKenBurns: (v: boolean) => void;
  onReplayTransition: () => void;
  onShowToast: (msg: string) => void;
}

const LAYOUT_OPTIONS: Array<{ id: OverlayLayout; label: string; hint: string }> = [
  { id: 'fullscreen', label: 'Full Screen', hint: 'Sanctuary center' },
  { id: 'lower-third', label: 'Lower Third', hint: 'Stream bar' },
  { id: 'upper-ribbon', label: 'Upper Ribbon', hint: 'Top caption' },
  { id: 'side-card', label: 'Side Pillar', hint: 'Right panel' },
  { id: 'dual-split', label: 'Dual Split', hint: '2 translations' },
];

const LOWER_THIRD_STYLES: Array<{ id: LowerThirdStyle; label: string; hint: string }> = [
  { id: 'broadcast-bar', label: 'Broadcast Bar', hint: 'Gold ref tab + bar' },
  { id: 'cinema-scrim', label: 'Cinema Scrim', hint: 'Soft floor gradient' },
  { id: 'floating-glass', label: 'Floating Glass', hint: 'Split frosted card' },
  { id: 'minimal-subtitle', label: 'Minimal Subtitle', hint: 'No box · captions' },
];

const TRANSITION_OPTIONS: Array<{ id: OverlayTransition; label: string }> = [
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'rise', label: 'Gentle Rise' },
  { id: 'blur', label: 'Cinematic Blur' },
  { id: 'slide', label: 'Editorial Slide' },
  { id: 'scale', label: 'Scale Breathe' },
  { id: 'word-reveal', label: 'Word Reveal' },
  { id: 'cut', label: 'Instant Cut' },
];

const FONT_OPTIONS: Array<{ id: FontFamilyChoice; label: string; sample: string }> = [
  { id: 'serif', label: 'Cormorant Serif', sample: 'font-serif' },
  { id: 'sans', label: 'Jakarta Sans', sample: 'font-sans' },
  { id: 'mono', label: 'Broadcast Mono', sample: 'font-mono' },
];

export function ThemeDesigner({
  activeTheme,
  savedThemes,
  customBackgrounds = [],
  customVideoUrl,
  kenBurns,
  isCloudSignedIn,
  onChangeTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onChangeCustomVideoUrl,
  onToggleKenBurns,
  onReplayTransition,
  onShowToast,
}: ThemeDesignerProps) {
  const [newName, setNewName] = useState(activeTheme.name);
  const [saving, setSaving] = useState(false);
  const [bgFilter, setBgFilter] = useState<'all' | 'custom' | 'photo' | 'motion' | 'key'>('all');
  const videoInputRef = useRef<HTMLInputElement>(null);

  const patch = (partial: Partial<OverlayTheme>) => {
    onChangeTheme({ ...activeTheme, ...partial });
  };

  const handleSaveAsCustom = async () => {
    setSaving(true);
    try {
      const existingCustom = savedThemes.find(
        (t) => t.id === activeTheme.id && !t.isPreset,
      );
      const cleanName = newName.trim() || 'Custom Worship Theme';
      const toSave: OverlayTheme = {
        ...activeTheme,
        id: existingCustom ? existingCustom.id : makeSafeId('theme'),
        name: cleanName,
        isPreset: false,
      };
      await onSaveCustomTheme(toSave, !existingCustom);
      onChangeTheme(toSave);
      onShowToast(
        isCloudSignedIn
          ? `Theme "${cleanName}" saved to cloud`
          : `Theme "${cleanName}" saved locally`,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLocalVideoFile = (file: File | undefined) => {
    if (!file) return;
    if (customVideoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customVideoUrl);
    }
    const blobUrl = URL.createObjectURL(file);
    onChangeCustomVideoUrl(blobUrl);
    patch({ transparentBg: false, chromaKey: false });
    onShowToast(`Loaded looping background video: ${file.name}`);
  };

  const allBgs = getAllBackgroundTemplates(customBackgrounds);
  const filteredBgs =
    bgFilter === 'all' ? allBgs : allBgs.filter((b) => b.category === bgFilter);

  return (
    <div className="h-full overflow-y-auto p-5 space-y-7 bg-[#0B0D11]">
      {/* Section 1: Theme Presets & Cloud Library */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Broadcast Themes &amp; Presets</h2>
            <p className="text-xs text-slate-400">
              Apply a preset instantly or save your customized styling {isCloudSignedIn ? 'to your cloud library' : 'locally'}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              maxLength={80}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Theme name"
              className="bg-[#13161C] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white w-44 focus:outline-none focus:border-[#D99B26]"
            />
            <button
              type="button"
              onClick={() => void handleSaveAsCustom()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Theme'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[...PRESET_THEMES, ...savedThemes].map((theme) => {
            const bg = BACKGROUND_TEMPLATES.find((b) => b.id === theme.backgroundId);
            const active = activeTheme.id === theme.id;
            return (
              <div
                key={theme.id}
                onClick={() => {
                  onChangeTheme({ ...theme });
                  setNewName(theme.name);
                }}
                className={`group relative rounded-lg border p-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1A1E26] border-[#D99B26]'
                    : 'bg-[#13161C] border-white/8 hover:border-white/22'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">{theme.name}</span>
                  {!theme.isPreset && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteCustomTheme(theme.id);
                      }}
                      className="text-slate-500 hover:text-red-400 cursor-pointer"
                      aria-label={`Delete ${theme.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                  <span className="capitalize">{theme.layout.replace('-', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{theme.transition}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{bg?.name || 'Custom'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Background Templates (6 Generated Editorial Photos + 4 Motion + 2 Keyers) */}
      <div className="space-y-3 border-t border-white/8 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Background Templates</h3>
            <p className="text-xs text-slate-400">
              High-resolution sanctuary photography, subtle GPU motion loops, and OBS transparent/chroma keyers.
            </p>
          </div>
          <div className="flex items-center gap-1 bg-[#13161C] p-1 rounded-lg border border-white/8">
            {([
              { id: 'all', label: `All (${allBgs.length})` },
              ...(customBackgrounds.length > 0
                ? [{ id: 'custom' as const, label: `Custom (${customBackgrounds.length})` }]
                : []),
              { id: 'photo', label: 'Photography' },
              { id: 'motion', label: 'Motion' },
              { id: 'key', label: 'OBS Keyers' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBgFilter(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  bgFilter === tab.id ? 'bg-[#262C38] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredBgs.map((bg) => {
            const isSelected =
              !customVideoUrl &&
              activeTheme.backgroundId === bg.id &&
              ((bg.id === 'alpha-transparent' && activeTheme.transparentBg) ||
                (bg.id === 'chroma-green' && activeTheme.chromaKey) ||
                (bg.id !== 'alpha-transparent' && bg.id !== 'chroma-green' && !activeTheme.transparentBg && !activeTheme.chromaKey));

            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => {
                  onChangeCustomVideoUrl('');
                  patch({
                    backgroundId: bg.id,
                    customBgUrl: '',
                    transparentBg: bg.id === 'alpha-transparent',
                    chromaKey: bg.id === 'chroma-green',
                  });
                }}
                className={`text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                  isSelected ? 'border-[#D99B26]' : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div
                  className={`relative aspect-video w-full overflow-hidden ${
                    bg.id === 'alpha-transparent' ? 'alpha-checkerboard' : ''
                  }`}
                  style={{
                    background: bg.id === 'alpha-transparent' ? undefined : bg.gradientCss,
                  }}
                >
                  {bg.imageUrl && (
                    <img
                      src={bg.imageUrl}
                      alt={bg.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  {bg.patternCss && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{ backgroundImage: bg.patternCss }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-white truncate">{bg.name}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Video Loop & Custom Image URL */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          <div className="flex items-center gap-2 bg-[#13161C] border border-white/8 rounded-lg p-3">
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm"
              onChange={(e) => handleLocalVideoFile(e.target.files?.[0])}
              className="hidden"
            />
            <Film className="w-4 h-4 text-[#D99B26] shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-white">Looping Motion Video (.mp4 / .webm)</div>
              <div className="text-[11px] text-slate-400 truncate">
                {customVideoUrl ? 'Custom video loop active' : 'Load local worship motion loop'}
              </div>
            </div>
            {customVideoUrl ? (
              <button
                type="button"
                onClick={() => onChangeCustomVideoUrl('')}
                className="p-1.5 rounded bg-white/8 text-slate-300 hover:text-white cursor-pointer"
                title="Remove video loop"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="px-3 py-1.5 rounded-md bg-white/8 text-xs font-medium text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                Choose Video
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 bg-[#13161C] border border-white/8 rounded-lg p-3">
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] text-slate-400 mb-1">Custom Background Image URL</label>
              <input
                type="url"
                maxLength={500}
                value={activeTheme.customBgUrl}
                onChange={(e) => patch({ customBgUrl: e.target.value, transparentBg: false, chromaKey: false })}
                placeholder="https://... (optional)"
                className="w-full bg-[#0E1116] border border-white/10 rounded px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#D99B26]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer shrink-0 pt-4">
              <input
                type="checkbox"
                checked={kenBurns}
                onChange={(e) => onToggleKenBurns(e.target.checked)}
                className="accent-[#D99B26]"
              />
              Slow Drift
            </label>
          </div>
        </div>
      </div>

      {/* Section 3: Layout & Animated Text Transitions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-white/8 pt-6">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Overlay Layout</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {LAYOUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  patch({
                    layout: opt.id,
                    transparentBg:
                      opt.id === 'lower-third'
                        ? true
                        : activeTheme.backgroundId === 'alpha-transparent',
                  })
                }
                className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  activeTheme.layout === opt.id
                    ? 'bg-[#D99B26]/15 border-[#D99B26] text-white'
                    : 'bg-[#13161C] border-white/8 text-slate-300 hover:border-white/20'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{opt.hint}</div>
              </button>
            ))}
          </div>

          {/* Dedicated Lower Third Scripture Style Controls */}
          <div className="rounded-lg border border-white/8 bg-[#12151C] p-3 space-y-3 mt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Lower Third Scripture Style</span>
              {activeTheme.layout !== 'lower-third' && (
                <button
                  type="button"
                  onClick={() => patch({ layout: 'lower-third', transparentBg: true })}
                  className="text-[11px] text-[#E4B352] hover:underline cursor-pointer"
                >
                  Switch to Lower Third
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LOWER_THIRD_STYLES.map((st) => {
                const isSelected = (activeTheme.lowerThirdStyle || 'broadcast-bar') === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      patch({
                        layout: 'lower-third',
                        lowerThirdStyle: st.id,
                        transparentBg:
                          activeTheme.layout === 'lower-third' ? activeTheme.transparentBg : true,
                      })
                    }
                    className={`text-left p-2 rounded-md border transition-colors cursor-pointer ${
                      isSelected && activeTheme.layout === 'lower-third'
                        ? 'bg-[#D99B26]/16 border-[#D99B26] text-white'
                        : 'bg-[#181C24] border-white/8 text-slate-300 hover:border-white/22'
                    }`}
                  >
                    {/* Compact visual schematic thumbnail */}
                    <div className="h-7 rounded bg-[#0B0D11] border border-white/6 relative overflow-hidden mb-1.5 flex items-end p-1">
                      {st.id === 'broadcast-bar' && (
                        <div className="w-full flex flex-col items-start">
                          <div className="w-7 h-1 bg-[#D99B26] rounded-t-[1px]" />
                          <div className="w-full h-2 bg-white/25 border-t border-[#D99B26]" />
                        </div>
                      )}
                      {st.id === 'cinema-scrim' && (
                        <div className="w-full h-4 bg-gradient-to-t from-white/25 to-transparent flex flex-col justify-end items-center pb-0.5 gap-0.5">
                          <div className="w-6 h-[1.5px] bg-[#D99B26]" />
                          <div className="w-12 h-[2px] bg-white/70 rounded" />
                        </div>
                      )}
                      {st.id === 'floating-glass' && (
                        <div className="w-full h-2.5 rounded-[2px] bg-white/15 border border-white/20 flex overflow-hidden">
                          <div className="w-5 h-full bg-[#D99B26]/35 border-r border-white/15" />
                          <div className="flex-1 flex items-center px-1">
                            <div className="w-full h-[2px] bg-white/60 rounded" />
                          </div>
                        </div>
                      )}
                      {st.id === 'minimal-subtitle' && (
                        <div className="w-full flex flex-col items-center gap-0.5 pb-0.5">
                          <div className="w-14 h-[2px] bg-white/80 rounded" />
                          <div className="w-6 h-1 bg-[#D99B26]/50 rounded-[1px]" />
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold leading-tight">{st.label}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{st.hint}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 pt-0.5">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">Bottom Offset</span>
              <input
                type="range"
                min={20}
                max={180}
                step={4}
                value={activeTheme.lowerThirdMargin ?? 60}
                onChange={(e) => patch({ lowerThirdMargin: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono text-[11px] tabular-nums text-slate-200 w-10 text-right">
                {activeTheme.lowerThirdMargin ?? 60}px
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeTheme.transparentBg}
                  onChange={(e) => patch({ transparentBg: e.target.checked, chromaKey: false })}
                  className="accent-[#D99B26]"
                />
                Transparent over camera
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeTheme.lowerThirdShowDual)}
                  onChange={(e) => patch({ lowerThirdShowDual: e.target.checked })}
                  className="accent-[#D99B26]"
                />
                Show 2nd translation line
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Animated Text Transition</h3>
            <button
              type="button"
              onClick={onReplayTransition}
              className="inline-flex items-center gap-1.5 text-xs text-[#E4B352] hover:underline cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
              Replay on Air
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {TRANSITION_OPTIONS.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => {
                  patch({ transition: tr.id });
                  onReplayTransition();
                }}
                className={`px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTheme.transition === tr.id
                    ? 'bg-[#D99B26] text-[#0B0D11] border-[#D99B26] font-semibold'
                    : 'bg-[#13161C] border-white/8 text-slate-300 hover:text-white'
                }`}
              >
                {tr.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-1">
            <span className="text-xs text-slate-400 w-24">Speed</span>
            <input
              type="range"
              min={100}
              max={1500}
              step={20}
              value={activeTheme.transitionMs}
              onChange={(e) => patch({ transitionMs: Number(e.target.value) })}
              className="flex-1 accent-[#D99B26]"
            />
            <span className="font-mono text-xs tabular-nums text-slate-200 w-14 text-right">
              {activeTheme.transitionMs}ms
            </span>
          </div>
        </div>
      </div>

      {/* Section 4: Typography, Color & Scrim Contrast */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-white/8 pt-6 pb-4">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Typography</h3>
          <div className="grid grid-cols-3 gap-2">
            {FONT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => patch({ fontFamily: f.id })}
                className={`px-3 py-2 rounded-md border text-xs transition-colors cursor-pointer ${f.sample} ${
                  activeTheme.fontFamily === f.id
                    ? 'bg-white/12 border-[#D99B26] text-white font-semibold'
                    : 'bg-[#13161C] border-white/8 text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Font Size</span>
              <input
                type="range"
                min={20}
                max={72}
                value={activeTheme.fontSize}
                onChange={(e) => patch({ fontSize: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">{activeTheme.fontSize}px</span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Line Height</span>
              <input
                type="range"
                min={1.1}
                max={2.0}
                step={0.02}
                value={activeTheme.lineHeight}
                onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">{activeTheme.lineHeight.toFixed(2)}</span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Tracking</span>
              <input
                type="range"
                min={-0.02}
                max={0.12}
                step={0.005}
                value={activeTheme.letterSpacing}
                onChange={(e) => patch({ letterSpacing: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">{activeTheme.letterSpacing.toFixed(3)}</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1 bg-[#13161C] p-1 rounded-md border border-white/8">
              {([
                { id: 'left', icon: AlignLeft },
                { id: 'center', icon: AlignCenter },
                { id: 'right', icon: AlignRight },
              ] as const).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patch({ textAlign: id })}
                  className={`p-1.5 rounded cursor-pointer ${
                    activeTheme.textAlign === id ? 'bg-[#262C38] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  aria-label={`Align ${id}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={activeTheme.showVerseNumbers}
                onChange={(e) => patch({ showVerseNumbers: e.target.checked })}
                className="accent-[#D99B26]"
              />
              Verse Numbers
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={activeTheme.showTranslation}
                onChange={(e) => patch({ showTranslation: e.target.checked })}
                className="accent-[#D99B26]"
              />
              Translation Label
            </label>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Colors, Scrim &amp; Glass Panel</h3>
          <div className="grid grid-cols-3 gap-3">
            <label className="bg-[#13161C] border border-white/8 rounded-md p-2.5 flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-300">Text</span>
              <input
                type="color"
                value={activeTheme.textColor}
                onChange={(e) => patch({ textColor: e.target.value })}
                className="w-6 h-6 bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="bg-[#13161C] border border-white/8 rounded-md p-2.5 flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-300">Accent</span>
              <input
                type="color"
                value={activeTheme.accentColor}
                onChange={(e) => patch({ accentColor: e.target.value })}
                className="w-6 h-6 bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="bg-[#13161C] border border-white/8 rounded-md p-2.5 flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-300">Panel</span>
              <input
                type="color"
                value={activeTheme.panelColor}
                onChange={(e) => patch({ panelColor: e.target.value })}
                className="w-6 h-6 bg-transparent border-0 cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Scrim Darkness</span>
              <input
                type="range"
                min={0}
                max={0.92}
                step={0.02}
                value={activeTheme.scrimOpacity}
                onChange={(e) => patch({ scrimOpacity: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">
                {Math.round(activeTheme.scrimOpacity * 100)}%
              </span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Panel Opacity</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={activeTheme.panelOpacity}
                onChange={(e) => patch({ panelOpacity: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">
                {Math.round(activeTheme.panelOpacity * 100)}%
              </span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Backdrop Blur</span>
              <input
                type="range"
                min={0}
                max={28}
                value={activeTheme.backdropBlur}
                onChange={(e) => patch({ backdropBlur: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">{activeTheme.backdropBlur}px</span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Text Shadow</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeTheme.shadowStrength}
                onChange={(e) => patch({ shadowStrength: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">
                {Math.round(activeTheme.shadowStrength * 100)}%
              </span>
            </label>
            <label className="flex items-center gap-3 text-xs">
              <span className="text-slate-400 w-28">Corner Radius</span>
              <input
                type="range"
                min={0}
                max={32}
                value={activeTheme.borderRadius}
                onChange={(e) => patch({ borderRadius: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono tabular-nums text-slate-200 w-12 text-right">{activeTheme.borderRadius}px</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
