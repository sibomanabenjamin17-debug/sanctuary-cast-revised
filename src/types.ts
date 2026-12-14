export type OverlayLayout =
  | 'fullscreen'
  | 'lower-third'
  | 'upper-ribbon'
  | 'side-card'
  | 'dual-split';

export type LowerThirdStyle =
  | 'broadcast-bar'
  | 'cinema-scrim'
  | 'floating-glass'
  | 'minimal-subtitle';

export type PreacherPhotoShape = 'circle' | 'rounded' | 'square';

export type PreacherCardStyle =
  | 'broadcast-plate'
  | 'glass-ribbon'
  | 'editorial-gold'
  | 'minimal-nameplate';

export type LogoBugPosition =
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left';

export type OverlayTransition =
  | 'crossfade'
  | 'rise'
  | 'blur'
  | 'slide'
  | 'scale'
  | 'word-reveal'
  | 'cut';

export type FontFamilyChoice = 'serif' | 'sans' | 'mono';
export type TextAlignChoice = 'left' | 'center' | 'right';
export type ContentKind =
  | 'verse'
  | 'point'
  | 'quote'
  | 'lower-third'
  | 'social'
  | 'announcement'
  | 'empty';

export type CueKind =
  | 'verse'
  | 'point'
  | 'quote'
  | 'lower-third'
  | 'camera'
  | 'announcement'
  | 'note';

export type SocialPlatform =
  | 'youtube'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'prayer'
  | 'congregation';

export type SocialStatus = 'pending' | 'approved' | 'shown' | 'dismissed';
export type SermonStatus = 'draft' | 'ready' | 'archived';

export type AutomationTriggerType =
  | 'scene-change'
  | 'verse-live'
  | 'auto-clear'
  | 'loop-cues';

export type AutomationActionType =
  | 'set-layout'
  | 'clear-overlay'
  | 'obs-source-show'
  | 'obs-source-hide'
  | 'obs-scene-switch'
  | 'advance-cue';

export type StudioTab =
  | 'scripture'
  | 'songs'
  | 'preacher'
  | 'sermons'
  | 'themes'
  | 'studio-templates'
  | 'social'
  | 'automation'
  | 'stage'
  | 'remote';

export type LiveLayerKey = 'scripture' | 'songs' | 'preacher' | 'other';

export interface LiveLayerState {
  slide: SlidePayload;
  visible: boolean;
  updatedAt: number;
}

export interface LiveLayerTransform {
  x: number; // 1920x1080 reference px offset (-900..900)
  y: number; // 1920x1080 reference px offset (-500..500)
  scale: number; // multiplier (0.45..1.45), default 1
  zIndex?: number; // stacking priority
}

export type LayerTransformMap = Partial<Record<LiveLayerKey, LiveLayerTransform>>;

export type LiveLayersMap = Partial<Record<LiveLayerKey, LiveLayerState>>;

export type SectionThemeTarget = 'scripture' | 'songs' | 'preacher' | 'all';

export type SectionThemeMap = Partial<Record<'scripture' | 'songs' | 'preacher', OverlayTheme>>;

export type CustomBgPattern = 'none' | 'rays' | 'bokeh' | 'grid' | 'arch' | 'bars';

export interface CustomBackground {
  id: string;
  name: string;
  mode: 'gradient' | 'image' | 'solid';
  gradientType: 'linear' | 'radial' | 'conic';
  angle: number;
  colorA: string;
  colorB: string;
  colorC: string;
  useThirdColor: boolean;
  pattern: CustomBgPattern;
  patternOpacity: number; // 0..0.6
  vignette: number; // 0..0.85
  animated: boolean;
  imageUrl: string;
  imageBlur: number; // 0..24 px
  imageBrightness: number; // 0.3..1.3
  createdAt: number;
}

export interface SectionTemplate {
  id: string;
  name: string;
  target: SectionThemeTarget;
  theme: OverlayTheme;
  isStarter?: boolean;
  createdAt: number;
}

export interface BibleVerse {
  book: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleTranslation {
  id: string;
  code: string;
  name: string;
  language: string;
  format: string;
  isBundled?: boolean;
  verseCount: number;
  books: Record<string, Record<number, Record<number, string>>>;
  importedAt?: number;
}

export interface SongSection {
  id: string;
  label: string; // e.g., "Verse 1", "Chorus", "Bridge"
  lines: string; // Multi-line stanza text
}

export interface WorshipSong {
  id: string;
  title: string;
  artist: string;
  key?: string;
  language?: string;
  source?: string; // e.g., "Public Domain", "Online · LRCLIB", "Manual", "Imported"
  isBundled?: boolean;
  sections: SongSection[];
  savedAt: number;
}

export interface BackgroundTemplate {
  id: string;
  name: string;
  category: 'photo' | 'motion' | 'key' | 'custom';
  imageUrl?: string;
  gradientCss: string;
  patternCss?: string;
  vignetteOpacity?: number;
  imageBlur?: number;
  imageBrightness?: number;
  motionClass?: string;
  description: string;
  isCustom?: boolean;
}

export interface OverlayTheme {
  id: string;
  name: string;
  isPreset?: boolean;
  layout: OverlayLayout;
  transition: OverlayTransition;
  transitionMs: number;
  backgroundId: string;
  customBgUrl: string;
  fontFamily: FontFamilyChoice;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  textAlign: TextAlignChoice;
  textColor: string;
  accentColor: string;
  panelColor: string;
  panelOpacity: number;
  backdropBlur: number;
  scrimOpacity: number;
  shadowStrength: number;
  borderRadius: number;
  showVerseNumbers: boolean;
  showTranslation: boolean;
  transparentBg: boolean;
  chromaKey: boolean;
  lowerThirdStyle?: LowerThirdStyle;
  lowerThirdMargin?: number;
  lowerThirdShowDual?: boolean;
  customBgCss?: string;
  customBgPattern?: string;
  customBgBlur?: number;
  customBgBrightness?: number;
  customBgVignette?: number;
}

export interface PreacherProfile {
  id: string;
  name: string;
  title: string;
  sermonHeading: string;
  scriptureRef: string;
  photoUrl: string;
  photoShape: PreacherPhotoShape;
  photoPosition: 'top' | 'center' | 'bottom';
  cardStyle: PreacherCardStyle;
  align: 'left' | 'center' | 'right';
  showChurchTag: boolean;
  savedAt: number;
}

export interface SlidePayload {
  id: string;
  kind: ContentKind;
  title: string; // e.g., "John 3:16" or Speaker Name or Main Point
  body: string; // Verse text or body copy (for preacher lower-third: preacher title/role)
  subtitle: string; // e.g., "KJV · King James Version" or Platform handle or scripture ref
  verseNumber?: number;
  translationCode?: string;
  secondaryBody?: string; // Used in Dual-Translation Split mode
  secondaryLabel?: string;
  platform?: SocialPlatform;
  obsScene?: string;
  cameraId?: string;
  // Optional Preacher Lower Third fields
  avatarUrl?: string;
  avatarShape?: PreacherPhotoShape;
  avatarPosition?: 'top' | 'center' | 'bottom';
  sermonHeading?: string;
  preacherStyle?: PreacherCardStyle;
  preacherAlign?: 'left' | 'center' | 'right';
  showChurchTag?: boolean;
}

export interface SermonCue {
  id: string;
  kind: CueKind;
  title: string;
  body: string;
  subtitle: string;
  obsScene: string;
  cameraId: string;
  avatarUrl?: string;
  avatarShape?: PreacherPhotoShape;
  avatarPosition?: 'top' | 'center' | 'bottom';
  sermonHeading?: string;
  preacherStyle?: PreacherCardStyle;
  preacherAlign?: 'left' | 'center' | 'right';
  showChurchTag?: boolean;
}

export interface Sermon {
  id: string;
  title: string;
  speaker: string;
  series: string;
  serviceDate: string;
  keyPassage: string;
  status: SermonStatus;
  obsScene: string;
  notes: string;
  cues: SermonCue[];
  updatedAtMs?: number;
}

export interface SocialItem {
  id: string;
  platform: SocialPlatform;
  author: string;
  handle: string;
  message: string;
  status: SocialStatus;
  starred: boolean;
  createdAtMs?: number;
}

export interface AutomationRule {
  id: string;
  name: string;
  triggerType: AutomationTriggerType;
  triggerValue: string;
  actionType: AutomationActionType;
  actionValue: string;
  delaySeconds: number;
  enabled: boolean;
}

export interface CameraSource {
  id: string;
  number: number;
  name: string;
  angle: string;
  obsScene: string;
  accentTone: string;
  deviceId?: string;
  transitionMs?: number;
  transitionType?: string;
}

export interface StageConfig {
  showClock: boolean;
  clock24h: boolean;
  showNextSlide: boolean;
  showTimer: boolean;
  fontScale: number; // 75..140 percentage
  accentTone: 'gold' | 'white' | 'emerald' | 'sky';
  layoutMode: 'split' | 'stacked' | 'current-only';
  blackoutText: string;
  holdSubtitle: string;
  stagePadding: number; // 24..96 px horizontal canvas padding
  // Custom Church Logo settings (synced live to OBS Browser Source & Hold screen)
  churchLogoUrl?: string;
  holdLogoSize?: number; // 96..320 px on 1920x1080 canvas
  showLogoBug?: boolean;
  logoBugPosition?: LogoBugPosition;
  logoBugSize?: number; // 48..180 px on 1920x1080 canvas
  logoBugOpacity?: number; // 0.2..1.0
  showLogoOnBlackout?: boolean;
}

export interface BroadcastState {
  program: SlidePayload;
  theme: OverlayTheme;
  isLiveVisible: boolean;
  isBlackout: boolean;
  isHoldLogo: boolean;
  churchName: string;
  activeCameraId: string;
  activeSceneName: string;
  customVideoUrl: string;
  kenBurns: boolean;
  autoClearRemainingSec: number | null;
  revision: number;
  updatedAt: number;
  // Stage / Confidence Monitor fields (synced in real time over WebSocket relay)
  nextSlide?: SlidePayload | null;
  stageMessage?: string;
  stageTimerTargetAt?: number | null;
  stageTimerPausedSec?: number | null;
  stageConfig?: StageConfig;
  // Simultaneous multi-layer live output & per-section custom themes/backgrounds
  liveLayers?: LiveLayersMap;
  layerTransforms?: LayerTransformMap;
  sectionThemes?: SectionThemeMap;
  customBackgrounds?: BackgroundTemplate[];
}

export interface RoomPresence {
  studios: number;
  overlays: number;
  remotes: number;
  viewers: number;
}

export interface ObsConnectionInfo {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  url: string;
  errorMessage: string;
  scenes: string[];
  currentScene: string;
  sceneItems: Array<{ id: number; sourceName: string; enabled: boolean }>;
  isStreaming: boolean;
  isRecording: boolean;
  version: string;
}

// Validation limits synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^([0-9]{4}-[0-9]{2}-[0-9]{2})?$/,
  ROOM_CODE_PATTERN: /^[A-Z0-9]{4,16}$/,
  PIN_PATTERN: /^[0-9]{4,12}$/,
  DISPLAY_NAME_MAX: 100,
  CHURCH_NAME_MAX: 140,
  EMAIL_MAX: 254,
  OBS_URL_MAX: 200,
  SERMON_TITLE_MAX: 180,
  SPEAKER_MAX: 120,
  SERIES_MAX: 120,
  KEY_PASSAGE_MAX: 120,
  SCENE_MAX: 120,
  NOTES_MAX: 12000,
  CUES_MAX: 80,
  CUE_TITLE_MAX: 180,
  CUE_BODY_MAX: 2400,
  CUE_SUBTITLE_MAX: 180,
  THEME_NAME_MAX: 80,
  BG_ID_MAX: 80,
  CUSTOM_BG_MAX: 500,
  COLOR_MAX: 32,
  AUTHOR_MAX: 80,
  HANDLE_MAX: 80,
  MESSAGE_MAX: 600,
  RULE_NAME_MAX: 100,
  RULE_VAL_MAX: 120,
} as const;

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}
