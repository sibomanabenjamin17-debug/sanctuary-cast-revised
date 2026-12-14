import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Disc,
  Eye,
  EyeOff,
  FileUp,
  Globe,
  ImageUp,
  Layers,
  List,
  Loader2,
  Lock,
  MessageSquare,
  Moon,
  Move,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserSquare2,
  X,
} from 'lucide-react';
import {
  makeSafeId,
  type BibleTranslation,
  type BroadcastState,
  type CustomBackground,
  type LayerTransformMap,
  type LiveLayerKey,
  type LiveLayersMap,
  type LiveLayerTransform,
  type LowerThirdStyle,
  type OverlayLayout,
  type OverlayTheme,
  type OverlayTransition,
  type PreacherCardStyle,
  type PreacherPhotoShape,
  type PreacherProfile,
  type RoomPresence,
  type SectionTemplate,
  type SectionThemeTarget,
  type SermonCue,
  type SlidePayload,
  type SocialItem,
  type WorshipSong,
} from '../types';
import {
  PRESET_THEMES,
  STARTER_SERMONS,
  STARTER_SOCIAL_ITEMS,
} from '../lib/templates';
import {
  buildCompleteBookList,
  findMatchingBookKey,
  mergeTranslationsWithBundled,
} from '../lib/bibleData';
import { cleanVerseText } from '../lib/bibleParser';
import {
  BIBLES_SYNC_KEY,
  HIDDEN_BUNDLED_KEY,
  deleteImportedBible,
  loadHiddenBundledIds,
  loadImportedBibles,
  saveHiddenBundledIds,
  saveImportedBible,
} from '../lib/bibleStore';
import { BUNDLED_SONGS, loadOfflineSongs } from '../lib/songStore';
import {
  CUSTOM_BG_STORAGE_KEY,
  SECTION_TEMPLATES_STORAGE_KEY,
  getAllBackgroundTemplates,
  inferLiveLayer,
  loadCustomBackgrounds,
  loadSectionTemplates,
  saveCustomBackgrounds,
  saveSectionTemplates,
  toBackgroundTemplate,
} from '../lib/customStudioStore';
import {
  getInitials,
  isSafeImageUrl,
  processBackgroundImage,
  processPortraitImage,
} from '../lib/imageUtils';
import { BroadcastRelayClient } from '../lib/broadcastRelay';
import { obsController } from '../lib/obsClient';
import {
  clampLayerTransform,
  LayeredOverlayStage,
  resolveLayerTheme,
} from './LayeredOverlayStage';
import { LayerPositionControls } from './LayerPositionControls';
import { DockBibleImporter } from './DockBibleImporter';
import { buildPreacherSlide, STARTER_PREACHER_PROFILES } from './PreacherDeck';

interface ObsDockViewProps {
  initialRoomCode: string;
  initialPin: string;
  onExitInline?: () => void;
}

type DockTab = 'bible' | 'songs' | 'preacher' | 'queue' | 'social' | 'design' | 'stage';

const LAYOUTS: Array<{ id: OverlayLayout; label: string }> = [
  { id: 'fullscreen', label: 'Full' },
  { id: 'lower-third', label: 'Lower 3rd' },
  { id: 'upper-ribbon', label: 'Ribbon' },
  { id: 'side-card', label: 'Side' },
  { id: 'dual-split', label: 'Dual Split' },
];

const L3_STYLES: Array<{ id: LowerThirdStyle; label: string }> = [
  { id: 'broadcast-bar', label: 'Bar' },
  { id: 'cinema-scrim', label: 'Scrim' },
  { id: 'floating-glass', label: 'Glass' },
  { id: 'minimal-subtitle', label: 'Sub' },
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

function cleanName(n: string): string {
  return n.split('(')[0].replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function safeVerseText(raw: string, isBundled?: boolean): string {
  return isBundled ? raw : cleanVerseText(raw);
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createFallbackState(): BroadcastState {
  const initialSlide: SlidePayload = {
    id: 'v_KJV_Psalms_23_1',
    kind: 'verse',
    title: 'Psalms 23:1',
    body: 'The LORD is my shepherd; I shall not want.',
    subtitle: 'KJV · King James Version',
    verseNumber: 1,
    translationCode: 'KJV',
  };
  return {
    program: initialSlide,
    theme: PRESET_THEMES[0],
    liveLayers: {
      scripture: { slide: initialSlide, visible: true, updatedAt: Date.now() },
    },
    sectionThemes: {},
    isLiveVisible: true,
    isBlackout: false,
    isHoldLogo: false,
    churchName: 'Nyakisi RGC',
    activeCameraId: 'cam-1',
    activeSceneName: '',
    customVideoUrl: '',
    kenBurns: true,
    autoClearRemainingSec: null,
    revision: 1,
    updatedAt: Date.now(),
  };
}

export function ObsDockView({
  initialRoomCode,
  initialPin,
  onExitInline,
}: ObsDockViewProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode || 'MAIN01');
  const [pin, setPin] = useState(initialPin || '');
  const [paired, setPaired] = useState(Boolean(initialRoomCode && initialPin));
  const [status, setStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'auth_error'>('connecting');
  const [authError, setAuthError] = useState('');
  const [presence, setPresence] = useState<RoomPresence>({
    studios: 0,
    overlays: 0,
    remotes: 0,
    viewers: 0,
  });

  const storageKey = `sanctuarycast_live_${roomCode}`;

  const [state, setState] = useState<BroadcastState>(() => {
    const cached = readLocalJson<BroadcastState | null>(storageKey, null);
    if (cached) {
      if (!cached.churchName || cached.churchName === 'Grace Sanctuary') {
        cached.churchName = 'Nyakisi RGC';
      }
      return cached;
    }
    return createFallbackState();
  });

  const [cues, setCues] = useState<SermonCue[]>(() =>
    readLocalJson<SermonCue[]>('sc_queue', STARTER_SERMONS[0].cues),
  );
  const [obsScenes, setObsScenes] = useState<string[]>([]);
  const [obsInfo, setObsInfo] = useState(() => obsController.getState());
  const [dockTab, setDockTab] = useState<DockTab>('bible');
  const [showMonitor, setShowMonitor] = useState(true);
  const [moveMode, setMoveMode] = useState(true);
  const [selectedLayer, setSelectedLayer] = useState<LiveLayerKey | null>(null);
  const [toast, setToast] = useState('');

  // Local libraries (synced immediately on storage events)
  const [importedBibles, setImportedBibles] = useState<BibleTranslation[]>([]);
  const [hiddenBundled, setHiddenBundled] = useState<string[]>(() => loadHiddenBundledIds());
  const translations = useMemo(
    () => mergeTranslationsWithBundled(importedBibles, hiddenBundled),
    [importedBibles, hiddenBundled],
  );
  const [activeTransId, setActiveTransId] = useState('kjv');
  const [secondaryTransId, setSecondaryTransId] = useState('web');
  const [selectedBook, setSelectedBook] = useState('Psalms');
  const [selectedChapter, setSelectedChapter] = useState(23);
  const [selectedVerse, setSelectedVerse] = useState(1);
  const [bibleSearch, setBibleSearch] = useState('');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [showBibleImporter, setShowBibleImporter] = useState(false);

  // Songs state
  const [offlineSongs, setOfflineSongs] = useState<WorshipSong[]>([]);
  const allSongs = useMemo(() => [...offlineSongs, ...BUNDLED_SONGS], [offlineSongs]);
  const [songSearch, setSongSearch] = useState('');
  const [selectedSongId, setSelectedSongId] = useState(() => BUNDLED_SONGS[0]?.id || '');
  const [linesPerSlide, setLinesPerSlide] = useState<0 | 1 | 2 | 4>(0);
  const [activeSongSlideIdx, setActiveSongSlideIdx] = useState(0);

  // Preacher L3 state (full photo upload, framing, style & profile editing parity)
  const [preacherProfiles, setPreacherProfiles] = useState<PreacherProfile[]>(() =>
    readLocalJson('sc_preacher_profiles', STARTER_PREACHER_PROFILES),
  );
  const [prEditingId, setPrEditingId] = useState<string | null>(null);
  const [prName, setPrName] = useState(() => STARTER_PREACHER_PROFILES[0]?.name || 'Senior Pastor');
  const [prRole, setPrRole] = useState(() => STARTER_PREACHER_PROFILES[0]?.title || 'Lead Pastor · Nyakisi RGC');
  const [prHeading, setPrHeading] = useState(() => STARTER_PREACHER_PROFILES[0]?.sermonHeading || '');
  const [prRef, setPrRef] = useState(() => STARTER_PREACHER_PROFILES[0]?.scriptureRef || 'Psalms 23');
  const [prPhoto, setPrPhoto] = useState(() => STARTER_PREACHER_PROFILES[0]?.photoUrl || '');
  const [prPhotoShape, setPrPhotoShape] = useState<PreacherPhotoShape>(
    () => STARTER_PREACHER_PROFILES[0]?.photoShape || 'circle',
  );
  const [prPhotoPos, setPrPhotoPos] = useState<'top' | 'center' | 'bottom'>(
    () => STARTER_PREACHER_PROFILES[0]?.photoPosition || 'top',
  );
  const [prStyle, setPrStyle] = useState<PreacherCardStyle>('broadcast-plate');
  const [prAlign, setPrAlign] = useState<'left' | 'center' | 'right'>('left');
  const [prShowChurchTag, setPrShowChurchTag] = useState(true);
  const [prPhotoBusy, setPrPhotoBusy] = useState(false);
  const prPhotoInputRef = useRef<HTMLInputElement>(null);

  // Queue quick-slide creator
  const [qTitle, setQTitle] = useState('');
  const [qBody, setQBody] = useState('');
  const [qKind, setQKind] = useState<'point' | 'quote' | 'announcement'>('point');

  // Social / Prayer state
  const [socialItems, setSocialItems] = useState<SocialItem[]>(() =>
    readLocalJson('sc_social', STARTER_SOCIAL_ITEMS),
  );
  const [socialFilter, setSocialFilter] = useState<'all' | 'approved' | 'pending'>('all');
  const [socAuthor, setSocAuthor] = useState('');
  const [socMsg, setSocMsg] = useState('');

  // Custom Backgrounds & Templates
  const [customBgs, setCustomBgs] = useState<CustomBackground[]>(() => loadCustomBackgrounds());
  const [sectionTemplates, setSectionTemplates] = useState<SectionTemplate[]>(() =>
    loadSectionTemplates(),
  );
  const [designTarget, setDesignTarget] = useState<SectionThemeTarget>('all');
  const [bgCategory, setBgCategory] = useState<'all' | 'custom' | 'motion' | 'photo' | 'key'>('all');
  const [bgPhotoBusy, setBgPhotoBusy] = useState(false);
  const [tplNameDraft, setTplNameDraft] = useState('');
  const bgPhotoInputRef = useRef<HTMLInputElement>(null);

  // Stage Confidence Monitor controls
  const [stageMsgDraft, setStageMsgDraft] = useState('');
  const [timerMins, setTimerMins] = useState(20);

  const relayRef = useRef<BroadcastRelayClient | null>(null);
  const stateRef = useRef<BroadcastState>(state);
  stateRef.current = state;
  const cuesRef = useRef<SermonCue[]>(cues);
  cuesRef.current = cues;
  const toastTimerRef = useRef<number | null>(null);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 1800);
  }, []);

  // Load IndexedDB Bibles & offline songs
  useEffect(() => {
    void loadImportedBibles()
      .then((list) => setImportedBibles(list))
      .catch(() => {});
    void loadOfflineSongs()
      .then((list) => setOfflineSongs(list))
      .catch(() => {});
  }, []);

  // Subscribe to OBS WebSocket status (if connected in same session)
  useEffect(() => {
    return obsController.subscribe((info) => {
      setObsInfo(info);
      if (info.scenes.length > 0) setObsScenes(info.scenes);
    });
  }, []);

  // Sync instant cross-tab / OBS CEF localStorage updates from Studio
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === storageKey && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue) as BroadcastState;
          if (parsed && (!stateRef.current.updatedAt || parsed.updatedAt >= stateRef.current.updatedAt)) {
            setState(parsed);
          }
        } catch {
          // Ignore
        }
      } else if (ev.key === CUSTOM_BG_STORAGE_KEY) {
        setCustomBgs(loadCustomBackgrounds());
      } else if (ev.key === SECTION_TEMPLATES_STORAGE_KEY) {
        setSectionTemplates(loadSectionTemplates());
      } else if (ev.key === 'sc_preacher_profiles') {
        setPreacherProfiles(readLocalJson('sc_preacher_profiles', STARTER_PREACHER_PROFILES));
      } else if (ev.key === 'sc_social') {
        setSocialItems(readLocalJson('sc_social', STARTER_SOCIAL_ITEMS));
      } else if (ev.key === 'sc_queue') {
        setCues(readLocalJson('sc_queue', STARTER_SERMONS[0].cues));
      } else if (ev.key === HIDDEN_BUNDLED_KEY) {
        setHiddenBundled(loadHiddenBundledIds());
      } else if (ev.key === BIBLES_SYNC_KEY) {
        void loadImportedBibles()
          .then((list) => setImportedBibles(list))
          .catch(() => {});
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageKey]);

  // Connect BroadcastRelayClient
  useEffect(() => {
    if (!paired) return;
    setAuthError('');
    const client = new BroadcastRelayClient('remote', roomCode, pin, {
      onStatus: (st, msg) => {
        setStatus(st);
        if (st === 'auth_error') {
          setAuthError(msg || 'Invalid PIN');
          setPaired(false);
        }
      },
      onPresence: (p) => setPresence(p),
      onStateSync: ({ state: incoming, cues: incomingCues, obsScenes: incomingScenes }) => {
        if (incoming) {
          setState((prev) =>
            incoming.updatedAt && prev.updatedAt && incoming.updatedAt < prev.updatedAt - 1200
              ? prev
              : incoming,
          );
        }
        if (incomingCues && incomingCues.length > 0) setCues(incomingCues);
        if (incomingScenes && incomingScenes.length > 0) setObsScenes(incomingScenes);
      },
    });
    relayRef.current = client;
    return () => {
      client.close();
      relayRef.current = null;
    };
  }, [paired, roomCode, pin]);

  const customBgTemplates = useMemo(() => {
    const local = customBgs.map(toBackgroundTemplate);
    if (local.length > 0) return local;
    return state.customBackgrounds || [];
  }, [customBgs, state.customBackgrounds]);

  const allBackgrounds = useMemo(
    () => getAllBackgroundTemplates(customBgTemplates),
    [customBgTemplates],
  );

  // ULTRA-FAST DISPATCH: immediately updates dock monitor, localStorage, BroadcastChannel, AND WebSocket!
  const commitLive = useCallback(
    (
      updater: (prev: BroadcastState) => BroadcastState,
      command?: string,
      payload?: Record<string, unknown>,
      nextCuesOverride?: SermonCue[],
    ) => {
      const prev = stateRef.current;
      const updated = updater(prev);
      const stamped: BroadcastState = {
        ...updated,
        customBackgrounds:
          customBgTemplates.length > 0 ? customBgTemplates : updated.customBackgrounds,
        revision: (prev.revision || 0) + 1,
        updatedAt: Date.now(),
      };
      stateRef.current = stamped;
      setState(stamped);

      // Always write immediately to localStorage so same-origin OBS Browser Source updates in <2ms
      try {
        localStorage.setItem(storageKey, JSON.stringify(stamped));
      } catch {
        // Ignore quota
      }

      // Immediately push state across BroadcastChannel + WebSocket to ALL overlay outputs
      const activeCues = nextCuesOverride || cuesRef.current;
      relayRef.current?.sendState(stamped, activeCues, [], obsScenes);

      // Also notify Studio via deduped command so Studio console UI stays 100% in sync
      if (command) {
        relayRef.current?.sendCommand(command, payload || {});
      }
    },
    [customBgTemplates, obsScenes, storageKey],
  );

  const pushLayerSlide = useCallback(
    (slide: SlidePayload, explicitLayer?: LiveLayerKey, toastText?: string) => {
      const layer = inferLiveLayer(slide, explicitLayer);
      commitLive(
        (prev) => ({
          ...prev,
          program: slide,
          liveLayers: {
            ...(prev.liveLayers || {}),
            [layer]: {
              slide,
              visible: true,
              updatedAt: Date.now(),
            },
          },
          isLiveVisible: true,
          isBlackout: false,
          isHoldLogo: false,
        }),
        'push_layer_slide',
        { layer, slide },
      );
      if (toastText) flashToast(toastText);
    },
    [commitLive, flashToast],
  );

  const toggleLayer = useCallback(
    (layer: LiveLayerKey) => {
      commitLive(
        (prev) => {
          const cur = prev.liveLayers?.[layer];
          if (!cur) return prev;
          const nextVis = !cur.visible;
          return {
            ...prev,
            liveLayers: {
              ...(prev.liveLayers || {}),
              [layer]: { ...cur, visible: nextVis, updatedAt: Date.now() },
            },
            isLiveVisible: nextVis ? true : prev.isLiveVisible,
            isBlackout: nextVis ? false : prev.isBlackout,
            isHoldLogo: nextVis ? false : prev.isHoldLogo,
          };
        },
        'toggle_layer',
        { layer },
      );
    },
    [commitLive],
  );

  const removeLayer = useCallback(
    (layer: LiveLayerKey) => {
      commitLive(
        (prev) => {
          const nextLayers: LiveLayersMap = { ...(prev.liveLayers || {}) };
          delete nextLayers[layer];
          return { ...prev, liveLayers: nextLayers };
        },
        'remove_layer',
        { layer },
      );
      flashToast(`Removed ${layer} layer`);
    },
    [commitLive, flashToast],
  );

  const goLiveAll = useCallback(() => {
    commitLive(
      (prev) => {
        const nextLayers: LiveLayersMap = {};
        const src = prev.liveLayers || {};
        (Object.keys(src) as LiveLayerKey[]).forEach((k) => {
          const e = src[k];
          if (e) nextLayers[k] = { ...e, visible: true, updatedAt: Date.now() };
        });
        return {
          ...prev,
          liveLayers: nextLayers,
          isLiveVisible: true,
          isBlackout: false,
          isHoldLogo: false,
        };
      },
      'live_all_layers',
    );
    flashToast('All loaded layers LIVE');
  }, [commitLive, flashToast]);

  const clearAll = useCallback(() => {
    commitLive(
      (prev) => {
        const nextLayers: LiveLayersMap = {};
        const src = prev.liveLayers || {};
        (Object.keys(src) as LiveLayerKey[]).forEach((k) => {
          const e = src[k];
          if (e) nextLayers[k] = { ...e, visible: false };
        });
        return { ...prev, liveLayers: nextLayers };
      },
      'clear_all_layers',
    );
    flashToast('Cleared all layers');
  }, [commitLive, flashToast]);

  const updateLayerTransform = useCallback(
    (layer: LiveLayerKey, next: LiveLayerTransform) => {
      const clamped = clampLayerTransform(next);
      commitLive(
        (prev) => ({
          ...prev,
          layerTransforms: {
            ...(prev.layerTransforms || {}),
            [layer]: clamped,
          },
        }),
        'set_layer_transform',
        { layer, transform: clamped },
      );
    },
    [commitLive],
  );

  const resetLayerTransform = useCallback(
    (layer: LiveLayerKey) => {
      commitLive(
        (prev) => {
          const nextMap: LayerTransformMap = { ...(prev.layerTransforms || {}) };
          delete nextMap[layer];
          return { ...prev, layerTransforms: nextMap };
        },
        'reset_layer_transform',
        { layer },
      );
      flashToast(`Reset ${layer} position`);
    },
    [commitLive, flashToast],
  );

  const resetAllLayerTransforms = useCallback(() => {
    commitLive(
      (prev) => ({ ...prev, layerTransforms: {} }),
      'reset_all_layer_transforms',
    );
    flashToast('Reset all layer positions');
  }, [commitLive, flashToast]);

  // --- Bible Derived Data ---
  const activeTrans = useMemo(
    () => translations.find((t) => t.id === activeTransId) || translations[0],
    [translations, activeTransId],
  );
  const secondaryTrans = useMemo(
    () => translations.find((t) => t.id === secondaryTransId && t.id !== activeTrans?.id),
    [translations, secondaryTransId, activeTrans?.id],
  );

  const books = useMemo(
    () => (activeTrans ? buildCompleteBookList(activeTrans) : []),
    [activeTrans],
  );
  const effectiveBook = useMemo(() => {
    if (books.includes(selectedBook)) return selectedBook;
    const matched = findMatchingBookKey(activeTrans?.books, selectedBook);
    if (matched) return matched;
    return books[0] || '';
  }, [books, selectedBook, activeTrans?.books]);

  const chapters = useMemo(() => {
    const chMap = activeTrans?.books?.[effectiveBook] || {};
    const nums = Object.keys(chMap)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    return nums;
  }, [activeTrans, effectiveBook]);

  const effectiveChapter = chapters.includes(selectedChapter)
    ? selectedChapter
    : chapters[0] || 1;

  const verses = useMemo(() => {
    const vMap = activeTrans?.books?.[effectiveBook]?.[effectiveChapter] || {};
    return Object.keys(vMap)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b)
      .map((num) => ({
        num,
        text: safeVerseText(vMap[num] || '', activeTrans?.isBundled),
      }));
  }, [activeTrans, effectiveBook, effectiveChapter]);

  const buildBibleSlide = useCallback(
    (
      book: string,
      ch: number,
      vNum: number,
      text: string,
      secOverride?: BibleTranslation | null,
    ): SlidePayload => {
      const sec = secOverride !== undefined ? secOverride : secondaryTrans;
      const secBook = sec ? findMatchingBookKey(sec.books, book) : undefined;
      const rawSec = sec && secBook ? sec.books?.[secBook]?.[ch]?.[vNum] || '' : '';
      return {
        id: `v_${activeTrans?.code || 'BBL'}_${book}_${ch}_${vNum}`.replace(/\s+/g, '_'),
        kind: 'verse',
        title: `${book} ${ch}:${vNum}`,
        body: text,
        subtitle: `${activeTrans?.code || ''} · ${cleanName(activeTrans?.name || '')}`,
        verseNumber: vNum,
        translationCode: activeTrans?.code,
        secondaryBody: rawSec ? safeVerseText(rawSec, sec?.isBundled) : undefined,
        secondaryLabel: sec ? `${sec.code} · ${cleanName(sec.name)}` : undefined,
      };
    },
    [activeTrans, secondaryTrans],
  );

  const scriptureTheme = state.sectionThemes?.scripture || state.theme;
  const isDualOn =
    scriptureTheme.layout === 'dual-split' ||
    (scriptureTheme.layout === 'lower-third' && Boolean(scriptureTheme.lowerThirdShowDual));

  const toggleDualBibleInstant = useCallback(
    (enable: boolean, explicitSecId?: string) => {
      const chosenSecId =
        explicitSecId !== undefined
          ? explicitSecId
          : secondaryTransId || translations.find((t) => t.id !== activeTrans?.id)?.id || '';
      if (enable && !chosenSecId) {
        flashToast('Add a 2nd Bible translation first');
        return;
      }
      if (chosenSecId !== secondaryTransId) setSecondaryTransId(chosenSecId);
      const secObj = translations.find((t) => t.id === chosenSecId && t.id !== activeTrans?.id) || null;

      // Pick current verse to update live immediately with BOTH translations
      const curVerseObj =
        verses.find((v) => v.num === selectedVerse) || verses[0];
      const slide = curVerseObj
        ? buildBibleSlide(effectiveBook, effectiveChapter, curVerseObj.num, curVerseObj.text, secObj)
        : undefined;

      const patchLayout = (base: OverlayTheme): OverlayTheme => {
        if (enable) {
          if (base.layout === 'lower-third') return { ...base, lowerThirdShowDual: true };
          return {
            ...base,
            layout: 'dual-split',
            transparentBg: base.backgroundId === 'alpha-transparent',
          };
        }
        return {
          ...base,
          layout: base.layout === 'dual-split' ? 'fullscreen' : base.layout,
          lowerThirdShowDual: false,
        };
      };

      commitLive(
        (prev) => ({
          ...prev,
          theme: patchLayout(prev.theme),
          sectionThemes: prev.sectionThemes?.scripture
            ? {
                ...prev.sectionThemes,
                scripture: patchLayout(prev.sectionThemes.scripture),
              }
            : prev.sectionThemes,
          ...(slide
            ? {
                program: slide,
                liveLayers: {
                  ...(prev.liveLayers || {}),
                  scripture: { slide, visible: true, updatedAt: Date.now() },
                },
                isLiveVisible: true,
                isBlackout: false,
                isHoldLogo: false,
              }
            : {}),
        }),
        'toggle_dual_bible',
        { enabled: enable, secondaryTransId: chosenSecId, slide },
      );
      flashToast(
        enable && secObj
          ? `Dual LIVE: ${activeTrans?.code}+${secObj.code}`
          : 'Single Bible view',
      );
    },
    [
      activeTrans?.code,
      activeTrans?.id,
      buildBibleSlide,
      commitLive,
      effectiveBook,
      effectiveChapter,
      flashToast,
      secondaryTransId,
      selectedVerse,
      translations,
      verses,
    ],
  );

  const stepVerse = useCallback(
    (dir: -1 | 1) => {
      if (!activeTrans || !effectiveBook || verses.length === 0) return;
      const curIdx = verses.findIndex((v) => v.num === selectedVerse);
      const nextIdx = curIdx < 0 ? (dir > 0 ? 0 : verses.length - 1) : curIdx + dir;
      if (nextIdx >= 0 && nextIdx < verses.length) {
        const target = verses[nextIdx];
        setSelectedVerse(target.num);
        pushLayerSlide(buildBibleSlide(effectiveBook, effectiveChapter, target.num, target.text), 'scripture');
        return;
      }
      // Cross chapter boundary smoothly
      const chIdx = chapters.indexOf(effectiveChapter);
      const nextCh = chapters[chIdx + dir];
      if (!nextCh) return;
      const nextMap = activeTrans.books?.[effectiveBook]?.[nextCh] || {};
      const nextNums = Object.keys(nextMap)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
      if (nextNums.length === 0) return;
      const targetNum = dir > 0 ? nextNums[0] : nextNums[nextNums.length - 1];
      const text = safeVerseText(nextMap[targetNum] || '', activeTrans.isBundled);
      setSelectedChapter(nextCh);
      setSelectedVerse(targetNum);
      pushLayerSlide(buildBibleSlide(effectiveBook, nextCh, targetNum, text), 'scripture');
    },
    [activeTrans, buildBibleSlide, chapters, effectiveBook, effectiveChapter, pushLayerSlide, selectedVerse, verses],
  );

  const bibleSearchHits = useMemo(() => {
    const q = bibleSearch.trim().toLowerCase();
    if (!q || q.length < 2 || !activeTrans) return [];
    const hits: Array<{ book: string; ch: number; v: number; text: string }> = [];
    for (const [book, chMap] of Object.entries(activeTrans.books || {})) {
      for (const [chStr, vMap] of Object.entries(chMap)) {
        const ch = Number(chStr);
        for (const [vStr, raw] of Object.entries(vMap)) {
          const text = safeVerseText(raw, activeTrans.isBundled);
          const ref = `${book} ${ch}:${vStr}`.toLowerCase();
          if (ref.includes(q) || text.toLowerCase().includes(q)) {
            hits.push({ book, ch, v: Number(vStr), text });
            if (hits.length >= 40) return hits;
          }
        }
      }
    }
    return hits;
  }, [activeTrans, bibleSearch]);

  const runOnlineLookup = async () => {
    const ref = bibleSearch.trim();
    if (!ref) return;
    setOnlineLoading(true);
    try {
      const resp = await fetch(`/api/bible/lookup?ref=${encodeURIComponent(ref)}&translation=kjv`);
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.verses) && data.verses.length > 0) {
        const first = data.verses[0];
        const slide = buildBibleSlide(
          String(first.book_name || first.book || 'Scripture'),
          Number(first.chapter || 1),
          Number(first.verse || 1),
          String(first.text || '').trim(),
        );
        pushLayerSlide(slide, 'scripture', `Live: ${slide.title}`);
      } else {
        flashToast('Reference not found online');
      }
    } catch {
      flashToast('Online lookup unavailable');
    } finally {
      setOnlineLoading(false);
    }
  };

  // --- Songs Derived Data ---
  const filteredSongs = useMemo(() => {
    const q = songSearch.trim().toLowerCase();
    if (!q) return allSongs;
    return allSongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.sections.some((sec) => sec.lines.toLowerCase().includes(q)),
    );
  }, [allSongs, songSearch]);

  const activeSong = useMemo(
    () => allSongs.find((s) => s.id === selectedSongId) || filteredSongs[0] || allSongs[0],
    [allSongs, filteredSongs, selectedSongId],
  );

  const songSlides = useMemo(() => {
    if (!activeSong) return [];
    const out: Array<{ id: string; label: string; text: string }> = [];
    for (const sec of activeSong.sections) {
      const rawLines = sec.lines
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (linesPerSlide === 0 || rawLines.length <= linesPerSlide) {
        out.push({
          id: `song_${activeSong.id}_${sec.id}`,
          label: sec.label,
          text: rawLines.join('\n'),
        });
      } else {
        for (let i = 0; i < rawLines.length; i += linesPerSlide) {
          const part = Math.floor(i / linesPerSlide) + 1;
          out.push({
            id: `song_${activeSong.id}_${sec.id}_p${part}`,
            label: `${sec.label} (${part})`,
            text: rawLines.slice(i, i + linesPerSlide).join('\n'),
          });
        }
      }
    }
    return out;
  }, [activeSong, linesPerSlide]);

  const pushSongSlideAt = useCallback(
    (idx: number) => {
      if (!activeSong || songSlides.length === 0) return;
      const clamped = (idx + songSlides.length) % songSlides.length;
      const item = songSlides[clamped];
      setActiveSongSlideIdx(clamped);
      pushLayerSlide(
        {
          id: item.id,
          kind: 'quote',
          title: activeSong.title,
          body: item.text,
          subtitle: `${item.label}${activeSong.artist ? ` · ${activeSong.artist}` : ''}`,
        },
        'songs',
      );
    },
    [activeSong, pushLayerSlide, songSlides],
  );

  // --- Queue stepping ---
  const triggerQueueCue = useCallback(
    (cue: SermonCue) => {
      if (cue.kind === 'note' || cue.kind === 'camera') return;
      const slide: SlidePayload = {
        id: `cue_${cue.id}`,
        kind: cue.kind,
        title: cue.title,
        body: cue.body,
        subtitle: cue.subtitle,
        avatarUrl: cue.avatarUrl,
        avatarShape: cue.avatarShape,
        avatarPosition: cue.avatarPosition,
        sermonHeading: cue.sermonHeading,
        preacherStyle: cue.preacherStyle,
        preacherAlign: cue.preacherAlign,
        showChurchTag: cue.showChurchTag,
      };
      const layer =
        cue.kind === 'verse'
          ? 'scripture'
          : cue.kind === 'lower-third'
            ? 'preacher'
            : 'other';
      pushLayerSlide(slide, layer);
    },
    [pushLayerSlide],
  );

  const stepQueue = useCallback(
    (dir: -1 | 1) => {
      const playable = cues.filter((c) => c.kind !== 'note' && c.kind !== 'camera');
      if (playable.length === 0) return;
      const curId = stateRef.current.program.id;
      const curIdx = playable.findIndex((c) => `cue_${c.id}` === curId);
      const nextIdx =
        curIdx < 0 ? 0 : (curIdx + dir + playable.length) % playable.length;
      triggerQueueCue(playable[nextIdx]);
    },
    [cues, triggerQueueCue],
  );

  // --- Context-Aware Arrow-Key Navigation Across All Dock Tabs ---
  useEffect(() => {
    if (!paired) return;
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
        if (dockTab === 'bible') stepVerse(1);
        else if (dockTab === 'songs') pushSongSlideAt(activeSongSlideIdx + 1);
        else stepQueue(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (dockTab === 'bible') stepVerse(-1);
        else if (dockTab === 'songs') pushSongSlideAt(activeSongSlideIdx - 1);
        else stepQueue(-1);
      } else if (e.key.toLowerCase() === 'b' && !e.metaKey && !e.ctrlKey) {
        commitLive((p) => ({ ...p, isBlackout: !p.isBlackout }), 'toggle_blackout');
      } else if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) {
        commitLive(
          (p) => ({ ...p, isHoldLogo: !p.isHoldLogo, isBlackout: false }),
          'toggle_logo',
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSongSlideIdx, commitLive, dockTab, paired, pushSongSlideAt, stepQueue, stepVerse]);

  // --- Pairing Screen ---
  if (!paired) {
    return (
      <div className="min-h-screen bg-[#0B0D11] text-white flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (roomCode.trim().length >= 4 && pin.trim().length >= 4) {
              setPaired(true);
            }
          }}
          className="w-full max-w-xs rounded-xl border border-white/10 bg-[#13161C] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D99B26]" />
            <h1 className="text-sm font-semibold">OBS Control Dock</h1>
          </div>
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Room Code</label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full bg-[#0B0D11] border border-white/12 rounded-md px-2.5 py-1.5 text-xs font-mono text-white uppercase"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Remote PIN</label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-full bg-[#0B0D11] border border-white/12 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-bold cursor-pointer"
          >
            Connect Dock
          </button>
          <button
            type="button"
            onClick={() => {
              setPin('0000');
              setPaired(true);
            }}
            className="w-full py-1.5 rounded-md border border-white/10 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            Open Standalone (Same Browser)
          </button>
        </form>
      </div>
    );
  }

  const layers = state.liveLayers || {};
  const visibleLayerCount = (['scripture', 'songs', 'preacher', 'other'] as LiveLayerKey[]).filter(
    (k) => layers[k]?.visible && state.isLiveVisible && !state.isBlackout,
  ).length;

  const filteredBgs =
    bgCategory === 'all'
      ? allBackgrounds
      : allBackgrounds.filter((b) => b.category === bgCategory);

  const applyDesignLayout = (layout: OverlayLayout) => {
    const patch = (t: OverlayTheme): OverlayTheme => ({
      ...t,
      layout,
      transparentBg: layout === 'lower-third' ? true : t.backgroundId === 'alpha-transparent',
    });
    commitLive(
      (prev) => {
        if (designTarget === 'all') {
          return {
            ...prev,
            theme: patch(prev.theme),
            sectionThemes: {
              ...(prev.sectionThemes || {}),
              ...(prev.sectionThemes?.scripture
                ? { scripture: patch(prev.sectionThemes.scripture) }
                : {}),
              ...(prev.sectionThemes?.songs ? { songs: patch(prev.sectionThemes.songs) } : {}),
            },
          };
        }
        return {
          ...prev,
          theme: designTarget === 'scripture' ? patch(prev.theme) : prev.theme,
          sectionThemes: {
            ...(prev.sectionThemes || {}),
            [designTarget]: patch(prev.sectionThemes?.[designTarget] || prev.theme),
          },
        };
      },
      'set_layout',
      { layout, target: designTarget },
    );
  };

  const applyDesignBackground = (bgId: string, bgName: string) => {
    const isAlpha = bgId === 'alpha-transparent';
    const isChroma = bgId === 'chroma-green';
    const patch = (t: OverlayTheme): OverlayTheme => ({
      ...t,
      backgroundId: bgId,
      customBgUrl: '',
      customBgCss: undefined,
      transparentBg: isAlpha,
      chromaKey: isChroma,
    });
    commitLive(
      (prev) => {
        if (designTarget === 'all') {
          return {
            ...prev,
            theme: patch(prev.theme),
            sectionThemes: {
              scripture: patch(prev.sectionThemes?.scripture || prev.theme),
              songs: patch(prev.sectionThemes?.songs || prev.theme),
              preacher: patch(
                prev.sectionThemes?.preacher || { ...prev.theme, layout: 'lower-third' },
              ),
            },
          };
        }
        return {
          ...prev,
          theme: designTarget === 'scripture' ? patch(prev.theme) : prev.theme,
          sectionThemes: {
            ...(prev.sectionThemes || {}),
            [designTarget]: patch(
              prev.sectionThemes?.[designTarget] ||
                (designTarget === 'preacher' ? { ...prev.theme, layout: 'lower-third' } : prev.theme),
            ),
          },
        };
      },
      'set_background',
      { backgroundId: bgId, target: designTarget, name: bgName },
    );
    flashToast(`BG: ${bgName}`);
  };

  const applyTemplatePreset = (tpl: SectionTemplate) => {
    commitLive(
      (prev) => {
        if (designTarget === 'all') {
          return {
            ...prev,
            theme: tpl.theme,
            sectionThemes: {
              scripture: tpl.theme,
              songs: tpl.theme,
              preacher: { ...tpl.theme, layout: 'lower-third', transparentBg: true },
            },
          };
        }
        return {
          ...prev,
          theme: designTarget === 'scripture' ? tpl.theme : prev.theme,
          sectionThemes: {
            ...(prev.sectionThemes || {}),
            [designTarget]: tpl.theme,
          },
        };
      },
      'apply_section_theme',
      { target: designTarget, theme: tpl.theme, name: tpl.name },
    );
    flashToast(`Template: ${tpl.name}`);
  };

  // --- Dock Bible Library Import / Delete / Hide / Restore ---
  const handleDockImportBible = async (translation: BibleTranslation) => {
    await saveImportedBible(translation);
    setImportedBibles((prev) => {
      const idx = prev.findIndex((t) => t.id === translation.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = translation;
        return copy;
      }
      return [translation, ...prev];
    });
    relayRef.current?.sendCommand('bibles_updated', { id: translation.id });
  };

  const handleDockDeleteBible = async (id: string) => {
    const target = translations.find((t) => t.id === id);
    await deleteImportedBible(id);
    setImportedBibles((prev) => prev.filter((t) => t.id !== id));
    if (activeTransId === id) {
      const fallback = translations.find((t) => t.id !== id);
      if (fallback) setActiveTransId(fallback.id);
    }
    if (secondaryTransId === id) setSecondaryTransId('');
    relayRef.current?.sendCommand('bibles_updated', { id });
    if (target) flashToast(`Removed ${target.code}`);
  };

  const handleDockHideBundled = (id: string) => {
    const next = Array.from(new Set([...hiddenBundled, id]));
    setHiddenBundled(next);
    saveHiddenBundledIds(next);
    if (activeTransId === id) {
      const fallback = translations.find((t) => t.id !== id);
      if (fallback) setActiveTransId(fallback.id);
    }
    if (secondaryTransId === id) setSecondaryTransId('');
    relayRef.current?.sendCommand('bibles_updated', { id });
    flashToast('Hidden built-in Bible');
  };

  const handleDockRestoreBundled = (id: string) => {
    const next = hiddenBundled.filter((x) => x !== id);
    setHiddenBundled(next);
    saveHiddenBundledIds(next);
    setActiveTransId(id);
    relayRef.current?.sendCommand('bibles_updated', { id });
    flashToast('Restored built-in Bible');
  };

  // --- Dock Preacher L3 Profile & Photo Helpers ---
  const persistPreacherProfiles = (next: PreacherProfile[]) => {
    setPreacherProfiles(next);
    try {
      localStorage.setItem('sc_preacher_profiles', JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const loadPreacherIntoEditor = (p: PreacherProfile) => {
    setPrEditingId(p.id);
    setPrName(p.name);
    setPrRole(p.title);
    setPrHeading(p.sermonHeading);
    setPrRef(p.scriptureRef);
    setPrPhoto(p.photoUrl || '');
    setPrPhotoShape(p.photoShape || 'circle');
    setPrPhotoPos(p.photoPosition || 'top');
    setPrStyle(p.cardStyle || 'broadcast-plate');
    setPrAlign(p.align || 'left');
    setPrShowChurchTag(p.showChurchTag !== false);
  };

  const resetPreacherEditor = () => {
    setPrEditingId(null);
    setPrName('');
    setPrRole('');
    setPrHeading('');
    setPrRef('');
    setPrPhoto('');
    setPrPhotoShape('circle');
    setPrPhotoPos('top');
    setPrStyle('broadcast-plate');
    setPrAlign('left');
    setPrShowChurchTag(true);
  };

  const handleUploadPreacherPhoto = async (file: File | null | undefined) => {
    if (!file) return;
    setPrPhotoBusy(true);
    try {
      const dataUrl = await processPortraitImage(file, 360);
      setPrPhoto(dataUrl);
      flashToast('Speaker photo loaded');
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Could not load photo');
    } finally {
      setPrPhotoBusy(false);
      if (prPhotoInputRef.current) prPhotoInputRef.current.value = '';
    }
  };

  const handleSavePreacherProfile = () => {
    const cleanSpeaker = prName.trim();
    if (!cleanSpeaker) {
      flashToast('Enter speaker name first');
      return;
    }
    const safePhoto = prPhoto.trim() && isSafeImageUrl(prPhoto.trim()) ? prPhoto.trim() : '';
    const profile: PreacherProfile = {
      id: prEditingId || makeSafeId('preacher'),
      name: cleanSpeaker,
      title: prRole.trim(),
      sermonHeading: prHeading.trim(),
      scriptureRef: prRef.trim(),
      photoUrl: safePhoto,
      photoShape: prPhotoShape,
      photoPosition: prPhotoPos,
      cardStyle: prStyle,
      align: prAlign,
      showChurchTag: prShowChurchTag,
      savedAt: Date.now(),
    };
    const exists = preacherProfiles.some((p) => p.id === profile.id);
    const next = exists
      ? preacherProfiles.map((p) => (p.id === profile.id ? profile : p))
      : [profile, ...preacherProfiles];
    persistPreacherProfiles(next);
    setPrEditingId(profile.id);
    relayRef.current?.sendCommand('sync_preacher_profile', { profile });

    // If this speaker is already live on the preacher layer, push the updated details/photo immediately!
    const currentLive = stateRef.current.liveLayers?.preacher;
    if (currentLive?.visible && currentLive.slide.id === `preacher_${profile.id}`) {
      pushLayerSlide(buildPreacherSlide(profile), 'preacher', `Updated live L3: ${profile.name}`);
    } else {
      flashToast(exists ? `Saved ${profile.name}` : `Added ${profile.name}`);
    }
  };

  const handleDeletePreacherProfile = (id: string, name: string) => {
    const next = preacherProfiles.filter((p) => p.id !== id);
    persistPreacherProfiles(next);
    if (prEditingId === id) setPrEditingId(null);
    relayRef.current?.sendCommand('delete_preacher_profile', { id });
    flashToast(`Deleted ${name}`);
  };

  const handleQueuePreacherSlide = (profile: {
    id?: string;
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
  }) => {
    if (!profile.name.trim()) {
      flashToast('Enter speaker name first');
      return;
    }
    const safePhoto = profile.photoUrl && isSafeImageUrl(profile.photoUrl) ? profile.photoUrl.trim() : '';
    const cue: SermonCue = {
      id: makeSafeId('cue'),
      kind: 'lower-third',
      title: profile.name.trim(),
      body: profile.title.trim(),
      subtitle: profile.scriptureRef.trim(),
      obsScene: '',
      cameraId: '',
      sermonHeading: profile.sermonHeading.trim() || undefined,
      avatarUrl: safePhoto || undefined,
      avatarShape: profile.photoShape,
      avatarPosition: profile.photoPosition,
      preacherStyle: profile.cardStyle,
      preacherAlign: profile.align,
      showChurchTag: profile.showChurchTag,
    };
    const nextCues = [...cuesRef.current, cue];
    setCues(nextCues);
    try {
      localStorage.setItem('sc_queue', JSON.stringify(nextCues));
    } catch {
      // Ignore
    }
    relayRef.current?.sendCommand('add_cue', { cue, goLive: false });
    flashToast(`Queued L3: ${cue.title}`);
  };

  // --- Dock Custom Background Photo Upload & Save Template ---
  const handleUploadCustomBgPhoto = async (file: File | null | undefined) => {
    if (!file) return;
    setBgPhotoBusy(true);
    try {
      const dataUrl = await processBackgroundImage(file, 1280);
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 40) || 'Custom Photo';
      const newBg: CustomBackground = {
        id: makeSafeId('cbg'),
        name: baseName,
        mode: 'image',
        gradientType: 'linear',
        angle: 135,
        colorA: '#0B0D11',
        colorB: '#161B26',
        colorC: '#0B0D11',
        useThirdColor: false,
        pattern: 'none',
        patternOpacity: 0,
        vignette: 0.38,
        animated: false,
        imageUrl: dataUrl,
        imageBlur: 0,
        imageBrightness: 0.9,
        createdAt: Date.now(),
      };
      const nextList = [newBg, ...customBgs];
      setCustomBgs(nextList);
      saveCustomBackgrounds(nextList);
      setBgCategory('custom');
      relayRef.current?.sendCommand('sync_custom_background', { background: newBg });

      const nextTemplates = nextList.map(toBackgroundTemplate);
      const patch = (t: OverlayTheme): OverlayTheme => ({
        ...t,
        backgroundId: newBg.id,
        customBgUrl: '',
        customBgCss: undefined,
        transparentBg: false,
        chromaKey: false,
      });
      commitLive(
        (prev) => ({
          ...prev,
          customBackgrounds: nextTemplates,
          theme: designTarget === 'all' || designTarget === 'scripture' ? patch(prev.theme) : prev.theme,
          sectionThemes:
            designTarget === 'all'
              ? {
                  scripture: patch(prev.sectionThemes?.scripture || prev.theme),
                  songs: patch(prev.sectionThemes?.songs || prev.theme),
                  preacher: patch(
                    prev.sectionThemes?.preacher || { ...prev.theme, layout: 'lower-third' },
                  ),
                }
              : {
                  ...(prev.sectionThemes || {}),
                  [designTarget]: patch(prev.sectionThemes?.[designTarget] || prev.theme),
                },
        }),
        'set_background',
        { backgroundId: newBg.id, target: designTarget, name: newBg.name },
      );
      flashToast(`Uploaded & applied: ${newBg.name}`);
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Background upload failed');
    } finally {
      setBgPhotoBusy(false);
      if (bgPhotoInputRef.current) bgPhotoInputRef.current.value = '';
    }
  };

  const handleSaveCurrentTemplate = () => {
    const clean = tplNameDraft.trim();
    if (!clean) {
      flashToast('Enter a template name first');
      return;
    }
    const baseTheme =
      designTarget === 'all'
        ? state.theme
        : state.sectionThemes?.[designTarget] || state.theme;
    const tpl: SectionTemplate = {
      id: makeSafeId('tpl'),
      name: clean.slice(0, 60),
      target: designTarget,
      theme: { ...baseTheme, id: makeSafeId('theme'), name: clean.slice(0, 60), isPreset: false },
      createdAt: Date.now(),
    };
    const next = [tpl, ...sectionTemplates];
    setSectionTemplates(next);
    saveSectionTemplates(next);
    setTplNameDraft('');
    relayRef.current?.sendCommand('sync_section_template', { template: tpl });
    flashToast(`Saved template: ${tpl.name}`);
  };

  const saveSocialLocal = (next: SocialItem[]) => {
    setSocialItems(next);
    try {
      localStorage.setItem('sc_social', JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  return (
    <div className="h-screen w-full bg-[#0B0D11] text-white flex flex-col overflow-hidden select-none text-xs">
      {/* Compact Header */}
      <header className="shrink-0 px-2.5 py-1.5 border-b border-white/8 bg-[#13161C] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onExitInline && (
            <button
              type="button"
              onClick={onExitInline}
              className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
              title="Back to Studio"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="font-semibold text-[11px] tracking-tight truncate">
            SanctuaryCast
          </span>
          <span className="text-[10px] font-mono text-slate-500">· {roomCode}</span>
          <span
            className={`text-[9px] font-mono uppercase ${
              status === 'connected'
                ? 'text-emerald-400'
                : 'text-amber-400'
            }`}
            title={`Overlays: ${presence.overlays} · Studios: ${presence.studios}`}
          >
            {status === 'connected' ? 'LIVE' : 'LOCAL'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {obsInfo.status === 'connected' && (
            <>
              <button
                type="button"
                onClick={() => void obsController.toggleStream()}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                  obsInfo.isStreaming
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-[#0B0D11] border-white/12 text-slate-300'
                }`}
                title="Toggle OBS Stream"
              >
                <Radio className="w-2.5 h-2.5" />
                STRM
              </button>
              <button
                type="button"
                onClick={() => void obsController.toggleRecord()}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
                  obsInfo.isRecording
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-[#0B0D11] border-white/12 text-slate-300'
                }`}
                title="Toggle OBS Record"
              >
                <Disc className="w-2.5 h-2.5" />
                REC
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setMoveMode((v) => {
                const next = !v;
                if (!next) setSelectedLayer(null);
                return next;
              });
            }}
            title={moveMode ? 'Lock layer drag on monitor' : 'Enable dragging layers on monitor'}
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
              moveMode
                ? 'border-[#D99B26]/60 bg-[#D99B26]/15 text-[#F5CB70]'
                : 'border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Move className="w-2.5 h-2.5" />
            Move
          </button>
          <button
            type="button"
            onClick={() => setShowMonitor((v) => !v)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-white/10 text-[10px] text-slate-300 hover:text-white cursor-pointer"
          >
            {showMonitor ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            Mon
          </button>
        </div>
      </header>

      {/* Live Multi-Layer Output Monitor — Strict 16:9 (1920x1080) Interactive Canvas */}
      {showMonitor && (
        <div className="shrink-0 p-2 pb-1.5 bg-[#0E1116] border-b border-white/8 space-y-1.5">
          <div
            className={`relative aspect-video w-full rounded-md overflow-hidden border bg-[#06080C] shadow-[0_8px_24px_rgba(0,0,0,0.5)] ${
              visibleLayerCount > 0 ? 'border-[#DC2626]/80' : 'border-white/12'
            }`}
          >
            <LayeredOverlayStage
              slide={state.program}
              theme={state.theme}
              liveLayers={state.liveLayers}
              layerTransforms={state.layerTransforms}
              sectionThemes={state.sectionThemes}
              customBackgrounds={customBgTemplates}
              isLiveVisible={state.isLiveVisible}
              isBlackout={state.isBlackout}
              isHoldLogo={state.isHoldLogo}
              churchName={state.churchName}
              churchLogoUrl={state.stageConfig?.churchLogoUrl}
              showLogoBug={state.stageConfig?.showLogoBug}
              logoBugPosition={state.stageConfig?.logoBugPosition}
              logoBugSize={state.stageConfig?.logoBugSize}
              logoBugOpacity={state.stageConfig?.logoBugOpacity}
              blackoutText={state.stageConfig?.blackoutText}
              holdSubtitle={state.stageConfig?.holdSubtitle}
              kenBurns={false}
              isPreviewMonitor
              interactiveMove={moveMode}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              onChangeLayerTransform={(layer, next) => updateLayerTransform(layer, next)}
              onResetLayerTransform={resetLayerTransform}
              revision={state.revision}
            />
          </div>
          {moveMode &&
            selectedLayer &&
            layers[selectedLayer]?.visible &&
            state.isLiveVisible &&
            !state.isBlackout && (
              <LayerPositionControls
                compact
                layer={selectedLayer}
                layout={resolveLayerTheme(selectedLayer, state.theme, state.sectionThemes).layout}
                transform={state.layerTransforms?.[selectedLayer]}
                hasAnyCustom={Boolean(
                  state.layerTransforms && Object.keys(state.layerTransforms).length > 0,
                )}
                onChange={(next) => updateLayerTransform(selectedLayer, next)}
                onResetLayer={() => resetLayerTransform(selectedLayer)}
                onResetAll={resetAllLayerTransforms}
              />
            )}
        </div>
      )}

      {/* Simultaneous Multi-Layer Quick Controls (toggle OR remove ONLY selected layer!) */}
      <div className="shrink-0 px-2 py-1.5 bg-[#101319] border-b border-white/8 space-y-1.5">
        <div className="grid grid-cols-2 gap-1">
          {([
            { key: 'scripture', label: 'Scripture' },
            { key: 'songs', label: 'Songs' },
            { key: 'preacher', label: 'Preacher' },
            { key: 'other', label: 'Social/Cue' },
          ] as Array<{ key: LiveLayerKey; label: string }>).map(({ key, label }) => {
            const entry = layers[key];
            const isOn = Boolean(entry?.visible && state.isLiveVisible && !state.isBlackout);
            return (
              <div
                key={key}
                className={`flex items-center justify-between gap-1 rounded border px-1.5 py-1 text-[10px] transition-colors ${
                  isOn
                    ? 'bg-[#DC2626]/18 border-[#DC2626]/65 text-white'
                    : entry
                      ? 'bg-[#161A22] border-white/12 text-slate-300'
                      : 'bg-[#0B0D11] border-white/6 text-slate-500'
                }`}
              >
                <button
                  type="button"
                  disabled={!entry}
                  onClick={() => toggleLayer(key)}
                  className="flex-1 min-w-0 text-left flex items-center gap-1 cursor-pointer disabled:cursor-default truncate"
                  title={entry ? `${isOn ? 'Hide' : 'Show'} only ${label}` : `${label} empty`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isOn ? 'bg-red-400' : entry ? 'bg-slate-500' : 'bg-slate-700'
                    }`}
                  />
                  <span className="font-semibold truncate">{label}</span>
                </button>
                {entry && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {isOn && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoveMode(true);
                          setShowMonitor(true);
                          setSelectedLayer((cur) => (cur === key ? null : key));
                        }}
                        className={`p-0.5 rounded cursor-pointer ${
                          selectedLayer === key
                            ? 'bg-[#D99B26] text-[#0B0D11]'
                            : 'hover:bg-white/12 text-slate-400 hover:text-[#E4B352]'
                        }`}
                        title={`Move / resize ${label}`}
                        aria-label={`Move ${label}`}
                      >
                        <Move className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedLayer === key) setSelectedLayer(null);
                        removeLayer(key);
                      }}
                      className="p-0.5 rounded hover:bg-white/12 text-slate-400 hover:text-red-300 cursor-pointer shrink-0"
                      title={`Remove only ${label}`}
                      aria-label={`Remove ${label}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Master Bulk Row */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={goLiveAll}
            className="py-1 rounded bg-[#DC2626] hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer"
          >
            All Live
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="py-1 rounded border border-white/12 bg-[#161A22] hover:bg-white/10 text-slate-200 text-[10px] font-medium inline-flex items-center justify-center gap-0.5 cursor-pointer"
          >
            <EyeOff className="w-2.5 h-2.5" />
            Clear
          </button>
          <button
            type="button"
            onClick={() =>
              commitLive((p) => ({ ...p, isBlackout: !p.isBlackout }), 'toggle_blackout')
            }
            className={`py-1 rounded border text-[10px] font-medium inline-flex items-center justify-center gap-0.5 cursor-pointer ${
              state.isBlackout
                ? 'bg-white text-black border-white font-bold'
                : 'border-white/12 bg-[#161A22] text-slate-200'
            }`}
          >
            <Moon className="w-2.5 h-2.5" />
            Black
          </button>
          <button
            type="button"
            onClick={() =>
              commitLive(
                (p) => ({ ...p, isHoldLogo: !p.isHoldLogo, isBlackout: false }),
                'toggle_logo',
              )
            }
            className={`py-1 rounded border text-[10px] font-medium inline-flex items-center justify-center gap-0.5 cursor-pointer ${
              state.isHoldLogo
                ? 'bg-[#D99B26]/25 border-[#D99B26] text-[#F5CB70] font-bold'
                : 'border-white/12 bg-[#161A22] text-slate-200'
            }`}
          >
            <Sparkles className="w-2.5 h-2.5" />
            Logo
          </button>
        </div>

        {/* Optional OBS Scene Quick Switcher (when OBS connected) */}
        {obsScenes.length > 0 && (
          <select
            value={obsInfo.currentScene || state.activeSceneName || ''}
            onChange={(e) => {
              const sc = e.target.value;
              if (!sc) return;
              void obsController.setScene(sc);
              relayRef.current?.sendCommand('switch_obs_scene', { sceneName: sc });
            }}
            className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[10px] text-slate-200"
            aria-label="OBS Scene"
          >
            <option value="">OBS Scene…</option>
            {obsScenes.map((sc) => (
              <option key={sc} value={sc}>
                Scene: {sc}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 7 Full-Control Tabs (NO Cameras!) */}
      <nav className="shrink-0 flex overflow-x-auto border-b border-white/8 bg-[#13161C] no-scrollbar">
        {([
          { id: 'bible', label: 'Bible', icon: BookOpen },
          { id: 'songs', label: 'Songs', icon: Music },
          { id: 'preacher', label: 'L3', icon: UserSquare2 },
          { id: 'queue', label: 'Queue', icon: List },
          { id: 'social', label: 'Social', icon: MessageSquare },
          { id: 'design', label: 'Design', icon: Layers },
          { id: 'stage', label: 'Stage', icon: Clock },
        ] as Array<{ id: DockTab; label: string; icon: typeof BookOpen }>).map((t) => {
          const Icon = t.icon;
          const active = dockTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setDockTab(t.id)}
              className={`flex-1 min-w-[48px] py-1.5 px-1 flex flex-col items-center gap-0.5 text-[9px] font-semibold border-b-2 cursor-pointer transition-colors ${
                active
                  ? 'border-[#D99B26] text-[#F5CB70] bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Dock Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
        {/* 1. BIBLE TAB */}
        {dockTab === 'bible' && (
          <>
            {/* Translation + Single-Click Dual Bible Row */}
            <div className="grid grid-cols-12 gap-1">
              <select
                value={activeTrans?.id || ''}
                onChange={(e) => setActiveTransId(e.target.value)}
                className="col-span-4 bg-[#161A22] border border-white/12 rounded px-1.5 py-1 text-[10px] font-semibold text-white"
                aria-label="Primary Bible"
              >
                {translations.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => toggleDualBibleInstant(!isDualOn)}
                className={`col-span-4 py-1 px-1 rounded border text-[10px] font-bold cursor-pointer transition-colors truncate ${
                  isDualOn && secondaryTrans
                    ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11]'
                    : 'bg-[#161A22] border-white/12 text-slate-200 hover:border-[#D99B26]'
                }`}
                title="Single-click to immediately show Dual Bible on screen"
              >
                {isDualOn && secondaryTrans
                  ? `DUAL: ${activeTrans?.code}+${secondaryTrans.code}`
                  : 'Dual Bible'}
              </button>

              <select
                value={secondaryTransId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSecondaryTransId(id);
                  if (id) toggleDualBibleInstant(true, id);
                  else toggleDualBibleInstant(false, '');
                }}
                className="col-span-4 bg-[#161A22] border border-white/12 rounded px-1.5 py-1 text-[10px] text-slate-200"
                aria-label="Secondary Bible"
              >
                <option value="">2nd…</option>
                {translations
                  .filter((t) => t.id !== activeTrans?.id)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      +{t.code}
                    </option>
                  ))}
              </select>
            </div>

            {/* Import / Manage Bibles Section Toggle */}
            <button
              type="button"
              onClick={() => setShowBibleImporter((v) => !v)}
              className={`w-full py-1 px-2 rounded border text-[10px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                showBibleImporter
                  ? 'border-[#D99B26] bg-[#D99B26]/18 text-[#F5CB70]'
                  : 'border-white/10 bg-[#13161C] text-slate-200 hover:border-[#D99B26]/60'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <FileUp className="w-3 h-3 text-[#D99B26]" />
                Import Other Bibles ({translations.length} installed)
              </span>
              {showBibleImporter ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>

            {showBibleImporter && (
              <DockBibleImporter
                translations={translations}
                activeTransId={activeTrans?.id || ''}
                hiddenBundledIds={hiddenBundled}
                onImportTranslation={handleDockImportBible}
                onDeleteTranslation={handleDockDeleteBible}
                onHideBundled={handleDockHideBundled}
                onRestoreBundled={handleDockRestoreBundled}
                onSelectActive={(id) => {
                  setActiveTransId(id);
                  setBibleSearch('');
                }}
                onNotify={flashToast}
                onClose={() => setShowBibleImporter(false)}
              />
            )}

            {/* Book / Chapter / Verse Dropdowns */}
            <div className="grid grid-cols-12 gap-1">
              <select
                value={effectiveBook}
                onChange={(e) => {
                  setSelectedBook(e.target.value);
                  setSelectedChapter(1);
                  setSelectedVerse(1);
                }}
                className="col-span-6 bg-[#13161C] border border-white/10 rounded px-1.5 py-1 text-[11px] text-white"
                aria-label="Book"
              >
                {books.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <select
                value={effectiveChapter}
                onChange={(e) => {
                  setSelectedChapter(Number(e.target.value));
                  setSelectedVerse(1);
                }}
                className="col-span-3 bg-[#13161C] border border-white/10 rounded px-1.5 py-1 text-[11px] font-mono text-white"
                aria-label="Chapter"
              >
                {chapters.length === 0 ? (
                  <option value={1}>Ch 1</option>
                ) : (
                  chapters.map((c) => (
                    <option key={c} value={c}>
                      Ch {c}
                    </option>
                  ))
                )}
              </select>
              <select
                value={selectedVerse}
                onChange={(e) => {
                  const vn = Number(e.target.value);
                  setSelectedVerse(vn);
                  const found = verses.find((v) => v.num === vn);
                  if (found) {
                    pushLayerSlide(
                      buildBibleSlide(effectiveBook, effectiveChapter, found.num, found.text),
                      'scripture',
                    );
                  }
                }}
                className="col-span-3 bg-[#13161C] border border-white/10 rounded px-1.5 py-1 text-[11px] font-mono text-white"
                aria-label="Verse"
              >
                {verses.length === 0 ? (
                  <option value={1}>v1</option>
                ) : (
                  verses.map((v) => (
                    <option key={v.num} value={v.num}>
                      v{v.num}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Arrow Prev/Next Verse Navigation Buttons */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => stepVerse(-1)}
                className="py-1.5 rounded bg-[#161A22] hover:bg-white/12 border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev Verse (←)
              </button>
              <button
                type="button"
                onClick={() => stepVerse(1)}
                className="py-1.5 rounded bg-[#161A22] hover:bg-white/12 border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                Next Verse (→)
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Search + Online Lookup */}
            <div className="flex gap-1">
              <div className="relative flex-1">
                <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bibleSearch}
                  onChange={(e) => setBibleSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && bibleSearchHits.length === 0) void runOnlineLookup();
                  }}
                  placeholder="Search verse or ref (e.g. John 3:16)..."
                  className="w-full bg-[#13161C] border border-white/10 rounded pl-6 pr-6 py-1 text-[11px] text-white"
                />
                {bibleSearch && (
                  <button
                    type="button"
                    onClick={() => setBibleSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {bibleSearch.trim() && (
                <button
                  type="button"
                  disabled={onlineLoading}
                  onClick={() => void runOnlineLookup()}
                  className="px-2 rounded border border-white/12 bg-[#161A22] hover:bg-white/10 text-slate-200 cursor-pointer"
                  title="Lookup online"
                >
                  <Globe className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Verse Cards */}
            <div className="space-y-1">
              {bibleSearch.trim().length >= 2 ? (
                bibleSearchHits.length === 0 ? (
                  <p className="text-[11px] text-slate-500 text-center py-4">
                    No local matches. Press Enter or click Globe to fetch online.
                  </p>
                ) : (
                  bibleSearchHits.map((h) => (
                    <button
                      key={`${h.book}_${h.ch}_${h.v}`}
                      type="button"
                      onClick={() => {
                        setSelectedBook(h.book);
                        setSelectedChapter(h.ch);
                        setSelectedVerse(h.v);
                        pushLayerSlide(buildBibleSlide(h.book, h.ch, h.v, h.text), 'scripture');
                      }}
                      className="w-full text-left p-2 rounded border border-white/8 bg-[#13161C] hover:border-[#D99B26]/60 cursor-pointer"
                    >
                      <span className="text-[10px] font-mono font-semibold text-[#E4B352] block">
                        {h.book} {h.ch}:{h.v}
                      </span>
                      <span className="text-[11px] text-slate-200 line-clamp-2">{h.text}</span>
                    </button>
                  ))
                )
              ) : (
                verses.map((v) => {
                  const id = `v_${activeTrans?.code || 'BBL'}_${effectiveBook}_${effectiveChapter}_${v.num}`.replace(
                    /\s+/g,
                    '_',
                  );
                  const isLive = layers.scripture?.visible && layers.scripture.slide.id === id;
                  return (
                    <button
                      key={v.num}
                      type="button"
                      onClick={() => {
                        setSelectedVerse(v.num);
                        pushLayerSlide(
                          buildBibleSlide(effectiveBook, effectiveChapter, v.num, v.text),
                          'scripture',
                        );
                      }}
                      className={`w-full text-left p-2 rounded border transition-colors cursor-pointer ${
                        isLive
                          ? 'bg-[#DC2626]/18 border-[#DC2626] text-white'
                          : 'bg-[#13161C] border-white/8 text-slate-200 hover:border-[#D99B26]/55'
                      }`}
                    >
                      <div className="flex items-start gap-1.5">
                        <span
                          className={`font-mono text-[10px] font-bold shrink-0 mt-0.5 tabular-nums ${
                            isLive ? 'text-red-300' : 'text-[#E4B352]'
                          }`}
                        >
                          {v.num}
                        </span>
                        <span className="text-[11px] leading-snug">{v.text}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* 2. SONGS TAB */}
        {dockTab === 'songs' && (
          <>
            <div className="relative">
              <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={songSearch}
                onChange={(e) => setSongSearch(e.target.value)}
                placeholder="Search songs or lyrics..."
                className="w-full bg-[#13161C] border border-white/10 rounded pl-6 pr-2 py-1 text-[11px] text-white"
              />
            </div>

            <div className="flex gap-1">
              <select
                value={activeSong?.id || ''}
                onChange={(e) => {
                  setSelectedSongId(e.target.value);
                  setActiveSongSlideIdx(0);
                }}
                className="flex-1 min-w-0 bg-[#13161C] border border-white/10 rounded px-1.5 py-1 text-[11px] text-white"
              >
                {filteredSongs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                    {s.artist ? ` — ${s.artist}` : ''}
                  </option>
                ))}
              </select>
              <select
                value={linesPerSlide}
                onChange={(e) => setLinesPerSlide(Number(e.target.value) as 0 | 1 | 2 | 4)}
                className="w-[62px] bg-[#161A22] border border-white/10 rounded px-1 py-1 text-[10px] text-slate-200"
                title="Lines per slide"
              >
                <option value={0}>Auto</option>
                <option value={1}>1 ln</option>
                <option value={2}>2 ln</option>
                <option value={4}>4 ln</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => pushSongSlideAt(activeSongSlideIdx - 1)}
                className="py-1.5 rounded bg-[#161A22] hover:bg-white/12 border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev Slide (←)
              </button>
              <button
                type="button"
                onClick={() => pushSongSlideAt(activeSongSlideIdx + 1)}
                className="py-1.5 rounded bg-[#161A22] hover:bg-white/12 border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                Next Slide (→)
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {songSlides.map((sl, i) => {
                const isLive = layers.songs?.visible && layers.songs.slide.id === sl.id;
                return (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => pushSongSlideAt(i)}
                    className={`w-full text-left p-2 rounded border transition-colors cursor-pointer ${
                      isLive
                        ? 'bg-[#DC2626]/18 border-[#DC2626] text-white'
                        : 'bg-[#13161C] border-white/8 text-slate-200 hover:border-[#D99B26]/55'
                    }`}
                  >
                    <span className="block text-[9px] font-mono uppercase text-[#E4B352] mb-0.5">
                      {sl.label}
                    </span>
                    <span className="whitespace-pre-line text-[11px] leading-snug">{sl.text}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* 3. PREACHER LOWER THIRD TAB (FULL PHOTO & PROFILE PARITY) */}
        {dockTab === 'preacher' && (
          <div className="space-y-2.5">
            {preacherProfiles.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Saved Speakers ({preacherProfiles.length})
                  </span>
                  <button
                    type="button"
                    onClick={resetPreacherEditor}
                    className="inline-flex items-center gap-0.5 text-[9px] text-[#E4B352] hover:text-[#F5CB70] font-semibold cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    New Speaker
                  </button>
                </div>
                <div className="space-y-1">
                  {preacherProfiles.map((p) => {
                    const hasSafePhoto = Boolean(p.photoUrl && isSafeImageUrl(p.photoUrl));
                    const isEditing = prEditingId === p.id;
                    const isLiveSpeaker =
                      layers.preacher?.visible && layers.preacher.slide.id === `preacher_${p.id}`;
                    const shapeCls =
                      p.photoShape === 'square'
                        ? 'rounded-none'
                        : p.photoShape === 'rounded'
                          ? 'rounded-md'
                          : 'rounded-full';
                    const posCls =
                      p.photoPosition === 'bottom'
                        ? 'object-bottom'
                        : p.photoPosition === 'center'
                          ? 'object-center'
                          : 'object-top';
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-1.5 p-1.5 rounded border transition-colors ${
                          isLiveSpeaker
                            ? 'border-[#DC2626] bg-[#DC2626]/12'
                            : isEditing
                              ? 'border-[#D99B26] bg-[#D99B26]/10'
                              : 'border-white/8 bg-[#13161C]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadPreacherIntoEditor(p)}
                          className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                          title="Click to edit speaker & photo"
                        >
                          <div
                            className={`w-7 h-7 shrink-0 overflow-hidden border border-white/15 bg-[#1B212D] flex items-center justify-center text-[10px] font-bold text-[#E4B352] ${shapeCls}`}
                          >
                            {hasSafePhoto ? (
                              <img
                                src={p.photoUrl}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-cover ${posCls}`}
                              />
                            ) : (
                              getInitials(p.name)
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-white truncate">{p.name}</p>
                            <p className="text-[9px] text-slate-400 truncate">
                              {p.title || p.sermonHeading || 'Speaker'}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => loadPreacherIntoEditor(p)}
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                            title="Edit speaker"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQueuePreacherSlide(p)}
                            className="p-1 rounded text-slate-400 hover:text-[#E4B352] hover:bg-white/10 cursor-pointer"
                            title="Add to service queue"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreacherProfile(p.id, p.name)}
                            className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                            title="Delete profile"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              pushLayerSlide(
                                buildPreacherSlide(p),
                                'preacher',
                                `L3 Live: ${p.name}`,
                              )
                            }
                            className="px-2 py-1 rounded bg-[#DC2626] hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer ml-0.5"
                          >
                            Live
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Full Speaker L3 Editor (Synced with Browser Studio) */}
            <div className="p-2 rounded-md border border-white/10 bg-[#13161C] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-300 font-semibold">
                  {prEditingId ? 'Edit Speaker Profile' : 'New / Edit Speaker L3'}
                </span>
                {prEditingId && (
                  <button
                    type="button"
                    onClick={resetPreacherEditor}
                    className="text-[9px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear / New
                  </button>
                )}
              </div>

              {/* Portrait Photo Upload / Preview / Remove */}
              <div className="flex items-center gap-2 p-1.5 rounded border border-white/8 bg-[#0B0D11]">
                <input
                  ref={prPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadPreacherPhoto(e.target.files?.[0])}
                  className="hidden"
                />
                <div
                  className={`w-11 h-11 shrink-0 overflow-hidden border border-[#D99B26]/45 bg-[#1A202C] flex items-center justify-center text-xs font-bold text-[#E4B352] ${
                    prPhotoShape === 'square'
                      ? 'rounded-none'
                      : prPhotoShape === 'rounded'
                        ? 'rounded-lg'
                        : 'rounded-full'
                  }`}
                >
                  {prPhoto && isSafeImageUrl(prPhoto) ? (
                    <img
                      src={prPhoto}
                      alt={prName || 'Speaker preview'}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
                        prPhotoPos === 'bottom'
                          ? 'object-bottom'
                          : prPhotoPos === 'center'
                            ? 'object-center'
                            : 'object-top'
                      }`}
                    />
                  ) : (
                    getInitials(prName || 'SP')
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={prPhotoBusy}
                      onClick={() => prPhotoInputRef.current?.click()}
                      className="flex-1 py-1 px-2 rounded border border-[#D99B26]/50 bg-[#D99B26]/15 hover:bg-[#D99B26]/25 text-[#F5CB70] text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {prPhotoBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <ImageUp className="w-3 h-3" />
                      )}
                      {prPhotoBusy ? 'Processing…' : prPhoto ? 'Change Photo' : 'Upload Photo'}
                    </button>
                    {prPhoto && (
                      <button
                        type="button"
                        onClick={() => setPrPhoto('')}
                        className="px-1.5 py-1 rounded border border-white/12 bg-[#161A22] text-slate-300 hover:text-red-300 text-[10px] cursor-pointer"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={prPhoto.startsWith('data:') ? '' : prPhoto}
                    onChange={(e) => setPrPhoto(e.target.value)}
                    placeholder={prPhoto.startsWith('data:') ? 'Uploaded image saved (paste URL to replace)' : 'Or paste photo https:// URL…'}
                    className="w-full bg-[#13161C] border border-white/10 rounded px-1.5 py-0.5 text-[9px] text-slate-200 placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <input
                  type="text"
                  value={prName}
                  onChange={(e) => setPrName(e.target.value)}
                  placeholder="Speaker name…"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={prRole}
                  onChange={(e) => setPrRole(e.target.value)}
                  placeholder="Role / Title (e.g. Senior Pastor)"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={prHeading}
                  onChange={(e) => setPrHeading(e.target.value)}
                  placeholder="Sermon heading (optional)"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={prRef}
                  onChange={(e) => setPrRef(e.target.value)}
                  placeholder="Key scripture ref (optional)"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
                />
              </div>

              {/* Card Style */}
              <div className="space-y-1">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 block">
                  Card Style
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {([
                    { id: 'broadcast-plate', label: 'Plate' },
                    { id: 'glass-ribbon', label: 'Glass' },
                    { id: 'editorial-gold', label: 'Gold' },
                    { id: 'minimal-nameplate', label: 'Min' },
                  ] as const).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPrStyle(st.id)}
                      className={`py-1 rounded border text-[9px] font-medium cursor-pointer ${
                        prStyle === st.id
                          ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                          : 'border-white/10 bg-[#0B0D11] text-slate-400'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo Shape & Framing */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="space-y-0.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">
                    Shape
                  </span>
                  <div className="grid grid-cols-3 gap-0.5">
                    {([
                      { id: 'circle', label: 'Circ' },
                      { id: 'rounded', label: 'Rnd' },
                      { id: 'square', label: 'Sq' },
                    ] as const).map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setPrPhotoShape(sh.id)}
                        className={`py-0.5 rounded border text-[9px] cursor-pointer ${
                          prPhotoShape === sh.id
                            ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                            : 'border-white/10 bg-[#0B0D11] text-slate-400'
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">
                    Framing
                  </span>
                  <div className="grid grid-cols-3 gap-0.5">
                    {([
                      { id: 'top', label: 'Top' },
                      { id: 'center', label: 'Mid' },
                      { id: 'bottom', label: 'Bot' },
                    ] as const).map((fp) => (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => setPrPhotoPos(fp.id)}
                        className={`py-0.5 rounded border text-[9px] cursor-pointer ${
                          prPhotoPos === fp.id
                            ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                            : 'border-white/10 bg-[#0B0D11] text-slate-400'
                        }`}
                      >
                        {fp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Align + Church Tag */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 flex-1">
                  {(['left', 'center', 'right'] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => setPrAlign(al)}
                      className={`flex-1 py-0.5 rounded border text-[9px] capitalize cursor-pointer ${
                        prAlign === al
                          ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                          : 'border-white/10 bg-[#0B0D11] text-slate-400'
                      }`}
                    >
                      {al}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 text-[9px] text-slate-300 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={prShowChurchTag}
                    onChange={(e) => setPrShowChurchTag(e.target.checked)}
                    className="accent-[#D99B26] w-3 h-3"
                  />
                  Church tag
                </label>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={handleSavePreacherProfile}
                  className="py-1.5 rounded border border-[#D99B26]/55 bg-[#D99B26]/16 hover:bg-[#D99B26]/26 text-[#F5CB70] text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  {prEditingId ? 'Save Changes' : 'Save Profile'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleQueuePreacherSlide({
                      id: prEditingId || undefined,
                      name: prName,
                      title: prRole,
                      sermonHeading: prHeading,
                      scriptureRef: prRef,
                      photoUrl: prPhoto,
                      photoShape: prPhotoShape,
                      photoPosition: prPhotoPos,
                      cardStyle: prStyle,
                      align: prAlign,
                      showChurchTag: prShowChurchTag,
                    })
                  }
                  className="py-1.5 rounded border border-white/12 bg-[#161A22] hover:bg-white/10 text-slate-200 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add to Queue
                </button>
              </div>

              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (!prName.trim()) {
                      flashToast('Enter speaker name first');
                      return;
                    }
                    pushLayerSlide(
                      buildPreacherSlide({
                        id: prEditingId || `quick_${Date.now()}`,
                        name: prName.trim(),
                        title: prRole.trim(),
                        sermonHeading: prHeading.trim(),
                        scriptureRef: prRef.trim(),
                        photoUrl: prPhoto,
                        photoShape: prPhotoShape,
                        photoPosition: prPhotoPos,
                        cardStyle: prStyle,
                        align: prAlign,
                        showChurchTag: prShowChurchTag,
                      }),
                      'preacher',
                      `L3 Live: ${prName.trim()}`,
                    );
                  }}
                  className="flex-1 py-1.5 rounded bg-[#DC2626] hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  Go Live L3
                </button>
                {layers.preacher && (
                  <button
                    type="button"
                    onClick={() => removeLayer('preacher')}
                    className="px-2.5 py-1.5 rounded border border-white/12 bg-[#161A22] text-slate-200 hover:text-red-300 text-[11px] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. QUEUE & QUICK SLIDE TAB */}
        {dockTab === 'queue' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => stepQueue(-1)}
                className="py-1.5 rounded bg-[#161A22] border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev Cue
              </button>
              <button
                type="button"
                onClick={() => stepQueue(1)}
                className="py-1.5 rounded bg-[#161A22] border border-white/10 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                Next Cue
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {cues
                .filter((c) => c.kind !== 'camera')
                .map((cue, idx) => {
                  const isLive = state.program.id === `cue_${cue.id}` && state.isLiveVisible;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      disabled={cue.kind === 'note'}
                      onClick={() => triggerQueueCue(cue)}
                      className={`w-full text-left p-2 rounded border cursor-pointer disabled:opacity-50 ${
                        isLive
                          ? 'bg-[#DC2626]/18 border-[#DC2626] text-white'
                          : 'bg-[#13161C] border-white/8 text-slate-200 hover:border-[#D99B26]/55'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                        <span className="uppercase">{cue.kind}</span>
                        <span>#{idx + 1}</span>
                      </div>
                      <p className="text-[11px] font-semibold truncate">{cue.title}</p>
                      {cue.body && (
                        <p className="text-[10px] text-slate-400 line-clamp-1">{cue.body}</p>
                      )}
                    </button>
                  );
                })}
            </div>

            {/* Quick Slide Push */}
            <div className="p-2 rounded border border-white/10 bg-[#13161C] space-y-1.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                Quick Text / Announcement
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(['point', 'quote', 'announcement'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setQKind(k)}
                    className={`py-0.5 rounded border text-[9px] capitalize cursor-pointer ${
                      qKind === k
                        ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                        : 'border-white/10 bg-[#0B0D11] text-slate-400'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="Heading..."
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
              />
              <textarea
                rows={2}
                value={qBody}
                onChange={(e) => setQBody(e.target.value)}
                placeholder="Slide body text..."
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white resize-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!qTitle.trim() && !qBody.trim()) return;
                  const newCue: SermonCue = {
                    id: makeSafeId('cue'),
                    kind: qKind,
                    title: qTitle.trim() || 'Announcement',
                    body: qBody.trim(),
                    subtitle: state.churchName,
                    obsScene: '',
                    cameraId: '',
                  };
                  const nextCues = [...cues, newCue];
                  setCues(nextCues);
                  try {
                    localStorage.setItem('sc_queue', JSON.stringify(nextCues));
                  } catch {
                    // Ignore
                  }
                  relayRef.current?.sendCommand('add_cue', { cue: newCue, goLive: true });
                  triggerQueueCue(newCue);
                  setQTitle('');
                  setQBody('');
                  flashToast('Quick slide LIVE');
                }}
                className="w-full py-1.5 rounded bg-[#D99B26] text-[#0B0D11] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add &amp; Push Live
              </button>
            </div>
          </div>
        )}

        {/* 5. SOCIAL / PRAYER FEED TAB */}
        {dockTab === 'social' && (
          <div className="space-y-2">
            <div className="flex items-center gap-1">
              {(['all', 'approved', 'pending'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSocialFilter(f)}
                  className={`flex-1 py-1 rounded border text-[10px] capitalize cursor-pointer ${
                    socialFilter === f
                      ? 'border-[#D99B26] bg-[#D99B26]/15 text-[#F5CB70] font-semibold'
                      : 'border-white/10 bg-[#13161C] text-slate-400'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="p-2 rounded border border-white/10 bg-[#13161C] space-y-1.5">
              <input
                type="text"
                value={socAuthor}
                onChange={(e) => setSocAuthor(e.target.value)}
                placeholder="Name / Sender..."
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
              />
              <div className="flex gap-1">
                <input
                  type="text"
                  value={socMsg}
                  onChange={(e) => setSocMsg(e.target.value)}
                  placeholder="Prayer request or comment..."
                  className="flex-1 bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!socMsg.trim()) return;
                    const item: SocialItem = {
                      id: makeSafeId('soc'),
                      platform: 'prayer',
                      author: socAuthor.trim() || 'Congregation',
                      handle: '',
                      message: socMsg.trim(),
                      status: 'approved',
                      starred: false,
                      createdAtMs: Date.now(),
                    };
                    saveSocialLocal([item, ...socialItems]);
                    setSocAuthor('');
                    setSocMsg('');
                    flashToast('Added to prayer feed');
                  }}
                  className="px-2.5 rounded bg-[#D99B26] text-[#0B0D11] font-bold cursor-pointer"
                  title="Add message"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {socialItems
                .filter((x) => x.status !== 'dismissed')
                .filter((x) => (socialFilter === 'all' ? true : x.status === socialFilter))
                .map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded border border-white/8 bg-[#13161C] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-white truncate">{item.author}</span>
                      <span className="font-mono text-[9px] uppercase text-slate-400">
                        {item.platform}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-200 leading-snug">{item.message}</p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          pushLayerSlide(
                            {
                              id: `soc_${item.id}`,
                              kind: 'social',
                              title: item.author,
                              body: item.message,
                              subtitle: item.handle || '',
                              platform: item.platform,
                            },
                            'other',
                            `Airing: ${item.author}`,
                          )
                        }
                        className="flex-1 py-1 rounded bg-[#DC2626] hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Air Live
                      </button>
                      {item.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            saveSocialLocal(
                              socialItems.map((x) =>
                                x.id === item.id ? { ...x, status: 'approved' } : x,
                              ),
                            )
                          }
                          className="p-1 rounded border border-white/12 bg-[#161A22] text-emerald-400 cursor-pointer"
                          title="Approve"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* 6. DESIGN (TEMPLATES & BACKGROUNDS) TAB */}
        {dockTab === 'design' && (
          <div className="space-y-2.5">
            {/* Target Section Picker */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Apply Changes To
              </span>
              <div className="grid grid-cols-4 rounded border border-white/10 overflow-hidden bg-[#0B0D11]">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'scripture', label: 'Scripture' },
                  { id: 'songs', label: 'Songs' },
                  { id: 'preacher', label: 'L3' },
                ] as const).map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDesignTarget(t.id)}
                    className={`py-1 text-[10px] font-semibold cursor-pointer ${
                      i > 0 ? 'border-l border-white/10' : ''
                    } ${
                      designTarget === t.id
                        ? 'bg-[#D99B26] text-[#0B0D11]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved Custom Section Templates + Quick Save */}
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                Templates ({sectionTemplates.length})
              </span>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={tplNameDraft}
                  onChange={(e) => setTplNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCurrentTemplate();
                  }}
                  placeholder="Save current look as template…"
                  className="flex-1 bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[10px] text-white"
                />
                <button
                  type="button"
                  onClick={handleSaveCurrentTemplate}
                  className="px-2 py-1 rounded border border-[#D99B26]/50 bg-[#D99B26]/16 hover:bg-[#D99B26]/28 text-[#F5CB70] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title="Save current layout, style & background as a reusable template"
                >
                  <Save className="w-2.5 h-2.5" />
                  Save
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {sectionTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplatePreset(tpl)}
                    className="p-1.5 rounded border border-white/10 bg-[#13161C] hover:border-[#D99B26] text-left cursor-pointer"
                  >
                    <p className="text-[10px] font-semibold text-white truncate">{tpl.name}</p>
                    <p className="text-[9px] font-mono text-slate-400 capitalize truncate">
                      {tpl.theme.layout.replace('-', ' ')} · {tpl.target}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Layout */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Layout
              </span>
              <div className="grid grid-cols-3 gap-1">
                {LAYOUTS.map((lo) => (
                  <button
                    key={lo.id}
                    type="button"
                    onClick={() => applyDesignLayout(lo.id)}
                    className={`py-1 rounded border text-[10px] font-medium cursor-pointer ${
                      (designTarget === 'all'
                        ? state.theme.layout
                        : (state.sectionThemes?.[designTarget] || state.theme).layout) === lo.id
                        ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                        : 'border-white/10 bg-[#13161C] text-slate-300'
                    }`}
                  >
                    {lo.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1 pt-0.5">
                {L3_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      commitLive(
                        (p) => ({
                          ...p,
                          theme: { ...p.theme, lowerThirdStyle: st.id },
                        }),
                        'set_lower_third_style',
                        { style: st.id },
                      )
                    }
                    className="py-0.5 rounded border border-white/10 bg-[#0B0D11] hover:border-[#D99B26]/60 text-[9px] text-slate-300 cursor-pointer"
                  >
                    L3: {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transitions */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Transition
              </span>
              <div className="grid grid-cols-4 gap-1">
                {TRANSITIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      commitLive(
                        (p) => ({
                          ...p,
                          theme: { ...p.theme, transition: tr.id },
                        }),
                        'set_transition',
                        { transition: tr.id },
                      )
                    }
                    className={`py-1 rounded border text-[9px] font-medium cursor-pointer ${
                      state.theme.transition === tr.id
                        ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70]'
                        : 'border-white/10 bg-[#13161C] text-slate-300'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Background Gallery (Built-in + Custom Photo Upload!) */}
            <div className="space-y-1.5">
              <input
                ref={bgPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadCustomBgPhoto(e.target.files?.[0])}
                className="hidden"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Backgrounds ({filteredBgs.length})
                </span>
                <button
                  type="button"
                  disabled={bgPhotoBusy}
                  onClick={() => bgPhotoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#D99B26]/50 bg-[#D99B26]/16 hover:bg-[#D99B26]/28 text-[#F5CB70] text-[9px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {bgPhotoBusy ? (
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  ) : (
                    <ImageUp className="w-2.5 h-2.5" />
                  )}
                  {bgPhotoBusy ? 'Uploading…' : 'Upload Photo BG'}
                </button>
              </div>
              <div className="flex gap-1 text-[9px]">
                {(['all', 'custom', 'motion', 'photo', 'key'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBgCategory(c)}
                    className={`px-1.5 py-0.5 rounded capitalize cursor-pointer border ${
                      bgCategory === c
                        ? 'border-[#D99B26] bg-[#D99B26]/16 text-[#F5CB70] font-bold'
                        : 'border-white/8 bg-[#0B0D11] text-slate-400 hover:text-white'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {filteredBgs.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => applyDesignBackground(bg.id, bg.name)}
                    className={`relative aspect-video rounded overflow-hidden border cursor-pointer ${
                      state.theme.backgroundId === bg.id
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
                      <img src={bg.imageUrl} alt={bg.name} className="w-full h-full object-cover" />
                    )}
                    {bg.patternCss && (
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ backgroundImage: bg.patternCss }}
                      />
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5 text-[8px] text-white truncate block">
                      {bg.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7. STAGE TIMER & ALERTS TAB */}
        {dockTab === 'stage' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded border border-white/10 bg-[#13161C] space-y-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                Stage Monitor Alert
              </span>
              <textarea
                rows={2}
                value={stageMsgDraft}
                onChange={(e) => setStageMsgDraft(e.target.value)}
                placeholder="Message to pastor / worship team..."
                className="w-full bg-[#0B0D11] border border-white/10 rounded px-2 py-1 text-[11px] text-white resize-none"
              />
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    commitLive(
                      (p) => ({ ...p, stageMessage: stageMsgDraft.trim() }),
                      'stage_message',
                      { message: stageMsgDraft.trim() },
                    );
                    flashToast('Stage alert sent');
                  }}
                  className="flex-1 py-1.5 rounded bg-[#D99B26] text-[#0B0D11] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  Send Alert
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageMsgDraft('');
                    commitLive((p) => ({ ...p, stageMessage: '' }), 'stage_message', {
                      message: '',
                    });
                    flashToast('Alert cleared');
                  }}
                  className="px-2.5 py-1.5 rounded border border-white/12 bg-[#161A22] text-slate-300 text-[11px] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              {state.stageMessage && (
                <p className="text-[10px] text-[#E4B352] font-mono truncate">
                  Active: {state.stageMessage}
                </p>
              )}
            </div>

            <div className="p-2.5 rounded border border-white/10 bg-[#13161C] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Sermon Countdown Timer
                </span>
                <span className="text-[11px] font-mono text-[#E4B352] tabular-nums">
                  {timerMins} min
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[5, 10, 15, 20, 30, 45].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTimerMins(m)}
                    className={`py-1 rounded border text-[10px] font-mono cursor-pointer ${
                      timerMins === m
                        ? 'border-[#D99B26] bg-[#D99B26]/20 text-[#F5CB70] font-bold'
                        : 'border-white/10 bg-[#0B0D11] text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const sec = state.stageTimerPausedSec || timerMins * 60;
                    commitLive(
                      (p) => ({
                        ...p,
                        stageTimerTargetAt: Date.now() + sec * 1000,
                        stageTimerPausedSec: null,
                      }),
                      'stage_timer',
                      { action: 'start', minutes: timerMins, seconds: sec },
                    );
                    flashToast(`Timer started (${Math.ceil(sec / 60)}m)`);
                  }}
                  className="py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  Start
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const rem = state.stageTimerTargetAt
                      ? Math.max(0, Math.ceil((state.stageTimerTargetAt - Date.now()) / 1000))
                      : state.stageTimerPausedSec ?? timerMins * 60;
                    commitLive(
                      (p) => ({
                        ...p,
                        stageTimerTargetAt: null,
                        stageTimerPausedSec: rem,
                      }),
                      'stage_timer',
                      { action: 'pause', minutes: timerMins },
                    );
                    flashToast('Timer paused');
                  }}
                  className="py-1.5 rounded border border-white/12 bg-[#161A22] text-slate-200 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Pause className="w-3 h-3" />
                  Pause
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitLive(
                      (p) => ({
                        ...p,
                        stageTimerTargetAt: null,
                        stageTimerPausedSec: timerMins * 60,
                      }),
                      'stage_timer',
                      { action: 'reset', minutes: timerMins },
                    );
                    flashToast(`Timer reset to ${timerMins}m`);
                  }}
                  className="py-1.5 rounded border border-white/12 bg-[#161A22] text-slate-200 text-[10px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  commitLive(
                    (p) => ({
                      ...p,
                      stageTimerTargetAt: null,
                      stageTimerPausedSec: null,
                    }),
                    'stage_timer',
                    { action: 'clear' },
                  );
                  flashToast('Timer cleared');
                }}
                className="w-full py-1 rounded border border-white/10 text-[10px] text-slate-400 hover:text-white cursor-pointer"
              >
                Clear Timer
              </button>
            </div>

            <div className="p-2 rounded border border-white/8 bg-[#0E1116] text-[10px] text-slate-400 space-y-0.5">
              <div className="flex items-center justify-between">
                <span>Master Visibility</span>
                <button
                  type="button"
                  onClick={() =>
                    commitLive((p) => ({ ...p, isLiveVisible: !p.isLiveVisible }), 'toggle_live')
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#161A22] border border-white/10 text-slate-200 cursor-pointer"
                >
                  {state.isLiveVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {state.isLiveVisible ? 'Showing' : 'Hidden'}
                </button>
              </div>
              <p className="text-[9px] text-slate-500 pt-1">
                Arrow keys: step verses on Bible tab, stanzas on Songs tab, cues on Queue tab.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Toast */}
      {toast && (
        <div className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-md bg-[#13161C] border border-[#D99B26]/60 text-[10px] font-medium text-[#F5CB70] shadow-lg whitespace-nowrap pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
