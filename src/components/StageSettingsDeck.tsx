import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  ImageUp,
  Link2,
  MessageSquare,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Save,
  Send,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BroadcastState,
  LogoBugPosition,
  LowerThirdStyle,
  OverlayLayout,
  OverlayTheme,
  StageConfig,
} from '../types';
import { isSafeImageUrl, processLogoImage } from '../lib/imageUtils';
import { StageOutputView } from './StageOutputView';

interface StageSettingsDeckProps {
  broadcastState: BroadcastState;
  stageUrl: string;
  overlayUrl: string;
  dockUrl: string;
  churchName: string;
  stageConfig: StageConfig;
  stageMessage: string;
  timerTargetAt: number | null;
  timerPausedSec: number | null;
  activeTheme: OverlayTheme;
  autoLive: boolean;
  showSafeGuides: boolean;
  onSaveChurchName: (name: string) => Promise<void>;
  onChangeStageConfig: (next: StageConfig) => void;
  onSendStageMessage: (msg: string) => void;
  onStartTimer: (minutes: number) => void;
  onToggleTimerPause: () => void;
  onClearTimer: () => void;
  onChangeTheme: (next: OverlayTheme) => void;
  onToggleAutoLive: (v: boolean) => void;
  onToggleSafeGuides: (v: boolean) => void;
  onOpenInlinePreview: (mode: 'stage' | 'overlay' | 'dock') => void;
  onResetStageDefaults: () => void;
  onShowToast: (msg: string) => void;
}

const PRESET_ALERTS = [
  '5 minutes remaining',
  '2 minutes — wrap up',
  'Time is up',
  'Transition to worship',
  'Welcome online viewers',
  'Communion next',
];

const QUICK_TIMERS = [5, 10, 15, 20, 30, 45];

const STAGE_LAYOUTS: Array<{ id: StageConfig['layoutMode']; label: string; hint: string }> = [
  { id: 'stacked', label: 'Stacked', hint: 'Current top · Next bottom' },
  { id: 'split', label: 'Side by Side', hint: 'Current left · Next right' },
  { id: 'current-only', label: 'Current Only', hint: 'Maximum readable size' },
];

const TONE_OPTIONS: Array<{ id: StageConfig['accentTone']; label: string; swatch: string }> = [
  { id: 'gold', label: 'Amber Gold', swatch: '#E4B352' },
  { id: 'white', label: 'Pure White', swatch: '#F8FAFC' },
  { id: 'emerald', label: 'Emerald', swatch: '#34D399' },
  { id: 'sky', label: 'Broadcast Sky', swatch: '#38BDF8' },
];

const AUDIENCE_LAYOUTS: Array<{ id: OverlayLayout; label: string }> = [
  { id: 'fullscreen', label: 'Full Screen' },
  { id: 'lower-third', label: 'Lower Third' },
  { id: 'upper-ribbon', label: 'Upper Ribbon' },
  { id: 'side-card', label: 'Side Pillar' },
  { id: 'dual-split', label: 'Dual Split' },
];

const LT_STYLES: Array<{ id: LowerThirdStyle; label: string }> = [
  { id: 'broadcast-bar', label: 'Broadcast Bar' },
  { id: 'cinema-scrim', label: 'Cinema Scrim' },
  { id: 'floating-glass', label: 'Floating Glass' },
  { id: 'minimal-subtitle', label: 'Minimal Subtitle' },
];

export function StageSettingsDeck({
  broadcastState,
  stageUrl,
  overlayUrl,
  dockUrl,
  churchName,
  stageConfig,
  stageMessage,
  timerTargetAt,
  timerPausedSec,
  activeTheme,
  autoLive,
  showSafeGuides,
  onSaveChurchName,
  onChangeStageConfig,
  onSendStageMessage,
  onStartTimer,
  onToggleTimerPause,
  onClearTimer,
  onChangeTheme,
  onToggleAutoLive,
  onToggleSafeGuides,
  onOpenInlinePreview,
  onResetStageDefaults,
  onShowToast,
}: StageSettingsDeckProps) {
  const [nameDraft, setNameDraft] = useState(churchName);
  const [msgDraft, setMsgDraft] = useState(stageMessage);
  const [customMin, setCustomMin] = useState(30);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [savingName, setSavingName] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [logoDragging, setLogoDragging] = useState(false);
  const [showLogoUrlBox, setShowLogoUrlBox] = useState(false);
  const [logoUrlDraft, setLogoUrlDraft] = useState('');
  const logoInputRef = useRef<HTMLInputElement>(null);

  const patchStage = (partial: Partial<StageConfig>) => {
    onChangeStageConfig({ ...stageConfig, ...partial });
  };

  const handleLogoFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setLogoBusy(true);
    setLogoError('');
    try {
      const processed = await processLogoImage(file, 480);
      patchStage({ churchLogoUrl: processed });
      onShowToast(`Custom church logo imported (${Math.round(processed.length / 1024)} KB)`);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not import logo image.');
    } finally {
      setLogoBusy(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleApplyLogoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = logoUrlDraft.trim();
    if (!cleaned) return;
    if (!isSafeImageUrl(cleaned)) {
      setLogoError('Please enter a valid https:// logo image URL.');
      return;
    }
    patchStage({ churchLogoUrl: cleaned });
    setLogoUrlDraft('');
    setLogoError('');
    setShowLogoUrlBox(false);
    onShowToast('Custom church logo URL applied');
  };

  const activeLogoUrl = isSafeImageUrl(stageConfig.churchLogoUrl)
    ? stageConfig.churchLogoUrl!.trim()
    : '';

  const copyLink = async (key: string, url: string, label: string) => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedKey(key);
    onShowToast(`${label} URL copied`);
    window.setTimeout(() => setCopiedKey(''), 1800);
  };

  const timerActive = Boolean(timerTargetAt && timerTargetAt > 0);
  const timerExists = timerActive || typeof timerPausedSec === 'number';

  return (
    <div className="h-full overflow-y-auto bg-[#0B0D11] p-5 space-y-6">
      {/* Top Row: Live Stage Confidence Monitor Preview + Direct Links */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#D99B26]" />
              <h2 className="text-sm font-semibold text-white">
                Stage Confidence Display
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyLink('stage', stageUrl, 'Stage Display')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-white/12 text-[11px] font-medium text-slate-200 hover:bg-white/6 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'stage' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'stage' ? 'Copied' : 'Copy Stage URL'}
              </button>
              <button
                type="button"
                onClick={() => onOpenInlinePreview('stage')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D99B26] text-[#0B0D11] text-[11px] font-semibold hover:bg-[#EAB308] cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3 h-3" />
                Full Preview
              </button>
            </div>
          </div>

          <div className="aspect-video w-full rounded-lg overflow-hidden border border-white/15 bg-black">
            <StageOutputView
              roomCode=""
              initialState={broadcastState}
              embeddedPreview
            />
          </div>

          <p className="text-[11px] text-slate-400">
            Open the Stage Display URL on the rear-wall TV, iPad, or second projector for the pastor &amp; worship band. Private alerts and timers never appear on the OBS live stream.
          </p>
        </div>

        {/* Private Pastor / Band Stage Alert & Countdown Timer */}
        <div className="xl:col-span-6 space-y-4">
          {/* Stage Alert Card */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <MessageSquare className="w-3.5 h-3.5 text-[#D99B26]" />
                Send Stage Alert (Pastor / Band Only)
              </div>
              {stageMessage && (
                <button
                  type="button"
                  onClick={() => {
                    setMsgDraft('');
                    onSendStageMessage('');
                    onShowToast('Stage alert cleared');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Clear Live Alert
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSendStageMessage(msgDraft.trim());
                if (msgDraft.trim()) onShowToast('Alert sent to Stage Display');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={140}
                value={msgDraft}
                onChange={(e) => setMsgDraft(e.target.value)}
                placeholder="Type a private message for the stage screen..."
                className="flex-1 min-w-0 bg-[#0E1116] border border-white/12 rounded-md px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Send
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_ALERTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setMsgDraft(preset);
                    onSendStageMessage(preset);
                    onShowToast(`Stage alert: "${preset}"`);
                  }}
                  className={`px-2 py-1 rounded border text-[11px] transition-colors cursor-pointer ${
                    stageMessage === preset
                      ? 'bg-[#D99B26]/20 border-[#D99B26] text-[#F5CB70]'
                      : 'bg-[#1A1E26] border-white/8 text-slate-300 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Sermon / Service Countdown Timer */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Timer className="w-3.5 h-3.5 text-[#D99B26]" />
                Stage Sermon Countdown Timer
              </div>
              {timerExists && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleTimerPause}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/16 text-[11px] text-white cursor-pointer"
                  >
                    {timerActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {timerActive ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={onClearTimer}
                    className="px-2 py-1 rounded text-[11px] text-slate-400 hover:text-red-300 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_TIMERS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => {
                    onStartTimer(min);
                    onShowToast(`Stage timer started: ${min}:00`);
                  }}
                  className="px-2.5 py-1 rounded-md border border-white/10 bg-[#1A1E26] text-xs font-mono tabular-nums text-slate-200 hover:border-[#D99B26]/60 hover:text-white cursor-pointer"
                >
                  {min}m
                </button>
              ))}
              <div className="flex items-center gap-1 ml-auto">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMin}
                  onChange={(e) => setCustomMin(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                  className="w-16 bg-[#0E1116] border border-white/12 rounded px-2 py-1 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#D99B26]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onStartTimer(customMin);
                    onShowToast(`Stage timer started: ${customMin}:00`);
                  }}
                  className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/16 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  Start
                </button>
              </div>
            </div>
          </div>

          {/* All Output Links Reference */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-3.5 space-y-2 text-xs">
            <div className="font-semibold text-white">Broadcast &amp; Stage Output URLs</div>
            {[
              { key: 'stage2', label: 'Stage Display', url: stageUrl, mode: 'stage' as const },
              { key: 'obs', label: 'OBS Audience Source', url: overlayUrl, mode: 'overlay' as const },
              { key: 'dock', label: 'OBS Control Dock', url: dockUrl, mode: 'dock' as const },
            ].map((item) => (
              <div key={item.key} className="flex items-center gap-2">
                <span className="w-36 shrink-0 text-[11px] text-slate-400 truncate">{item.label}</span>
                <input
                  type="text"
                  readOnly
                  value={item.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-[#0E1116] border border-white/8 rounded px-2 py-1 font-mono text-[10px] text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => void copyLink(item.key, item.url, item.label)}
                  className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer shrink-0"
                  title={`Copy ${item.label}`}
                >
                  {copiedKey === item.key ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInlinePreview(item.mode)}
                  className="p-1.5 rounded bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer shrink-0"
                  title={`Preview ${item.label}`}
                >
                  <Eye className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Stage Identity / Blackout Settings + Stage Confidence Monitor Appearance + Audience Stage Defaults */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 border-t border-white/8 pt-5">
        {/* Column 1: Identity, Blackout Wordmark & Audience Stage Settings */}
        <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Audience Stage &amp; Identity</h3>
              <p className="text-xs text-slate-400">
                Controls the live OBS canvas, Blackout wordmark, and Logo Hold screen.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetStageDefaults}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
              title="Reset stage layout & display settings to defaults (keeps offline Bibles & songs)"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = nameDraft.trim() || 'Nyakisi RGC';
              setSavingName(true);
              try {
                await onSaveChurchName(clean);
              } finally {
                setSavingName(false);
              }
            }}
            className="space-y-1.5"
          >
            <label className="block text-[11px] text-slate-400">Church / Ministry Name</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={140}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 bg-[#0E1116] border border-white/12 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
              />
              <button
                type="submit"
                disabled={savingName}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3 h-3" />
                Save
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Blackout Screen Word</label>
              <input
                type="text"
                maxLength={60}
                value={stageConfig.blackoutText}
                onChange={(e) => patchStage({ blackoutText: e.target.value })}
                placeholder="NYAKISI RGC"
                className="w-full bg-[#0E1116] border border-white/12 rounded-md px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-white focus:outline-none focus:border-[#D99B26]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Logo Hold Subtitle</label>
              <input
                type="text"
                maxLength={60}
                value={stageConfig.holdSubtitle}
                onChange={(e) => patchStage({ holdSubtitle: e.target.value })}
                placeholder="WORSHIP GATHERING"
                className="w-full bg-[#0E1116] border border-white/12 rounded-md px-2.5 py-1.5 text-xs uppercase tracking-wide text-white focus:outline-none focus:border-[#D99B26]"
              />
            </div>
          </div>

          {/* Custom Church Logo Uploader & On-Air Bug Controls */}
          <div className="rounded-lg border border-white/10 bg-[#0E1116] p-3.5 space-y-3">
            <div className="flex items-start gap-3.5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setLogoDragging(true);
                }}
                onDragLeave={() => setLogoDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setLogoDragging(false);
                  void handleLogoFiles(e.dataTransfer.files);
                }}
                onClick={() => logoInputRef.current?.click()}
                className={`w-20 h-20 rounded-lg shrink-0 flex items-center justify-center p-2 overflow-hidden border cursor-pointer transition-colors ${
                  logoDragging
                    ? 'border-[#D99B26] bg-[#D99B26]/15'
                    : activeLogoUrl
                      ? 'border-[#D99B26]/60 alpha-checkerboard'
                      : 'border-dashed border-white/20 hover:border-[#D99B26]/60 bg-[#141820]'
                }`}
                title="Click or drop your church logo (PNG, WebP, SVG, JPG)"
              >
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/gif,image/svg+xml,.svg"
                  onChange={(e) => void handleLogoFiles(e.target.files)}
                  className="hidden"
                />
                {activeLogoUrl ? (
                  <img
                    src={activeLogoUrl}
                    alt={churchName || 'Custom church logo'}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center text-center text-slate-400">
                    <ImageUp className="w-5 h-5 text-[#D99B26] mb-1" />
                    <span className="text-[9px] leading-tight">Drop Logo</span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div>
                  <div className="text-xs font-semibold text-white">Custom Church Logo</div>
                  <p className="text-[11px] text-slate-400">
                    Import your own PNG, WebP, SVG, or JPG (transparent background preserved). Used on the Logo Hold screen, optional live stream corner watermark, and Preacher Lower Third.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={logoBusy}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <ImageUp className="w-3 h-3" />
                    {logoBusy ? 'Importing...' : activeLogoUrl ? 'Replace Logo' : 'Import Logo Image'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLogoUrlBox((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-[#161A22] text-[11px] text-slate-200 hover:text-white cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    Logo URL
                  </button>
                  {activeLogoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        patchStage({ churchLogoUrl: '', showLogoBug: false, showLogoOnBlackout: false });
                        onShowToast('Removed custom logo (restored default emblem)');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  )}
                </div>

                {showLogoUrlBox && (
                  <form onSubmit={handleApplyLogoUrl} className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={logoUrlDraft}
                      onChange={(e) => setLogoUrlDraft(e.target.value)}
                      placeholder="https://example.com/nyakisi-logo.png"
                      className="flex-1 min-w-0 bg-[#141820] border border-white/12 rounded px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-white/12 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}

                {logoError && <p className="text-[11px] text-red-400">{logoError}</p>}
              </div>
            </div>

            {activeLogoUrl && (
              <div className="space-y-3 pt-2.5 border-t border-white/8 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-400 shrink-0">Hold Screen Logo Size</span>
                  <input
                    type="range"
                    min={96}
                    max={300}
                    step={8}
                    value={stageConfig.holdLogoSize ?? 176}
                    onChange={(e) => patchStage({ holdLogoSize: Number(e.target.value) })}
                    className="flex-1 accent-[#D99B26]"
                  />
                  <span className="font-mono tabular-nums text-slate-300 w-11 text-right">
                    {stageConfig.holdLogoSize ?? 176}px
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-200">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(stageConfig.showLogoBug)}
                      onChange={(e) => patchStage({ showLogoBug: e.target.checked })}
                      className="accent-[#D99B26]"
                    />
                    Show live corner logo watermark on stream
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(stageConfig.showLogoOnBlackout)}
                      onChange={(e) => patchStage({ showLogoOnBlackout: e.target.checked })}
                      className="accent-[#D99B26]"
                    />
                    Show logo above blackout word
                  </label>
                </div>

                {stageConfig.showLogoBug && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <span className="block text-slate-400">Corner Position</span>
                      <div className="grid grid-cols-2 gap-1">
                        {([
                          { id: 'top-left', label: 'Top L' },
                          { id: 'top-right', label: 'Top R' },
                          { id: 'bottom-left', label: 'Bot L' },
                          { id: 'bottom-right', label: 'Bot R' },
                        ] as Array<{ id: LogoBugPosition; label: string }>).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => patchStage({ logoBugPosition: pos.id })}
                            className={`py-1 rounded border text-[10px] font-medium cursor-pointer ${
                              (stageConfig.logoBugPosition || 'top-right') === pos.id
                                ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                                : 'bg-[#161A22] border-white/10 text-slate-300'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Bug Size</span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {stageConfig.logoBugSize ?? 88}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={48}
                        max={168}
                        step={4}
                        value={stageConfig.logoBugSize ?? 88}
                        onChange={(e) => patchStage({ logoBugSize: Number(e.target.value) })}
                        className="w-full accent-[#D99B26]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Opacity</span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {Math.round((stageConfig.logoBugOpacity ?? 0.85) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={1}
                        step={0.05}
                        value={stageConfig.logoBugOpacity ?? 0.85}
                        onChange={(e) => patchStage({ logoBugOpacity: Number(e.target.value) })}
                        className="w-full accent-[#D99B26]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">Active Audience Layout</span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {AUDIENCE_LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() =>
                    onChangeTheme({
                      ...activeTheme,
                      layout: l.id,
                      transparentBg:
                        l.id === 'lower-third'
                          ? true
                          : activeTheme.backgroundId === 'alpha-transparent',
                    })
                  }
                  className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer truncate ${
                    activeTheme.layout === l.id
                      ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                      : 'bg-[#1A1E26] border-white/8 text-slate-300 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">Lower Third Scripture Style</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {LT_STYLES.map((st) => {
                const active = (activeTheme.lowerThirdStyle || 'broadcast-bar') === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      onChangeTheme({
                        ...activeTheme,
                        layout: 'lower-third',
                        lowerThirdStyle: st.id,
                        transparentBg:
                          activeTheme.layout === 'lower-third' ? activeTheme.transparentBg : true,
                      })
                    }
                    className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer truncate ${
                      active && activeTheme.layout === 'lower-third'
                        ? 'bg-[#D99B26]/20 border-[#D99B26] text-white'
                        : 'bg-[#1A1E26] border-white/8 text-slate-300 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoLive}
                onChange={(e) => onToggleAutoLive(e.target.checked)}
                className="accent-[#DC2626]"
              />
              Auto-Live on verse/song click
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showSafeGuides}
                onChange={(e) => onToggleSafeGuides(e.target.checked)}
                className="accent-[#D99B26]"
              />
              Show 5% / 10% title-safe guides
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeTheme.showVerseNumbers}
                onChange={(e) =>
                  onChangeTheme({ ...activeTheme, showVerseNumbers: e.target.checked })
                }
                className="accent-[#D99B26]"
              />
              Show verse numbers
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeTheme.showTranslation}
                onChange={(e) =>
                  onChangeTheme({ ...activeTheme, showTranslation: e.target.checked })
                }
                className="accent-[#D99B26]"
              />
              Show translation code
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeTheme.lowerThirdShowDual)}
                onChange={(e) =>
                  onChangeTheme({ ...activeTheme, lowerThirdShowDual: e.target.checked })
                }
                className="accent-[#D99B26]"
              />
              Dual translation in Lower 3rd
            </label>
          </div>
        </div>

        {/* Column 2: Confidence Stage Display Layout & Readability */}
        <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Stage Monitor Layout &amp; Readability</h3>
            <p className="text-xs text-slate-400">
              Customize how the rear-wall stage screen displays slides for the pastor and worship team.
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">Monitor Arrangement</span>
            <div className="grid grid-cols-3 gap-2">
              {STAGE_LAYOUTS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patchStage({ layoutMode: m.id })}
                  className={`text-left px-3 py-2 rounded-md border transition-colors cursor-pointer ${
                    stageConfig.layoutMode === m.id
                      ? 'bg-[#D99B26]/16 border-[#D99B26] text-white'
                      : 'bg-[#1A1E26] border-white/8 text-slate-300 hover:border-white/22'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{m.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">Accent Color</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TONE_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => patchStage({ accentTone: t.id })}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
                    stageConfig.accentTone === t.id
                      ? 'bg-white/12 border-[#D99B26] text-white font-semibold'
                      : 'bg-[#1A1E26] border-white/8 text-slate-300 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 w-28 shrink-0">Stage Text Scale</span>
              <input
                type="range"
                min={70}
                max={145}
                step={5}
                value={stageConfig.fontScale}
                onChange={(e) => patchStage({ fontScale: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono text-xs tabular-nums text-slate-200 w-12 text-right">
                {stageConfig.fontScale}%
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 w-28 shrink-0">Screen Margin</span>
              <input
                type="range"
                min={20}
                max={96}
                step={4}
                value={stageConfig.stagePadding}
                onChange={(e) => patchStage({ stagePadding: Number(e.target.value) })}
                className="flex-1 accent-[#D99B26]"
              />
              <span className="font-mono text-xs tabular-nums text-slate-200 w-12 text-right">
                {stageConfig.stagePadding}px
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={stageConfig.showNextSlide}
                onChange={(e) => patchStage({ showNextSlide: e.target.checked })}
                className="accent-[#D99B26]"
              />
              Show Next Up slide
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={stageConfig.showClock}
                onChange={(e) => patchStage({ showClock: e.target.checked })}
                className="accent-[#D99B26]"
              />
              Show live clock
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={stageConfig.clock24h}
                onChange={(e) => patchStage({ clock24h: e.target.checked })}
                className="accent-[#D99B26]"
              />
              24-hour clock
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={stageConfig.showTimer}
                onChange={(e) => patchStage({ showTimer: e.target.checked })}
                className="accent-[#D99B26]"
              />
              Show countdown timer
            </label>
          </div>

          <div className="border-t border-white/8 pt-3 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Shortcuts:</span>{' '}
            <span className="font-mono text-slate-300">Space</span> Take Live ·{' '}
            <span className="font-mono text-slate-300">← / →</span> Step Queue ·{' '}
            <span className="font-mono text-slate-300">C</span> Clear ·{' '}
            <span className="font-mono text-slate-300">B</span> Blackout ({(stageConfig.blackoutText || churchName || 'NYAKISI RGC').toUpperCase()}) ·{' '}
            <span className="font-mono text-slate-300">L</span> Logo ·{' '}
            <span className="font-mono text-slate-300">1–6</span> Cameras
          </div>
        </div>
      </div>
    </div>
  );
}
