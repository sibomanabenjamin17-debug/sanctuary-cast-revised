import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  Camera,
  Check,
  Clock,
  Eye,
  ImageUp,
  Link2,
  Play,
  Plus,
  Trash2,
  UserSquare2,
  X,
} from 'lucide-react';
import {
  makeSafeId,
  type OverlayTheme,
  type PreacherCardStyle,
  type PreacherPhotoShape,
  type PreacherProfile,
  type SermonCue,
  type SlidePayload,
} from '../types';
import { getInitials, isSafeImageUrl, processPortraitImage } from '../lib/imageUtils';
import { OverlayStage } from './OverlayStage';

interface PreacherDeckProps {
  profiles: PreacherProfile[];
  activeTheme: OverlayTheme;
  churchName: string;
  churchLogoUrl?: string;
  activeSlideId: string;
  incomingDraft?: { key: number; profile: PreacherProfile } | null;
  onSaveProfile: (profile: PreacherProfile) => void;
  onDeleteProfile: (id: string) => void;
  onGoLiveLowerThird: (slide: SlidePayload, autoHideSec: number) => void;
  onSendPreview: (slide: SlidePayload) => void;
  onAddCue: (cue: SermonCue) => void;
  onShowToast: (msg: string) => void;
}

const CARD_STYLES: Array<{ id: PreacherCardStyle; label: string; hint: string }> = [
  { id: 'broadcast-plate', label: 'Broadcast Plate', hint: 'Gold title tab + bold nameplate' },
  { id: 'glass-ribbon', label: 'Glass Ribbon', hint: 'Frosted translucent floating card' },
  { id: 'editorial-gold', label: 'Editorial Gold', hint: 'Split portrait & sermon banner' },
  { id: 'minimal-nameplate', label: 'Minimal Scrim', hint: 'Clean text over soft camera fade' },
];

const PHOTO_SHAPES: Array<{ id: PreacherPhotoShape; label: string }> = [
  { id: 'circle', label: 'Circle' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'square', label: 'Square' },
];

const PHOTO_POSITIONS: Array<{ id: 'top' | 'center' | 'bottom'; label: string }> = [
  { id: 'top', label: 'Top (Face)' },
  { id: 'center', label: 'Center' },
  { id: 'bottom', label: 'Bottom' },
];

const AUTO_HIDE_OPTIONS = [
  { sec: 0, label: 'Stay On' },
  { sec: 8, label: '8s' },
  { sec: 12, label: '12s' },
  { sec: 20, label: '20s' },
  { sec: 30, label: '30s' },
];

export const STARTER_PREACHER_PROFILES: PreacherProfile[] = [
  {
    id: 'preacher_senior_default',
    name: 'Senior Pastor',
    title: 'Lead Pastor · Nyakisi RGC',
    sermonHeading: 'Walking in Unshakable Faith',
    scriptureRef: 'Hebrews 11:1–6',
    photoUrl: '',
    photoShape: 'circle',
    photoPosition: 'top',
    cardStyle: 'broadcast-plate',
    align: 'left',
    showChurchTag: true,
    savedAt: 1700000000000,
  },
  {
    id: 'preacher_guest_default',
    name: 'Guest Minister',
    title: 'Visiting Evangelist',
    sermonHeading: 'The Power of Living Hope',
    scriptureRef: '1 Peter 1:3',
    photoUrl: '',
    photoShape: 'rounded',
    photoPosition: 'top',
    cardStyle: 'glass-ribbon',
    align: 'left',
    showChurchTag: true,
    savedAt: 1700000000001,
  },
];

export function buildPreacherSlide(profile: {
  id?: string;
  name: string;
  title: string;
  sermonHeading: string;
  scriptureRef?: string;
  photoUrl: string;
  photoShape: PreacherPhotoShape;
  photoPosition: 'top' | 'center' | 'bottom';
  cardStyle: PreacherCardStyle;
  align: 'left' | 'center' | 'right';
  showChurchTag: boolean;
}): SlidePayload {
  const safeAvatar = isSafeImageUrl(profile.photoUrl) ? profile.photoUrl.trim() : '';
  return {
    id: profile.id ? `preacher_${profile.id}` : makeSafeId('preacher'),
    kind: 'lower-third',
    title: profile.name.trim() || 'Guest Speaker',
    body: profile.title.trim(),
    subtitle: (profile.scriptureRef || '').trim(),
    sermonHeading: profile.sermonHeading.trim(),
    avatarUrl: safeAvatar || undefined,
    avatarShape: profile.photoShape,
    avatarPosition: profile.photoPosition,
    preacherStyle: profile.cardStyle,
    preacherAlign: profile.align,
    showChurchTag: profile.showChurchTag,
  };
}

export function PreacherDeck({
  profiles,
  activeTheme,
  churchName,
  churchLogoUrl,
  activeSlideId,
  onSaveProfile,
  incomingDraft,
  onDeleteProfile,
  onGoLiveLowerThird,
  onSendPreview,
  onAddCue,
  onShowToast,
}: PreacherDeckProps) {
  const initial = profiles[0] || STARTER_PREACHER_PROFILES[0];

  const [editingId, setEditingId] = useState<string>(initial.id);
  const [name, setName] = useState<string>(initial.name);
  const [title, setTitle] = useState<string>(initial.title);
  const [sermonHeading, setSermonHeading] = useState<string>(initial.sermonHeading);
  const [scriptureRef, setScriptureRef] = useState<string>(initial.scriptureRef || '');
  const [photoUrl, setPhotoUrl] = useState<string>(initial.photoUrl || '');
  const [photoUrlInput, setPhotoUrlInput] = useState<string>('');
  const [showUrlBox, setShowUrlBox] = useState<boolean>(false);
  const [photoShape, setPhotoShape] = useState<PreacherPhotoShape>(initial.photoShape || 'circle');
  const [photoPosition, setPhotoPosition] = useState<'top' | 'center' | 'bottom'>(
    initial.photoPosition || 'top',
  );
  const [cardStyle, setCardStyle] = useState<PreacherCardStyle>(
    initial.cardStyle || 'broadcast-plate',
  );
  const [align, setAlign] = useState<'left' | 'center' | 'right'>(initial.align || 'left');
  const [showChurchTag, setShowChurchTag] = useState<boolean>(initial.showChurchTag ?? true);
  const [autoHideSec, setAutoHideSec] = useState<number>(0);
  const [previewOnAlpha, setPreviewOnAlpha] = useState<boolean>(true);
  const [photoBusy, setPhotoBusy] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveSlide = useMemo(
    () =>
      buildPreacherSlide({
        id: editingId,
        name,
        title,
        sermonHeading,
        scriptureRef,
        photoUrl,
        photoShape,
        photoPosition,
        cardStyle,
        align,
        showChurchTag,
      }),
    [
      editingId,
      name,
      title,
      sermonHeading,
      scriptureRef,
      photoUrl,
      photoShape,
      photoPosition,
      cardStyle,
      align,
      showChurchTag,
    ],
  );

  const previewTheme: OverlayTheme = useMemo(
    () => ({
      ...activeTheme,
      layout: 'lower-third',
      transparentBg: previewOnAlpha,
      transition: 'cut',
    }),
    [activeTheme, previewOnAlpha],
  );

  const loadProfileIntoEditor = (p: PreacherProfile) => {
    setEditingId(p.id);
    setName(p.name);
    setTitle(p.title);
    setSermonHeading(p.sermonHeading);
    setScriptureRef(p.scriptureRef || '');
    setPhotoUrl(p.photoUrl || '');
    setPhotoShape(p.photoShape || 'circle');
    setPhotoPosition(p.photoPosition || 'top');
    setCardStyle(p.cardStyle || 'broadcast-plate');
    setAlign(p.align || 'left');
    setShowChurchTag(p.showChurchTag ?? true);
    setPhotoError('');
    setShowUrlBox(false);
  };

  useEffect(() => {
    if (!incomingDraft) return;
    loadProfileIntoEditor(incomingDraft.profile);
  }, [incomingDraft?.key]);

  const handleStartNew = () => {
    setEditingId(makeSafeId('pr'));
    setName('');
    setTitle('');
    setSermonHeading('');
    setScriptureRef('');
    setPhotoUrl('');
    setPhotoShape('circle');
    setPhotoPosition('top');
    setCardStyle('broadcast-plate');
    setAlign('left');
    setShowChurchTag(true);
    setPhotoError('');
    setShowUrlBox(false);
  };

  const handlePhotoFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError('');
    try {
      const processed = await processPortraitImage(file, 360);
      setPhotoUrl(processed);
      onShowToast(`Preacher photo loaded (${Math.round(processed.length / 1024)} KB)`);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = photoUrlInput.trim();
    if (!cleaned) return;
    if (!isSafeImageUrl(cleaned)) {
      setPhotoError('Please enter a valid https:// image link.');
      return;
    }
    setPhotoUrl(cleaned);
    setPhotoUrlInput('');
    setPhotoError('');
    setShowUrlBox(false);
    onShowToast('Preacher photo URL applied');
  };

  const handleSave = () => {
    if (!name.trim()) {
      onShowToast('Enter the preacher name first');
      return;
    }
    const existing = profiles.some((p) => p.id === editingId);
    const id = existing ? editingId : editingId || makeSafeId('pr');
    const profile: PreacherProfile = {
      id,
      name: name.trim(),
      title: title.trim(),
      sermonHeading: sermonHeading.trim(),
      scriptureRef: scriptureRef.trim(),
      photoUrl: isSafeImageUrl(photoUrl) ? photoUrl.trim() : '',
      photoShape,
      photoPosition,
      cardStyle,
      align,
      showChurchTag,
      savedAt: Date.now(),
    };
    onSaveProfile(profile);
    setEditingId(id);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1600);
    onShowToast(`Saved speaker "${profile.name}"`);
  };

  const handleQueue = () => {
    if (!name.trim() && !sermonHeading.trim()) {
      onShowToast('Enter a preacher name or sermon heading');
      return;
    }
    const cue: SermonCue = {
      id: makeSafeId('cue_pr'),
      kind: 'lower-third',
      title: name.trim() || 'Guest Speaker',
      body: title.trim(),
      subtitle: scriptureRef.trim(),
      obsScene: '',
      cameraId: '',
      avatarUrl: isSafeImageUrl(photoUrl) ? photoUrl.trim() : undefined,
      avatarShape: photoShape,
      avatarPosition: photoPosition,
      sermonHeading: sermonHeading.trim(),
      preacherStyle: cardStyle,
      preacherAlign: align,
      showChurchTag,
    };
    onAddCue(cue);
    onShowToast(`Queued preacher lower third: ${cue.title}`);
  };

  const safePhoto = isSafeImageUrl(photoUrl) ? photoUrl : '';
  const objPosClass =
    photoPosition === 'top'
      ? 'object-top'
      : photoPosition === 'bottom'
        ? 'object-bottom'
        : 'object-center';
  const shapeRadiusClass =
    photoShape === 'circle'
      ? 'rounded-full'
      : photoShape === 'rounded'
        ? 'rounded-xl'
        : 'rounded-sm';

  return (
    <div className="h-full overflow-y-auto bg-[#0B0D11] p-5 space-y-5">
      {/* Header Row + Instant Broadcast Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <UserSquare2 className="w-4 h-4 text-[#D99B26]" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              Preacher Lower Third Studio
            </h2>
            <p className="text-xs text-slate-400">
              Show preacher portrait, name, title &amp; sermon heading over live OBS camera footage.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSendPreview(liveSlide)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 bg-[#161A22] text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
            Send to Preview
          </button>
          <button
            type="button"
            onClick={handleQueue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 bg-[#161A22] text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#E4B352]" />
            Add to Queue
          </button>
          <button
            type="button"
            onClick={() => onGoLiveLowerThird(liveSlide, autoHideSec)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#DC2626] hover:bg-red-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Go Live (Lower 3rd){autoHideSec > 0 ? ` · ${autoHideSec}s` : ''}
          </button>
        </div>
      </div>

      {/* Main 12-Col Builder Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 7 cols: Live Lower-Third Preview + Details Form */}
        <div className="xl:col-span-7 space-y-4">
          {/* Live Embedded 1920x1080 Broadcast Preview */}
          <div className="rounded-lg border border-white/10 bg-[#101319] overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/8 flex items-center justify-between text-[11px]">
              <span className="font-mono text-slate-400">
                1920×1080 LIVE LOWER THIRD PREVIEW
              </span>
              <div className="inline-flex rounded border border-white/10 overflow-hidden bg-[#161A22]">
                <button
                  type="button"
                  onClick={() => setPreviewOnAlpha(true)}
                  className={`px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                    previewOnAlpha ? 'bg-[#D99B26] text-[#0B0D11] font-semibold' : 'text-slate-300'
                  }`}
                >
                  Camera Key
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOnAlpha(false)}
                  className={`px-2 py-0.5 text-[10px] font-medium border-l border-white/10 cursor-pointer ${
                    !previewOnAlpha ? 'bg-[#D99B26] text-[#0B0D11] font-semibold' : 'text-slate-300'
                  }`}
                >
                  Backdrop
                </button>
              </div>
            </div>
            <div className="relative aspect-[16/7] w-full bg-black overflow-hidden">
              <div className="absolute inset-x-0 bottom-0 aspect-video w-full">
                <OverlayStage
                  slide={liveSlide}
                  theme={previewTheme}
                  isLiveVisible={true}
                  isBlackout={false}
                  isHoldLogo={false}
                  churchName={churchName}
                  churchLogoUrl={churchLogoUrl}
                  kenBurns={false}
                  isPreviewMonitor
                  showAlphaChecker={previewOnAlpha}
                />
              </div>
            </div>
          </div>

          {/* Preacher Photo + Text Fields */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-4">
            {/* Photo Dropzone Row */}
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handlePhotoFile(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`relative w-24 h-24 shrink-0 ${shapeRadiusClass} overflow-hidden border-2 cursor-pointer transition-colors flex items-center justify-center bg-[#0E1116] ${
                  isDragging
                    ? 'border-[#D99B26] bg-[#D99B26]/15'
                    : safePhoto
                      ? 'border-[#D99B26]/70'
                      : 'border-dashed border-white/20 hover:border-[#D99B26]/60'
                }`}
                title="Click or drop preacher portrait photo"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handlePhotoFile(e.target.files)}
                  className="hidden"
                />
                {safePhoto ? (
                  <img
                    src={safePhoto}
                    alt={name || 'Preacher portrait'}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${objPosClass}`}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center px-1">
                    <span className="font-serif font-bold text-xl text-[#E4B352] leading-none">
                      {getInitials(name || 'Preacher')}
                    </span>
                    <span className="text-[9px] text-slate-400 mt-1 inline-flex items-center gap-0.5">
                      <Camera className="w-2.5 h-2.5" />
                      Add Photo
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-white">Preacher Portrait Picture</div>
                  <p className="text-[11px] text-slate-400">
                    Upload JPG, PNG, or WebP (auto-optimized offline for instant OBS relay). Leave blank to show gold initials.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D99B26] text-[#0B0D11] hover:bg-[#EAB308] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <ImageUp className="w-3 h-3" />
                    {photoBusy ? 'Optimizing...' : safePhoto ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUrlBox((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 bg-[#1A1E26] text-[11px] text-slate-200 hover:text-white cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    Image URL
                  </button>
                  {safePhoto && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Remove
                    </button>
                  )}
                </div>

                {showUrlBox && (
                  <form onSubmit={handleApplyUrl} className="flex items-center gap-1.5 pt-0.5">
                    <input
                      type="url"
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      placeholder="https://example.com/pastor-photo.jpg"
                      className="flex-1 min-w-0 bg-[#0E1116] border border-white/12 rounded px-2.5 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-white/12 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}

                {photoError && (
                  <p className="text-[11px] text-red-400">{photoError}</p>
                )}
              </div>
            </div>

            {/* Frame Shape & Face Framing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/8">
              <div className="space-y-1">
                <span className="block text-[11px] text-slate-400">Picture Frame Shape</span>
                <div className="grid grid-cols-3 gap-1">
                  {PHOTO_SHAPES.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setPhotoShape(sh.id)}
                      className={`py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                        photoShape === sh.id
                          ? 'bg-[#D99B26]/20 border-[#D99B26] text-[#F5CB70]'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] text-slate-400">Face Crop Position</span>
                <div className="grid grid-cols-3 gap-1">
                  {PHOTO_POSITIONS.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setPhotoPosition(pos.id)}
                      className={`py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                        photoPosition === pos.id
                          ? 'bg-[#D99B26]/20 border-[#D99B26] text-[#F5CB70]'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Core Preacher Fields: Name, Title, Sermon Heading, Scripture Ref */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/8">
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-300 font-medium">
                  Name of the Preacher
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ps. Samuel Mugisha"
                  className="w-full bg-[#0E1116] border border-white/12 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] text-slate-300 font-medium">
                  Title / Ministry Role
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Senior Pastor · Nyakisi RGC"
                  className="w-full bg-[#0E1116] border border-white/12 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] text-slate-300 font-medium">
                  Sermon Heading / Message Topic
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={sermonHeading}
                  onChange={(e) => setSermonHeading(e.target.value)}
                  placeholder="e.g. Walking in Unshakable Faith"
                  className="w-full bg-[#0E1116] border border-white/12 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="block text-[11px] text-slate-400">
                  Key Scripture Reference (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={scriptureRef}
                  onChange={(e) => setScriptureRef(e.target.value)}
                  placeholder="e.g. Hebrews 11:1–6"
                  className="w-full bg-[#0E1116] border border-white/12 rounded-md px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D99B26]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
              <button
                type="button"
                onClick={handleStartNew}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                + New blank speaker
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1A1E26] border border-[#D99B26]/50 text-xs font-semibold text-[#F5CB70] hover:bg-[#D99B26]/15 cursor-pointer"
              >
                {savedFlash ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                {savedFlash ? 'Saved to Roster' : 'Save Preacher Profile'}
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Style Controls + Auto-Hide + Saved Preachers Roster */}
        <div className="xl:col-span-5 space-y-4">
          {/* Style, Position & Auto-Hide Controls */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-white">Lower Third Style</span>
              <div className="grid grid-cols-2 gap-2">
                {CARD_STYLES.map((st) => {
                  const active = cardStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCardStyle(st.id)}
                      className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#D99B26]/15 border-[#D99B26] text-white'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold">{st.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{st.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/8">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-slate-400">Screen Alignment</span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'left', icon: AlignLeft, label: 'Left' },
                    { id: 'center', icon: AlignCenter, label: 'Center' },
                    { id: 'right', icon: AlignRight, label: 'Right' },
                  ] as const).map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAlign(id)}
                      className={`py-1.5 rounded border inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                        align === id
                          ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="w-3 h-3" />
                  Auto-Hide After Airing
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {AUTO_HIDE_OPTIONS.map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => setAutoHideSec(opt.sec)}
                      className={`py-1.5 rounded border text-[10px] font-mono tabular-nums cursor-pointer transition-colors ${
                        autoHideSec === opt.sec
                          ? 'bg-[#D99B26]/20 border-[#D99B26] text-[#F5CB70] font-semibold'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.sec === 0 ? 'Off' : opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={showChurchTag}
                onChange={(e) => setShowChurchTag(e.target.checked)}
                className="accent-[#D99B26]"
              />
              Show church tag ({churchName || 'Nyakisi RGC'}{churchLogoUrl ? ' + custom logo' : ''})
            </label>
          </div>

          {/* Saved Preachers Roster (Offline) */}
          <div className="rounded-lg border border-white/8 bg-[#13161C] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-white">Saved Preachers Roster</h3>
                <p className="text-[11px] text-slate-400">
                  Stored offline · 1-click live lower third during service
                </p>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {profiles.length} saved
              </span>
            </div>

            {profiles.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No saved preachers yet. Fill in the form and click Save Preacher Profile.
              </p>
            ) : (
              <div className="divide-y divide-white/6 border border-white/8 rounded-md bg-[#0E1116] max-h-[340px] overflow-y-auto">
                {profiles.map((p) => {
                  const isEditing = editingId === p.id;
                  const isOnAir = activeSlideId === `preacher_${p.id}`;
                  const pSafePhoto = isSafeImageUrl(p.photoUrl) ? p.photoUrl : '';
                  const pObjPos =
                    p.photoPosition === 'top'
                      ? 'object-top'
                      : p.photoPosition === 'bottom'
                        ? 'object-bottom'
                        : 'object-center';
                  return (
                    <div
                      key={p.id}
                      onClick={() => loadProfileIntoEditor(p)}
                      className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors ${
                        isEditing ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-white/15 bg-[#161A22] flex items-center justify-center">
                        {pSafePhoto ? (
                          <img
                            src={pSafePhoto}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${pObjPos}`}
                          />
                        ) : (
                          <span className="font-serif text-xs font-bold text-[#E4B352]">
                            {getInitials(p.name)}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {p.name}
                          </span>
                          {isOnAir && (
                            <span className="font-mono text-[10px] font-bold text-red-400">
                              ON AIR
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#E4B352]/90 truncate">
                          {p.title || 'Speaker'}
                        </div>
                        {p.sermonHeading && (
                          <div className="text-[10px] text-slate-400 truncate">
                            {p.sermonHeading}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            loadProfileIntoEditor(p);
                            onGoLiveLowerThird(buildPreacherSlide(p), autoHideSec);
                          }}
                          className="px-2 py-1 rounded bg-[#DC2626] hover:bg-red-500 text-[10px] font-semibold text-white cursor-pointer"
                          title={`Take ${p.name} live`}
                        >
                          Live
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProfile(p.id);
                          }}
                          className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                          title={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
