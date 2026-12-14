import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Grid,
  ImageUp,
  Layers,
  Loader2,
  Lock,
  LogIn,
  Maximize2,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Move,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  UserSquare2,
  X,
  Zap,
} from 'lucide-react';
import {
  makeSafeId,
  type AutomationRule,
  type BibleTranslation,
  type BroadcastState,
  type CameraSource,
  type CustomBackground,
  type LayerTransformMap,
  type LiveLayerKey,
  type LiveLayersMap,
  type LiveLayerTransform,
  type LowerThirdStyle,
  type ObsConnectionInfo,
  type OverlayLayout,
  type OverlayTheme,
  type OverlayTransition,
  type PreacherProfile,
  type RoomPresence,
  type SectionTemplate,
  type SectionThemeMap,
  type SectionThemeTarget,
  type Sermon,
  type SermonCue,
  type SlidePayload,
  type SocialItem,
  type SocialStatus,
  type StageConfig,
  type StudioTab,
  type WorshipSong,
} from './types';
import {
  DEFAULT_CAMERAS,
  PRESET_THEMES,
  STARTER_AUTOMATION_RULES,
  STARTER_SERMONS,
  STARTER_SOCIAL_ITEMS,
} from './lib/templates';
import {
  BUNDLED_TRANSLATIONS,
  isBundledBibleFull,
  mergeTranslationsWithBundled,
  type BundledBibleId,
} from './lib/bibleData';
import {
  BIBLES_SYNC_KEY,
  HIDDEN_BUNDLED_KEY,
  deleteImportedBible,
  hydrateBundledBible,
  loadHiddenBundledIds,
  loadImportedBibles,
  saveHiddenBundledIds,
  saveImportedBible,
} from './lib/bibleStore';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { auth, isFirestoreOfflineError, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  createSocialItemCloud,
  deleteAutomationRuleCloud,
  deleteSermonCloud,
  deleteSocialItemCloud,
  deleteThemeCloud,
  ensureUserRootDocs,
  fetchAutomationRules,
  fetchSocialItems,
  fetchUserSermons,
  fetchUserThemes,
  restoreSermonCloud,
  saveAutomationRuleCloud,
  saveSermonCloud,
  saveThemeCloud,
  subscribeCloudRoom,
  toggleAutomationRuleCloud,
  updateChurchNameCloud,
  updateCloudRoomPin,
  updateSocialStarCloud,
  updateSocialStatusCloud,
  upsertCloudRoomState,
} from './lib/firestoreService';
import { obsController } from './lib/obsClient';
import { BroadcastRelayClient } from './lib/broadcastRelay';
import {
  BUNDLED_SONGS,
  deleteOfflineSong,
  loadOfflineSongs,
  saveOfflineSong,
} from './lib/songStore';
import { isSafeImageUrl, processPortraitImage } from './lib/imageUtils';
import {
  inferLiveLayer,
  loadCustomBackgrounds,
  loadSectionTemplates,
  loadSectionThemes,
  saveCustomBackgrounds,
  saveSectionTemplates,
  saveSectionThemes,
  toBackgroundTemplate,
} from './lib/customStudioStore';
import {
  clampLayerTransform,
  LayeredOverlayStage,
  resolveLayerTheme,
} from './components/LayeredOverlayStage';
import { LayerPositionControls } from './components/LayerPositionControls';
import { ScriptureDeck } from './components/ScriptureDeck';
import { SongsDeck } from './components/SongsDeck';
import { PreacherDeck, STARTER_PREACHER_PROFILES } from './components/PreacherDeck';
import { SermonDatabase } from './components/SermonDatabase';
import { ThemeDesigner } from './components/ThemeDesigner';
import { TemplateBgStudio } from './components/TemplateBgStudio';
import { SocialFeedDeck } from './components/SocialFeedDeck';
import { AutomationDeck } from './components/AutomationDeck';
import { StageSettingsDeck } from './components/StageSettingsDeck';
import { RemoteSyncPanel } from './components/RemoteSyncPanel';
import { OverlayOutputView } from './components/OverlayOutputView';
import { DEFAULT_STAGE_CONFIG, StageOutputView } from './components/StageOutputView';
import { MobileRemoteView } from './components/MobileRemoteView';
import { ObsDockView } from './components/ObsDockView';
import { ViewerSubmitView } from './components/ViewerSubmitView';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Ignore storage issues
  }
  return fallback;
}

const INITIAL_PROGRAM: SlidePayload = {
  id: 'v_KJV_Psalms_23_1',
  kind: 'verse',
  title: 'Psalms 23:1',
  body: 'The LORD is my shepherd; I shall not want.',
  subtitle: 'KJV · King James Version',
  verseNumber: 1,
  translationCode: 'KJV',
  secondaryBody: 'Yahweh is my shepherd; I shall lack nothing.',
  secondaryLabel: 'WEB · World English Bible',
};

const INITIAL_PREVIEW: SlidePayload = {
  id: 'v_KJV_Psalms_23_2',
  kind: 'verse',
  title: 'Psalms 23:2',
  body: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
  subtitle: 'KJV · King James Version',
  verseNumber: 2,
  translationCode: 'KJV',
  secondaryBody: 'He makes me lie down in green pastures. He leads me beside still waters.',
  secondaryLabel: 'WEB · World English Bible',
};

const NAV_ITEMS: Array<{ id: StudioTab; label: string; icon: typeof BookOpen }> = [
  { id: 'scripture', label: 'Scripture', icon: BookOpen },
  { id: 'songs', label: 'Songs', icon: Music },
  { id: 'preacher', label: 'Preacher L3', icon: UserSquare2 },
  { id: 'studio-templates', label: 'Templates & BGs', icon: Layers },
  { id: 'sermons', label: 'Sermons', icon: FileText },
  { id: 'themes', label: 'Themes', icon: Palette },
  { id: 'social', label: 'Social Feed', icon: MessageSquare },
  { id: 'automation', label: 'Automation', icon: Zap },
  { id: 'stage', label: 'Stage & Settings', icon: Monitor },
  { id: 'remote', label: 'Remote & Sync', icon: Smartphone },
];

export default function App() {
  // Check standalone route query parameters (?mode=overlay|stage|remote|dock|submit)
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const routeMode = urlParams.get('mode');
  const routeRoom = (urlParams.get('room') || 'MAIN01').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const routePin = (urlParams.get('pin') || '').replace(/[^0-9]/g, '');

  if (routeMode === 'overlay') {
    return <OverlayOutputView roomCode={routeRoom || 'MAIN01'} />;
  }
  if (routeMode === 'stage') {
    return <StageOutputView roomCode={routeRoom || 'MAIN01'} />;
  }
  if (routeMode === 'remote') {
    return <MobileRemoteView initialRoomCode={routeRoom || 'MAIN01'} initialPin={routePin} />;
  }
  if (routeMode === 'dock') {
    return <ObsDockView initialRoomCode={routeRoom || 'MAIN01'} initialPin={routePin} />;
  }
  if (routeMode === 'submit') {
    return <ViewerSubmitView roomCode={routeRoom || 'MAIN01'} />;
  }

  return <StudioConsole />;
}

function StudioConsole() {
  const [inlineMode, setInlineMode] = useState<'none' | 'overlay' | 'stage' | 'remote' | 'dock' | 'submit'>('none');
  const [activeTab, setActiveTab] = useState<StudioTab>('scripture');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [monitorsCollapsed, setMonitorsCollapsed] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [copiedTop, setCopiedTop] = useState(false);
  const [downloadingPluginZip, setDownloadingPluginZip] = useState(false);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);

  // Room credentials
  const [roomCode, setRoomCode] = useState<string>(() => {
    const existing = localStorage.getItem('sc_room_code');
    if (existing && /^[A-Z0-9]{4,16}$/.test(existing)) return existing;
    const fresh = generateRoomCode();
    localStorage.setItem('sc_room_code', fresh);
    return fresh;
  });
  const [remotePin, setRemotePin] = useState<string>(() => {
    const existing = localStorage.getItem('sc_remote_pin');
    if (existing && /^[0-9]{4,12}$/.test(existing)) return existing;
    const fresh = String(1000 + Math.floor(Math.random() * 9000));
    localStorage.setItem('sc_remote_pin', fresh);
    return fresh;
  });
  const [churchName, setChurchName] = useState<string>(() => {
    const saved = loadLocal<string>('sc_church_name', 'Nyakisi RGC');
    return !saved || saved === 'Grace Sanctuary' ? 'Nyakisi RGC' : saved;
  });

  // Bible library (bundled full 66-book + IndexedDB imported translations, with removable versions)
  const [importedTranslations, setImportedTranslations] = useState<BibleTranslation[]>([]);
  const [hiddenBundledIds, setHiddenBundledIds] = useState<string[]>(() =>
    loadHiddenBundledIds(),
  );
  const [hydratingBibleIds, setHydratingBibleIds] = useState<string[]>([]);
  const translations = useMemo(
    () => mergeTranslationsWithBundled(importedTranslations, hiddenBundledIds),
    [importedTranslations, hiddenBundledIds],
  );
  const [activeTransId, setActiveTransId] = useState<string>(
    () => mergeTranslationsWithBundled([], loadHiddenBundledIds())[0]?.id || 'kjv',
  );
  const [secondaryTransId, setSecondaryTransId] = useState<string>(() => {
    const visible = mergeTranslationsWithBundled([], loadHiddenBundledIds());
    return visible.some((t) => t.id === 'web') ? 'web' : '';
  });

  // Offline song library (bundled public-domain hymns + IndexedDB saved/downloaded songs)
  const [savedSongs, setSavedSongs] = useState<WorshipSong[]>([]);
  const allSongs = useMemo(
    () => [...savedSongs, ...BUNDLED_SONGS],
    [savedSongs],
  );

  // Broadcast live state & simultaneous multi-layer output
  const [program, setProgram] = useState<SlidePayload>(INITIAL_PROGRAM);
  const [preview, setPreview] = useState<SlidePayload>(INITIAL_PREVIEW);
  const [liveLayers, setLiveLayers] = useState<LiveLayersMap>(() => ({
    scripture: { slide: INITIAL_PROGRAM, visible: true, updatedAt: Date.now() },
  }));
  const [layerTransforms, setLayerTransforms] = useState<LayerTransformMap>(() =>
    loadLocal<LayerTransformMap>('sc_layer_transforms', {}),
  );
  const [moveLayersEnabled, setMoveLayersEnabled] = useState(true);
  const [selectedStageLayer, setSelectedStageLayer] = useState<LiveLayerKey | null>(null);
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [stageZoom100, setStageZoom100] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem('sc_layer_transforms', JSON.stringify(layerTransforms));
    } catch {
      // Ignore storage quota error
    }
  }, [layerTransforms]);
  const [activeTheme, setActiveTheme] = useState<OverlayTheme>(() =>
    loadLocal('sc_active_theme', PRESET_THEMES[0]),
  );
  const [savedThemes, setSavedThemes] = useState<OverlayTheme[]>(() =>
    loadLocal('sc_saved_themes', []),
  );
  const [customBackgrounds, setCustomBackgrounds] = useState<CustomBackground[]>(() =>
    loadCustomBackgrounds(),
  );
  const [sectionTemplates, setSectionTemplates] = useState<SectionTemplate[]>(() =>
    loadSectionTemplates(),
  );
  const [sectionThemes, setSectionThemes] = useState<SectionThemeMap>(() =>
    loadSectionThemes(),
  );
  const customBgTemplates = useMemo(
    () => customBackgrounds.map(toBackgroundTemplate),
    [customBackgrounds],
  );
  useEffect(() => {
    saveCustomBackgrounds(customBackgrounds);
  }, [customBackgrounds]);
  useEffect(() => {
    saveSectionTemplates(sectionTemplates);
  }, [sectionTemplates]);
  useEffect(() => {
    saveSectionThemes(sectionThemes);
  }, [sectionThemes]);

  // Cross-tab & offline sync when OBS Dock edits profiles, custom backgrounds, templates, or Bibles
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'sc_preacher_profiles') {
        setPreacherProfiles(loadLocal('sc_preacher_profiles', STARTER_PREACHER_PROFILES));
      } else if (ev.key === 'sc_custom_backgrounds') {
        setCustomBackgrounds(loadCustomBackgrounds());
      } else if (ev.key === 'sc_section_templates') {
        setSectionTemplates(loadSectionTemplates());
      } else if (ev.key === BIBLES_SYNC_KEY) {
        void loadImportedBibles()
          .then((list) => setImportedTranslations(list))
          .catch(() => {});
      } else if (ev.key === HIDDEN_BUNDLED_KEY) {
        setHiddenBundledIds(loadHiddenBundledIds());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const [isLiveVisible, setIsLiveVisible] = useState(true);
  const [isBlackout, setIsBlackout] = useState(false);
  const [isHoldLogo, setIsHoldLogo] = useState(false);
  const [autoLive, setAutoLive] = useState(true);
  const [showSafeGuides, setShowSafeGuides] = useState(false);

  // Stage Confidence Display & Audience Stage Settings
  const [stageConfig, setStageConfig] = useState<StageConfig>(() => {
    const saved = loadLocal<Partial<StageConfig>>('sc_stage_config', {});
    return {
      ...DEFAULT_STAGE_CONFIG,
      ...saved,
      blackoutText:
        !saved.blackoutText || saved.blackoutText === 'GRACE SANCTUARY'
          ? 'NYAKISI RGC'
          : saved.blackoutText,
    };
  });
  const [stageMessage, setStageMessage] = useState('');
  const [stageTimerTargetAt, setStageTimerTargetAt] = useState<number | null>(null);
  const [stageTimerPausedSec, setStageTimerPausedSec] = useState<number | null>(null);
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const [kenBurns, setKenBurns] = useState(true);
  const [revision, setRevision] = useState(1);

  // Multi-camera & OBS state
  const [cameras, setCameras] = useState<CameraSource[]>(() =>
    loadLocal('sc_cameras', DEFAULT_CAMERAS),
  );
  const [activeCameraId, setActiveCameraId] = useState('cam-1');
  const [previewCameraId, setPreviewCameraId] = useState('cam-2');
  const [obsInfo, setObsInfo] = useState<ObsConnectionInfo>(() => obsController.getState());

  // Studio database entities (Sermons, Social, Automation, Service Queue)
  const [sermons, setSermons] = useState<Sermon[]>(() =>
    loadLocal('sc_sermons', STARTER_SERMONS),
  );
  const [socialItems, setSocialItems] = useState<SocialItem[]>(() =>
    loadLocal('sc_social', STARTER_SOCIAL_ITEMS),
  );
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(() =>
    loadLocal('sc_rules', STARTER_AUTOMATION_RULES),
  );
  const [queue, setQueue] = useState<SermonCue[]>(() =>
    loadLocal('sc_queue', STARTER_SERMONS[0].cues),
  );
  const [preacherProfiles, setPreacherProfiles] = useState<PreacherProfile[]>(() =>
    loadLocal('sc_preacher_profiles', STARTER_PREACHER_PROFILES),
  );
  const [preacherDraft, setPreacherDraft] = useState<{
    key: number;
    profile: PreacherProfile;
  } | null>(null);
  const [queueIndex, setQueueIndex] = useState<number>(1);
  const [quickTitleOpen, setQuickTitleOpen] = useState(false);
  const [quickTitleName, setQuickTitleName] = useState('');
  const [quickTitleRole, setQuickTitleRole] = useState('');
  const [quickTitleHeading, setQuickTitleHeading] = useState('');
  const [editingCueId, setEditingCueId] = useState<string | null>(null);
  const [editCueTitle, setEditCueTitle] = useState('');
  const [editCueBody, setEditCueBody] = useState('');
  const [editCueHeading, setEditCueHeading] = useState('');
  const [editCueSubtitle, setEditCueSubtitle] = useState('');
  const [editCueAvatarUrl, setEditCueAvatarUrl] = useState('');
  const [editCuePhotoBusy, setEditCuePhotoBusy] = useState(false);

  // Automation timers
  const [autoClearSec, setAutoClearSec] = useState<number>(0);
  const [autoClearRemaining, setAutoClearRemaining] = useState<number | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopIntervalSec, setLoopIntervalSec] = useState(12);

  // Relay status & real presence counts
  const [relayStatus, setRelayStatus] = useState('connecting');
  const [presence, setPresence] = useState<RoomPresence>({
    studios: 1,
    overlays: 0,
    remotes: 0,
    viewers: 0,
  });

  const relayRef = useRef<BroadcastRelayClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isRemoteCloudUpdateRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 3200);
  }, []);

  // Shareable URLs built cleanly from current origin
  const origin = window.location.origin;
  const overlayUrl = `${origin}/?mode=overlay&room=${roomCode}`;
  const stageUrl = `${origin}/?mode=stage&room=${roomCode}`;
  const dockUrl = `${origin}/?mode=dock&room=${roomCode}&pin=${remotePin}`;
  const remoteUrl = `${origin}/?mode=remote&room=${roomCode}&pin=${remotePin}`;
  const submitUrl = `${origin}/?mode=submit&room=${roomCode}`;

  const activeCamera = cameras.find((c) => c.id === activeCameraId) || cameras[0];
  const activeTrans = translations.find((t) => t.id === activeTransId) || translations[0];

  const runHydrateBundled = async (id: BundledBibleId) => {
    setHydratingBibleIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    try {
      const full = await hydrateBundledBible(id);
      if (full) {
        setImportedTranslations((prev) => {
          const idx = prev.findIndex((x) => x.id === full.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = full;
            return next;
          }
          return [...prev, full];
        });
      }
    } finally {
      setHydratingBibleIds((prev) => prev.filter((x) => x !== id));
    }
  };

  // Hydrate offline IndexedDB Bible & song libraries on mount, and auto-sync full 66-book KJV/WEB/ASV
  useEffect(() => {
    let cancelled = false;
    let hydrateTimer: number | null = null;
    loadImportedBibles()
      .then((stored) => {
        if (cancelled) return;
        setImportedTranslations(stored);

        // Defer large multi-MB Bible downloads briefly so auth and Firestore startup
        // complete without bandwidth contention on slow connections.
        hydrateTimer = window.setTimeout(async () => {
          const hidden = new Set(loadHiddenBundledIds());
          const byId = new Map(stored.map((t) => [t.id, t]));
          const order: BundledBibleId[] = ['kjv', 'web', 'asv'];
          for (const bid of order) {
            if (cancelled || hidden.has(bid)) continue;
            if (isBundledBibleFull(byId.get(bid))) continue;
            await runHydrateBundled(bid);
          }
        }, 1800);
      })
      .catch(() => {});
    loadOfflineSongs().then(setSavedSongs).catch(() => {});
    return () => {
      cancelled = true;
      if (hydrateTimer !== null) window.clearTimeout(hydrateTimer);
    };
  }, []);

  // Persist hidden built-in Bible version preferences
  useEffect(() => {
    saveHiddenBundledIds(hiddenBundledIds);
  }, [hiddenBundledIds]);

  // Keep active & secondary translation IDs valid when versions are removed
  useEffect(() => {
    if (translations.length === 0) return;
    if (!translations.some((t) => t.id === activeTransId)) {
      setActiveTransId(translations[0].id);
    }
    if (secondaryTransId && !translations.some((t) => t.id === secondaryTransId)) {
      setSecondaryTransId('');
    }
  }, [translations, activeTransId, secondaryTransId]);

  // Subscribe to real OBS WebSocket events
  useEffect(() => {
    return obsController.subscribe((info) => {
      setObsInfo(info);
    });
  }, []);

  // Persist lightweight local preferences
  useEffect(() => {
    localStorage.setItem('sc_church_name', JSON.stringify(churchName));
  }, [churchName]);

  useEffect(() => {
    localStorage.setItem('sc_stage_config', JSON.stringify(stageConfig));
  }, [stageConfig]);

  useEffect(() => {
    localStorage.setItem('sc_active_theme', JSON.stringify(activeTheme));
  }, [activeTheme]);

  useEffect(() => {
    localStorage.setItem('sc_cameras', JSON.stringify(cameras.map(({ deviceId: _d, ...rest }) => rest)));
  }, [cameras]);

  useEffect(() => {
    try {
      localStorage.setItem('sc_queue', JSON.stringify(queue));
    } catch {
      // Ignore quota
    }
  }, [queue]);

  useEffect(() => {
    try {
      localStorage.setItem('sc_preacher_profiles', JSON.stringify(preacherProfiles));
    } catch {
      // Ignore quota
    }
  }, [preacherProfiles]);

  useEffect(() => {
    if (!user) {
      localStorage.setItem('sc_sermons', JSON.stringify(sermons));
      localStorage.setItem('sc_saved_themes', JSON.stringify(savedThemes));
      localStorage.setItem('sc_social', JSON.stringify(socialItems));
      localStorage.setItem('sc_rules', JSON.stringify(automationRules));
    }
  }, [user, sermons, savedThemes, socialItems, automationRules]);

  // Firebase Auth listener + one-time bounded cloud fetch
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setCloudLoading(true);
    (async () => {
      try {
        const meta = await ensureUserRootDocs(user, churchName);
        if (cancelled) return;
        setChurchName(meta.churchName);

        const [cloudSermons, cloudThemes, cloudSocial, cloudRules] = await Promise.all([
          fetchUserSermons(user.uid),
          fetchUserThemes(user.uid),
          fetchSocialItems(user.uid),
          fetchAutomationRules(user.uid),
        ]);
        if (cancelled) return;

        if (cloudSermons.length > 0) setSermons(cloudSermons);
        if (cloudThemes.length > 0) setSavedThemes(cloudThemes);
        if (cloudSocial.length > 0) setSocialItems(cloudSocial);
        if (cloudRules.length > 0) setAutomationRules(cloudRules);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          console.warn('Cloud sync temporarily offline; using local studio data.');
          if (!cancelled) showToast('Offline mode — using local studio data until reconnected');
        } else {
          console.error('Cloud load notice:', err);
        }
      } finally {
        if (!cancelled) setCloudLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]);

  // Subscribe to cloud room doc for cross-location signed-in sync
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeCloudRoom(user.uid, 'primary', (snap) => {
      isRemoteCloudUpdateRef.current = true;
      setIsLiveVisible(snap.isLiveVisible);
      setIsBlackout(snap.isBlackout);
      setIsHoldLogo(snap.isHoldLogo);
      if (snap.activeCameraId) setActiveCameraId(snap.activeCameraId);
      if (snap.programTitle || snap.programBody) {
        setProgram((prev) =>
          prev.title === snap.programTitle && prev.body === snap.programBody
            ? prev
            : {
                id: `cloud_${Date.now()}`,
                kind: snap.programKind,
                title: snap.programTitle,
                body: snap.programBody,
                subtitle: snap.programSubtitle,
                secondaryBody: snap.secondaryBody || undefined,
                secondaryLabel: snap.secondaryLabel || undefined,
              },
        );
      }
      window.setTimeout(() => {
        isRemoteCloudUpdateRef.current = false;
      }, 200);
    });
    return unsub;
  }, [authReady, user?.uid]);

  // Automation rule executor
  const runSceneRules = useCallback(
    (camId: string) => {
      for (const r of automationRules) {
        if (!r.enabled || r.triggerType !== 'scene-change') continue;
        if (r.triggerValue && r.triggerValue !== camId && r.triggerValue !== 'any') continue;
        const exec = () => {
          if (r.actionType === 'set-layout') {
            const layout = r.actionValue as OverlayLayout;
            if (['fullscreen', 'lower-third', 'upper-ribbon', 'side-card', 'dual-split'].includes(layout)) {
              setActiveTheme((prev) => ({
                ...prev,
                layout,
                transparentBg: layout === 'lower-third' ? true : prev.backgroundId === 'alpha-transparent',
              }));
            }
          } else if (r.actionType === 'clear-overlay') {
            setIsLiveVisible(false);
          } else if (r.actionType === 'obs-source-show' && r.actionValue) {
            void obsController.setSourceVisibleByName(r.actionValue, true);
          } else if (r.actionType === 'obs-source-hide' && r.actionValue) {
            void obsController.setSourceVisibleByName(r.actionValue, false);
          } else if (r.actionType === 'obs-scene-switch' && r.actionValue) {
            void obsController.setScene(r.actionValue);
          }
        };
        if (r.delaySeconds > 0) window.setTimeout(exec, r.delaySeconds * 1000);
        else exec();
      }
    },
    [automationRules],
  );

  const runLiveVerseRules = useCallback(() => {
    for (const r of automationRules) {
      if (!r.enabled || r.triggerType !== 'verse-live') continue;
      const exec = () => {
        if (r.actionType === 'obs-source-show' && r.actionValue) {
          void obsController.setSourceVisibleByName(r.actionValue, true);
        } else if (r.actionType === 'obs-source-hide' && r.actionValue) {
          void obsController.setSourceVisibleByName(r.actionValue, false);
        } else if (r.actionType === 'obs-scene-switch' && r.actionValue) {
          void obsController.setScene(r.actionValue);
        }
      };
      if (r.delaySeconds > 0) window.setTimeout(exec, r.delaySeconds * 1000);
      else exec();
    }
  }, [automationRules]);

  const cutCameraLive = useCallback(
    (camId: string) => {
      const target = cameras.find((c) => c.id === camId);
      if (!target) return;
      setActiveCameraId(camId);
      if (target.obsScene && obsController.getState().status === 'connected') {
        if (typeof target.transitionMs === 'number') {
          void obsController.setTransitionDuration(target.transitionMs);
        }
        if (target.transitionType) {
          void obsController.setTransitionType(target.transitionType);
        }
        void obsController.setScene(target.obsScene);
      }
      runSceneRules(camId);
    },
    [cameras, runSceneRules],
  );

  const sendToProgram = useCallback(
    (slide: SlidePayload, overrideAutoClearSec?: number, explicitLayer?: LiveLayerKey) => {
      const layerKey = inferLiveLayer(slide, explicitLayer);
      setProgram(slide);
      setLiveLayers((prev) => ({
        ...prev,
        [layerKey]: {
          slide,
          visible: true,
          updatedAt: Date.now(),
        },
      }));
      setIsLiveVisible(true);
      setIsBlackout(false);
      setIsHoldLogo(false);
      setRevision((r) => r + 1);

      if (slide.obsScene && obsController.getState().status === 'connected') {
        void obsController.setScene(slide.obsScene);
      }

      if (slide.kind === 'verse') {
        runLiveVerseRules();
      }

      // Check explicit override, global timer, or automation rule timer
      if (typeof overrideAutoClearSec === 'number') {
        setAutoClearRemaining(overrideAutoClearSec > 0 ? overrideAutoClearSec : null);
        return;
      }
      const ruleTimer = automationRules.find(
        (r) => r.enabled && r.triggerType === 'auto-clear' && r.delaySeconds > 0,
      );
      const effectiveSec =
        autoClearSec > 0
          ? autoClearSec
          : ruleTimer && (!ruleTimer.triggerValue || ruleTimer.triggerValue === activeTheme.layout)
            ? ruleTimer.delaySeconds
            : 0;
      setAutoClearRemaining(effectiveSec > 0 ? effectiveSec : null);
    },
    [autoClearSec, automationRules, activeTheme.layout, runLiveVerseRules],
  );

  const toggleLayerVisibility = useCallback((layer: LiveLayerKey) => {
    setLiveLayers((prev) => {
      const current = prev[layer];
      if (!current) return prev;
      const nextVisible = !current.visible;
      const nextMap: LiveLayersMap = {
        ...prev,
        [layer]: { ...current, visible: nextVisible, updatedAt: Date.now() },
      };
      if (nextVisible) {
        setIsLiveVisible(true);
        setIsBlackout(false);
        setIsHoldLogo(false);
      }
      return nextMap;
    });
    setRevision((r) => r + 1);
  }, []);

  const removeLiveLayer = useCallback((layer: LiveLayerKey) => {
    setLiveLayers((prev) => {
      const next = { ...prev };
      delete next[layer];
      return next;
    });
    setRevision((r) => r + 1);
  }, []);

  const goLiveAllLayers = useCallback(() => {
    setLiveLayers((prev) => {
      const next: LiveLayersMap = {};
      (Object.keys(prev) as LiveLayerKey[]).forEach((k) => {
        const entry = prev[k];
        if (entry) {
          next[k] = { ...entry, visible: true, updatedAt: Date.now() };
        }
      });
      return next;
    });
    setIsLiveVisible(true);
    setIsBlackout(false);
    setIsHoldLogo(false);
    setRevision((r) => r + 1);
  }, []);

  const clearAllLayers = useCallback(() => {
    setLiveLayers((prev) => {
      const next: LiveLayersMap = {};
      (Object.keys(prev) as LiveLayerKey[]).forEach((k) => {
        const entry = prev[k];
        if (entry) {
          next[k] = { ...entry, visible: false };
        }
      });
      return next;
    });
    setRevision((r) => r + 1);
  }, []);

  const updateLayerTransform = useCallback(
    (layer: LiveLayerKey, next: LiveLayerTransform) => {
      const clamped = clampLayerTransform(next);
      setLayerTransforms((prev) => ({ ...prev, [layer]: clamped }));
    },
    [],
  );

  const bringLayerToFront = useCallback((layer: LiveLayerKey) => {
    setLayerTransforms((prev) => {
      const vals = Object.values(prev).map((v) => v?.zIndex ?? 0);
      const maxZ = vals.length > 0 ? Math.max(4, ...vals) : 4;
      const cur = prev[layer] ?? { x: 0, y: 0, scale: 1 };
      return { ...prev, [layer]: clampLayerTransform({ ...cur, zIndex: maxZ + 1 }) };
    });
  }, []);

  const resetLayerTransform = useCallback(
    (layer: LiveLayerKey) => {
      setLayerTransforms((prev) => {
        if (!prev[layer]) return prev;
        const next = { ...prev };
        delete next[layer];
        return next;
      });
      showToast(`Reset ${layer} layer position`);
    },
    [showToast],
  );

  const resetAllLayerTransforms = useCallback(() => {
    setLayerTransforms({});
    showToast('Reset all layer positions to default 1920×1080 layout');
  }, [showToast]);

  const applySectionTheme = useCallback(
    (target: SectionThemeTarget, theme: OverlayTheme, label?: string) => {
      const named: OverlayTheme = label ? { ...theme, name: label } : theme;
      if (target === 'all') {
        setActiveTheme(named);
        setSectionThemes({
          scripture: named,
          songs: named,
          preacher: { ...named, layout: 'lower-third', transparentBg: true },
        });
        showToast(`Applied "${named.name}" to Scripture, Songs & Preacher L3`);
      } else {
        setSectionThemes((prev) => ({
          ...prev,
          [target]: named,
        }));
        if (target === 'scripture') {
          setActiveTheme(named);
        }
        const nice =
          target === 'scripture' ? 'Scripture' : target === 'songs' ? 'Songs' : 'Preacher L3';
        showToast(`Applied "${named.name}" to ${nice}`);
      }
      setRevision((r) => r + 1);
    },
    [showToast],
  );

  const applySectionBackground = useCallback(
    (target: SectionThemeTarget, bgId: string, bgName?: string) => {
      const isAlpha = bgId === 'alpha-transparent';
      const isChroma = bgId === 'chroma-green';
      const patchBg = (base: OverlayTheme): OverlayTheme => ({
        ...base,
        backgroundId: bgId,
        customBgUrl: '',
        customBgCss: undefined,
        transparentBg: isAlpha,
        chromaKey: isChroma,
      });
      if (target === 'all') {
        setActiveTheme((prev) => patchBg(prev));
        setSectionThemes((prev) => ({
          scripture: patchBg(prev.scripture || activeTheme),
          songs: patchBg(prev.songs || activeTheme),
          preacher: patchBg(prev.preacher || { ...activeTheme, layout: 'lower-third' }),
        }));
        showToast(`Set "${bgName || bgId}" background for all sections`);
      } else {
        setSectionThemes((prev) => ({
          ...prev,
          [target]: patchBg(
            prev[target] ||
              (target === 'preacher' ? { ...activeTheme, layout: 'lower-third' } : activeTheme),
          ),
        }));
        if (target === 'scripture') {
          setActiveTheme((prev) => patchBg(prev));
        }
        const nice =
          target === 'scripture' ? 'Scripture' : target === 'songs' ? 'Songs' : 'Preacher L3';
        showToast(`Set "${bgName || bgId}" background for ${nice}`);
      }
      setRevision((r) => r + 1);
    },
    [activeTheme, showToast],
  );

  const clearSectionTheme = useCallback(
    (target: 'scripture' | 'songs' | 'preacher') => {
      setSectionThemes((prev) => {
        const next = { ...prev };
        delete next[target];
        return next;
      });
      setRevision((r) => r + 1);
      const nice =
        target === 'scripture' ? 'Scripture' : target === 'songs' ? 'Songs' : 'Preacher L3';
      showToast(`Reset ${nice} to studio default theme`);
    },
    [showToast],
  );

  const handleToggleDualBible = useCallback(
    (enabled: boolean, nextSecondaryId?: string, updatedSlide?: SlidePayload) => {
      if (typeof nextSecondaryId === 'string') {
        setSecondaryTransId(nextSecondaryId);
      }
      const applyLayout = (base: OverlayTheme): OverlayTheme => {
        if (enabled) {
          if (base.layout === 'lower-third') {
            return { ...base, lowerThirdShowDual: true };
          }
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
      setActiveTheme((prev) => applyLayout(prev));
      setSectionThemes((prev) =>
        prev.scripture ? { ...prev, scripture: applyLayout(prev.scripture) } : prev,
      );
      if (updatedSlide) {
        sendToProgram(updatedSlide, undefined, 'scripture');
      } else {
        setRevision((r) => r + 1);
      }
      showToast(enabled ? 'Dual Bible translation LIVE' : 'Single Bible translation');
    },
    [sendToProgram, showToast],
  );

  const scriptureEffectiveTheme = sectionThemes.scripture || activeTheme;
  const isDualBibleActive =
    scriptureEffectiveTheme.layout === 'dual-split' ||
    (scriptureEffectiveTheme.layout === 'lower-third' &&
      Boolean(scriptureEffectiveTheme.lowerThirdShowDual));

  const buildSlideFromCue = useCallback(
    (cue: SermonCue): SlidePayload => ({
      id: `cue_${cue.id}`,
      kind: cue.kind === 'camera' || cue.kind === 'note' ? 'point' : cue.kind,
      title: cue.title,
      body: cue.body,
      subtitle: cue.subtitle,
      obsScene: cue.obsScene || undefined,
      cameraId: cue.cameraId || undefined,
      avatarUrl: cue.avatarUrl,
      avatarShape: cue.avatarShape,
      avatarPosition: cue.avatarPosition,
      sermonHeading: cue.sermonHeading,
      preacherStyle: cue.preacherStyle,
      preacherAlign: cue.preacherAlign,
      showChurchTag: cue.showChurchTag,
    }),
    [],
  );

  const triggerCue = useCallback(
    (cue: SermonCue, forceLive: boolean) => {
      if (cue.kind === 'note') return;
      if (cue.kind === 'camera') {
        if (cue.cameraId) cutCameraLive(cue.cameraId);
        else if (cue.obsScene) void obsController.setScene(cue.obsScene);
        showToast(`Switched camera: ${cue.title}`);
        return;
      }
      const slide = buildSlideFromCue(cue);
      if (forceLive) {
        sendToProgram(slide);
      } else {
        setPreview(slide);
      }
    },
    [buildSlideFromCue, cutCameraLive, sendToProgram, showToast],
  );

  const startEditQueueCue = useCallback((cue: SermonCue) => {
    setEditingCueId(cue.id);
    setEditCueTitle(cue.title);
    // Split legacy "Lead Pastor · Still Waters..." neatly if sermonHeading is absent
    if (cue.kind === 'lower-third' && !cue.sermonHeading && cue.body.includes(' · ')) {
      const [rolePart, ...restParts] = cue.body.split(' · ');
      setEditCueBody(rolePart.trim());
      setEditCueHeading(restParts.join(' · ').trim());
    } else {
      setEditCueBody(cue.body);
      setEditCueHeading(cue.sermonHeading || '');
    }
    setEditCueSubtitle(cue.subtitle);
    setEditCueAvatarUrl(cue.avatarUrl || '');
    setEditCuePhotoBusy(false);
  }, []);

  const saveEditQueueCue = useCallback(
    (cue: SermonCue, alsoGoLive: boolean) => {
      const nextTitle = editCueTitle.trim() || cue.title;
      const nextBody = editCueBody.trim();
      const nextHeading = editCueHeading.trim();
      const nextSubtitle = editCueSubtitle.trim();
      const isL3 = cue.kind === 'lower-third';
      const updated: SermonCue = {
        ...cue,
        title: nextTitle,
        body: nextBody,
        subtitle: nextSubtitle,
        ...(isL3
          ? {
              sermonHeading: nextHeading || undefined,
              avatarUrl: editCueAvatarUrl.trim() || undefined,
              preacherStyle: cue.preacherStyle || (nextHeading || editCueAvatarUrl.trim() ? 'broadcast-plate' : undefined),
              preacherAlign: cue.preacherAlign || 'left',
              avatarShape: cue.avatarShape || 'circle',
              avatarPosition: cue.avatarPosition || 'top',
              showChurchTag: cue.showChurchTag ?? true,
            }
          : {}),
      };

      setQueue((prev) => prev.map((x) => (x.id === cue.id ? updated : x)));

      // Keep matching sermon cues (e.g., starter Pastor Daniel Okafor) in sync automatically
      setSermons((prev) =>
        prev.map((s) => {
          if (!s.cues.some((c) => c.id === cue.id)) return s;
          return {
            ...s,
            speaker:
              isL3 && (s.speaker === cue.title || cue.id === 'cue_1') ? nextTitle : s.speaker,
            cues: s.cues.map((c) => (c.id === cue.id ? updated : c)),
          };
        }),
      );

      const updatedSlide = buildSlideFromCue(updated);
      if (program.id === `cue_${cue.id}`) {
        setProgram(updatedSlide);
        setRevision((r) => r + 1);
      }
      if (preview.id === `cue_${cue.id}`) {
        setPreview(updatedSlide);
      }

      setEditingCueId(null);

      if (alsoGoLive && updated.kind !== 'note') {
        if (isL3) {
          setActiveTheme((prev) => ({
            ...prev,
            layout: 'lower-third',
            transparentBg: true,
          }));
        }
        sendToProgram(updatedSlide);
        showToast(`Updated & live: ${nextTitle}`);
      } else {
        showToast(`Saved cue: ${nextTitle}`);
      }
    },
    [
      buildSlideFromCue,
      editCueAvatarUrl,
      editCueBody,
      editCueHeading,
      editCueSubtitle,
      editCueTitle,
      preview.id,
      program.id,
      sendToProgram,
      showToast,
    ],
  );

  const openCueInPreacherEditor = useCallback(
    (cue: SermonCue) => {
      let roleText = cue.body;
      let headingText = cue.sermonHeading || '';
      if (!headingText && cue.body.includes(' · ')) {
        const [r, ...rest] = cue.body.split(' · ');
        roleText = r.trim();
        headingText = rest.join(' · ').trim();
      }
      setPreacherDraft({
        key: Date.now(),
        profile: {
          id: `pr_${cue.id}`,
          name: editingCueId === cue.id ? editCueTitle : cue.title,
          title: editingCueId === cue.id ? editCueBody : roleText,
          sermonHeading: editingCueId === cue.id ? editCueHeading : headingText,
          scriptureRef: editingCueId === cue.id ? editCueSubtitle : cue.subtitle,
          photoUrl: editingCueId === cue.id ? editCueAvatarUrl : cue.avatarUrl || '',
          photoShape: cue.avatarShape || 'circle',
          photoPosition: cue.avatarPosition || 'top',
          cardStyle: cue.preacherStyle || 'broadcast-plate',
          align: cue.preacherAlign || 'left',
          showChurchTag: cue.showChurchTag ?? true,
          savedAt: Date.now(),
        },
      });
      setEditingCueId(null);
      setActiveTab('preacher');
      showToast(`Opened "${cue.title}" in Preacher Lower Third editor`);
    },
    [editCueAvatarUrl, editCueBody, editCueHeading, editCueSubtitle, editCueTitle, editingCueId, showToast],
  );

  const stepQueue = useCallback(
    (dir: -1 | 1) => {
      const playable = queue
        .map((c, idx) => ({ c, idx }))
        .filter((x) => x.c.kind !== 'note');
      if (playable.length === 0) return;
      const curPos = playable.findIndex((x) => x.idx === queueIndex);
      const nextPos =
        curPos < 0
          ? 0
          : (curPos + dir + playable.length) % playable.length;
      const chosen = playable[nextPos];
      setQueueIndex(chosen.idx);
      triggerCue(chosen.c, true);
    },
    [queue, queueIndex, triggerCue],
  );

  // Auto-clear countdown effect
  useEffect(() => {
    if (autoClearRemaining === null) return;
    if (autoClearRemaining <= 0) {
      setIsLiveVisible(false);
      setAutoClearRemaining(null);
      return;
    }
    const id = window.setTimeout(() => {
      setAutoClearRemaining((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [autoClearRemaining]);

  // Pre-service auto-advance loop effect
  useEffect(() => {
    if (!loopEnabled || queue.length === 0) return;
    const id = window.setInterval(() => {
      stepQueue(1);
    }, Math.max(5, loopIntervalSec) * 1000);
    return () => window.clearInterval(id);
  }, [loopEnabled, loopIntervalSec, queue.length, stepQueue]);

  // Next slide for Stage Confidence Monitor (prefers distinct Preview, else next playable cue)
  const stageNextSlide: SlidePayload | null = useMemo(() => {
    if (preview && preview.kind !== 'empty' && preview.id !== program.id) {
      return preview;
    }
    const playable = queue.filter((c) => c.kind !== 'note' && c.kind !== 'camera');
    if (playable.length === 0) return null;
    const curCue = queue[queueIndex];
    const pIdx = curCue ? playable.findIndex((x) => x.id === curCue.id) : -1;
    const nextCue = playable[(pIdx + 1) % playable.length];
    if (!nextCue || `cue_${nextCue.id}` === program.id) return null;
    return buildSlideFromCue(nextCue);
  }, [buildSlideFromCue, preview, program.id, queue, queueIndex]);

  // Broadcast state snapshot pushed to OBS Browser Source, Stage Display & Mobile Remotes
  const broadcastState: BroadcastState = useMemo(
    () => ({
      program,
      theme: activeTheme,
      liveLayers,
      layerTransforms,
      sectionThemes,
      customBackgrounds: customBgTemplates,
      isLiveVisible,
      isBlackout,
      isHoldLogo,
      churchName,
      activeCameraId,
      activeSceneName: obsInfo.currentScene || activeCamera?.obsScene || '',
      customVideoUrl: customVideoUrl.startsWith('blob:') ? '' : customVideoUrl,
      kenBurns,
      autoClearRemainingSec: autoClearRemaining,
      revision,
      updatedAt: Date.now(),
      nextSlide: stageNextSlide,
      stageMessage,
      stageTimerTargetAt,
      stageTimerPausedSec,
      stageConfig,
    }),
    [
      program,
      activeTheme,
      liveLayers,
      layerTransforms,
      sectionThemes,
      customBgTemplates,
      isLiveVisible,
      isBlackout,
      isHoldLogo,
      churchName,
      activeCameraId,
      obsInfo.currentScene,
      activeCamera?.obsScene,
      customVideoUrl,
      kenBurns,
      autoClearRemaining,
      revision,
      stageNextSlide,
      stageMessage,
      stageTimerTargetAt,
      stageTimerPausedSec,
      stageConfig,
    ],
  );

  // Cache snapshot locally for same-browser overlay instant paint
  useEffect(() => {
    try {
      localStorage.setItem(`sanctuarycast_live_${roomCode}`, JSON.stringify(broadcastState));
    } catch {
      // Ignore quota
    }
    relayRef.current?.sendState(broadcastState, queue, cameras, obsInfo.scenes);
  }, [broadcastState, queue, cameras, obsInfo.scenes, roomCode]);

  // Debounced Firestore Cloud Room push (quota-efficient >= 1.2s)
  useEffect(() => {
    if (!user || isRemoteCloudUpdateRef.current) return;
    const timer = window.setTimeout(() => {
      void upsertCloudRoomState(user.uid, 'primary', {
        roomCode,
        remotePin,
        label: churchName,
        activeCameraId,
        activeSceneName: obsInfo.currentScene || activeCamera?.obsScene || '',
        isLiveVisible,
        isBlackout,
        isHoldLogo,
        activeThemeId: activeTheme.id,
        programTitle: program.title,
        programBody: program.body,
        programSubtitle: program.subtitle,
        programKind: program.kind,
        secondaryBody: program.secondaryBody || '',
        secondaryLabel: program.secondaryLabel || '',
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    user,
    roomCode,
    remotePin,
    churchName,
    activeCameraId,
    obsInfo.currentScene,
    activeCamera?.obsScene,
    isLiveVisible,
    isBlackout,
    isHoldLogo,
    activeTheme.id,
    program.title,
    program.body,
    program.subtitle,
    program.kind,
    program.secondaryBody,
    program.secondaryLabel,
  ]);

  // Stable refs for WS command callback
  const handlersRef = useRef({
    stepQueue,
    triggerCue,
    sendToProgram,
    toggleLayerVisibility,
    removeLiveLayer,
    goLiveAllLayers,
    clearAllLayers,
    updateLayerTransform,
    resetLayerTransform,
    resetAllLayerTransforms,
    applySectionTheme,
    applySectionBackground,
    handleToggleDualBible,
    cutCameraLive,
    queue,
    user,
    showToast,
  });
  handlersRef.current = {
    stepQueue,
    triggerCue,
    sendToProgram,
    toggleLayerVisibility,
    removeLiveLayer,
    goLiveAllLayers,
    clearAllLayers,
    updateLayerTransform,
    resetLayerTransform,
    resetAllLayerTransforms,
    applySectionTheme,
    applySectionBackground,
    handleToggleDualBible,
    cutCameraLive,
    queue,
    user,
    showToast,
  };

  // Mount Studio WebSocket Relay
  useEffect(() => {
    const client = new BroadcastRelayClient('studio', roomCode, remotePin, {
      onStatus: (st) => setRelayStatus(st),
      onPresence: (p) => setPresence(p),
      onRemoteCommand: (command, payload) => {
        const h = handlersRef.current;
        if (command === 'next_cue') h.stepQueue(1);
        else if (command === 'prev_cue') h.stepQueue(-1);
        else if (command === 'toggle_live') setIsLiveVisible((v) => !v);
        else if (command === 'toggle_blackout') setIsBlackout((v) => !v);
        else if (command === 'toggle_logo') {
          setIsHoldLogo((v) => !v);
          setIsBlackout(false);
        } else if (command === 'toggle_layer' && typeof payload.layer === 'string') {
          h.toggleLayerVisibility(payload.layer as LiveLayerKey);
        } else if (command === 'remove_layer' && typeof payload.layer === 'string') {
          h.removeLiveLayer(payload.layer as LiveLayerKey);
        } else if (command === 'live_all_layers') {
          h.goLiveAllLayers();
        } else if (command === 'clear_all_layers') {
          h.clearAllLayers();
        } else if (
          command === 'set_layer_transform' &&
          typeof payload.layer === 'string' &&
          payload.transform &&
          typeof payload.transform === 'object'
        ) {
          const t = payload.transform as Partial<LiveLayerTransform>;
          h.updateLayerTransform(payload.layer as LiveLayerKey, {
            x: Number(t.x ?? 0),
            y: Number(t.y ?? 0),
            scale: Number(t.scale ?? 1),
            ...(typeof t.zIndex === 'number' ? { zIndex: t.zIndex } : {}),
          });
        } else if (command === 'reset_layer_transform' && typeof payload.layer === 'string') {
          h.resetLayerTransform(payload.layer as LiveLayerKey);
        } else if (command === 'reset_all_layer_transforms') {
          h.resetAllLayerTransforms();
        } else if (command === 'goto_cue') {
          const idx = Number(payload.index);
          const target = h.queue[idx];
          if (target) {
            setQueueIndex(idx);
            h.triggerCue(target, true);
          }
        } else if (command === 'add_cue' && payload.cue && typeof payload.cue === 'object') {
          const newCue = payload.cue as SermonCue;
          setQueue((prev) => [...prev, newCue]);
          if (payload.goLive) h.triggerCue(newCue, true);
        } else if (command === 'switch_camera' && typeof payload.cameraId === 'string') {
          h.cutCameraLive(payload.cameraId);
        } else if (command === 'set_layout' && typeof payload.layout === 'string') {
          const layout = payload.layout as OverlayLayout;
          const target = (payload.target as SectionThemeTarget) || 'all';
          const patchLayout = (prev: OverlayTheme): OverlayTheme => ({
            ...prev,
            layout,
            transparentBg: layout === 'lower-third' ? true : prev.backgroundId === 'alpha-transparent',
          });
          if (target === 'all') {
            setActiveTheme(patchLayout);
            setSectionThemes((prev) => ({
              ...prev,
              ...(prev.scripture ? { scripture: patchLayout(prev.scripture) } : {}),
              ...(prev.songs ? { songs: patchLayout(prev.songs) } : {}),
            }));
          } else {
            setSectionThemes((prev) => ({
              ...prev,
              [target]: patchLayout(prev[target] || activeTheme),
            }));
            if (target === 'scripture') setActiveTheme(patchLayout);
          }
          setRevision((r) => r + 1);
        } else if (command === 'set_lower_third_style' && typeof payload.style === 'string') {
          const style = payload.style as LowerThirdStyle;
          setActiveTheme((prev) => ({
            ...prev,
            layout: 'lower-third',
            lowerThirdStyle: style,
            transparentBg: prev.layout === 'lower-third' ? prev.transparentBg : true,
          }));
          setSectionThemes((prev) => ({
            ...prev,
            ...(prev.preacher ? { preacher: { ...prev.preacher, lowerThirdStyle: style } } : {}),
            ...(prev.scripture?.layout === 'lower-third'
              ? { scripture: { ...prev.scripture, lowerThirdStyle: style } }
              : {}),
          }));
          setRevision((r) => r + 1);
        } else if (command === 'set_transition' && typeof payload.transition === 'string') {
          const transition = payload.transition as OverlayTransition;
          setActiveTheme((prev) => ({ ...prev, transition }));
          setSectionThemes((prev) => ({
            ...(prev.scripture ? { scripture: { ...prev.scripture, transition } } : {}),
            ...(prev.songs ? { songs: { ...prev.songs, transition } } : {}),
            ...(prev.preacher ? { preacher: { ...prev.preacher, transition } } : {}),
          }));
          setRevision((r) => r + 1);
        } else if (command === 'set_background' && typeof payload.backgroundId === 'string') {
          const target = (payload.target as SectionThemeTarget) || 'all';
          h.applySectionBackground(target, payload.backgroundId, String(payload.name || ''));
        } else if (command === 'apply_section_theme' && payload.theme && typeof payload.theme === 'object') {
          const target = (payload.target as SectionThemeTarget) || 'all';
          h.applySectionTheme(target, payload.theme as OverlayTheme, String(payload.name || ''));
        } else if (command === 'toggle_dual_bible') {
          h.handleToggleDualBible(
            Boolean(payload.enabled),
            typeof payload.secondaryTransId === 'string' ? payload.secondaryTransId : undefined,
            payload.slide ? (payload.slide as SlidePayload) : undefined,
          );
        } else if (command === 'stage_message') {
          setStageMessage(String(payload.message || ''));
        } else if (command === 'stage_timer') {
          const action = String(payload.action || '');
          const mins = Math.max(1, Number(payload.minutes || 15));
          if (action === 'start') {
            const sec = Number(payload.seconds || mins * 60);
            setStageTimerTargetAt(Date.now() + sec * 1000);
            setStageTimerPausedSec(null);
          } else if (action === 'pause') {
            setStageTimerTargetAt((cur) => {
              if (cur) {
                const rem = Math.max(0, Math.ceil((cur - Date.now()) / 1000));
                setStageTimerPausedSec(rem);
              }
              return null;
            });
          } else if (action === 'reset') {
            setStageTimerTargetAt(null);
            setStageTimerPausedSec(mins * 60);
          } else if (action === 'clear') {
            setStageTimerTargetAt(null);
            setStageTimerPausedSec(null);
          }
        } else if (command === 'switch_obs_scene' && typeof payload.sceneName === 'string') {
          void obsController.setScene(payload.sceneName);
        } else if (command === 'push_layer_slide' && payload.slide && typeof payload.slide === 'object') {
          const layer = typeof payload.layer === 'string' ? (payload.layer as LiveLayerKey) : undefined;
          h.sendToProgram(payload.slide as SlidePayload, undefined, layer);
        } else if (command === 'push_slide') {
          const rawKind = String(payload.kind || 'verse');
          const allowedKinds = ['verse', 'point', 'quote', 'lower-third', 'social', 'announcement', 'empty'];
          const kind = (allowedKinds.includes(rawKind) ? rawKind : 'verse') as SlidePayload['kind'];
          const slide: SlidePayload = {
            id: String(payload.id || `rem_${Date.now()}`),
            kind,
            title: String(payload.title || ''),
            body: String(payload.body || ''),
            subtitle: String(payload.subtitle || ''),
            verseNumber: typeof payload.verseNumber === 'number' ? payload.verseNumber : undefined,
            translationCode: typeof payload.translationCode === 'string' ? payload.translationCode : undefined,
            secondaryBody: typeof payload.secondaryBody === 'string' ? payload.secondaryBody : undefined,
            secondaryLabel: typeof payload.secondaryLabel === 'string' ? payload.secondaryLabel : undefined,
            avatarUrl: typeof payload.avatarUrl === 'string' ? payload.avatarUrl : undefined,
            sermonHeading: typeof payload.sermonHeading === 'string' ? payload.sermonHeading : undefined,
            preacherStyle: payload.preacherStyle as SlidePayload['preacherStyle'],
            preacherAlign: payload.preacherAlign as SlidePayload['preacherAlign'],
            showChurchTag: typeof payload.showChurchTag === 'boolean' ? payload.showChurchTag : undefined,
            platform: payload.platform as SlidePayload['platform'],
          };
          const explicitLayer =
            typeof payload.layer === 'string' ? (payload.layer as LiveLayerKey) : undefined;
          h.sendToProgram(slide, undefined, explicitLayer);
        } else if (
          command === 'sync_preacher_profile' &&
          payload.profile &&
          typeof payload.profile === 'object'
        ) {
          const incoming = payload.profile as PreacherProfile;
          if (incoming.id && incoming.name) {
            setPreacherProfiles((prev) => {
              const exists = prev.some((p) => p.id === incoming.id);
              const next = exists
                ? prev.map((p) => (p.id === incoming.id ? incoming : p))
                : [incoming, ...prev];
              try {
                localStorage.setItem('sc_preacher_profiles', JSON.stringify(next));
              } catch {
                // Ignore quota errors
              }
              return next;
            });
          }
        } else if (command === 'delete_preacher_profile' && typeof payload.id === 'string') {
          const targetId = payload.id;
          setPreacherProfiles((prev) => {
            const next = prev.filter((p) => p.id !== targetId);
            try {
              localStorage.setItem('sc_preacher_profiles', JSON.stringify(next));
            } catch {
              // Ignore quota errors
            }
            return next;
          });
        } else if (
          command === 'sync_custom_background' &&
          payload.background &&
          typeof payload.background === 'object'
        ) {
          const bg = payload.background as CustomBackground;
          if (bg.id) {
            setCustomBackgrounds((prev) => {
              const exists = prev.some((x) => x.id === bg.id);
              return exists ? prev.map((x) => (x.id === bg.id ? bg : x)) : [bg, ...prev];
            });
          }
        } else if (
          command === 'sync_section_template' &&
          payload.template &&
          typeof payload.template === 'object'
        ) {
          const tpl = payload.template as SectionTemplate;
          if (tpl.id && tpl.theme) {
            setSectionTemplates((prev) => {
              const exists = prev.some((x) => x.id === tpl.id);
              return exists ? prev.map((x) => (x.id === tpl.id ? tpl : x)) : [tpl, ...prev];
            });
          }
        } else if (command === 'bibles_updated') {
          void loadImportedBibles()
            .then((list) => setImportedTranslations(list))
            .catch(() => {});
          setHiddenBundledIds(loadHiddenBundledIds());
        }
      },
      onViewerSubmission: (sub) => {
        const item: SocialItem = {
          id: makeSafeId('soc'),
          platform: sub.platform,
          author: sub.author,
          handle: sub.handle,
          message: sub.message,
          status: 'pending',
          starred: false,
          createdAtMs: sub.receivedAt || Date.now(),
        };
        setSocialItems((prev) => [item, ...prev]);
        if (handlersRef.current.user) {
          void createSocialItemCloud(handlersRef.current.user.uid, item).catch(() => {});
        }
        handlersRef.current.showToast(`New viewer message from ${sub.author}`);
      },
    });
    relayRef.current = client;
    return () => {
      client.close();
      relayRef.current = null;
    };
  }, [roomCode]);

  // Global broadcast operator keyboard hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        sendToProgram(preview);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepQueue(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepQueue(-1);
      } else if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
        setIsLiveVisible((v) => !v);
      } else if (e.key.toLowerCase() === 'b' && !e.metaKey && !e.ctrlKey) {
        setIsBlackout((v) => !v);
      } else if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) {
        setIsHoldLogo((v) => !v);
        setIsBlackout(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preview, sendToProgram, stepQueue]);

  // Inline full-view previews (no blocked window.open popups inside iframes)
  if (inlineMode === 'overlay') {
    return (
      <OverlayOutputView
        roomCode={roomCode}
        initialState={{ ...broadcastState, customVideoUrl }}
        onExitInline={() => setInlineMode('none')}
      />
    );
  }
  if (inlineMode === 'stage') {
    return (
      <StageOutputView
        roomCode={roomCode}
        initialState={broadcastState}
        onExitInline={() => setInlineMode('none')}
      />
    );
  }
  if (inlineMode === 'remote') {
    return (
      <MobileRemoteView
        initialRoomCode={roomCode}
        initialPin={remotePin}
        onExitInline={() => setInlineMode('none')}
      />
    );
  }
  if (inlineMode === 'dock') {
    return (
      <div className="min-h-screen w-screen bg-[#090B10] text-white flex flex-col lg:flex-row items-stretch justify-center p-4 gap-4">
        <div className="flex-1 max-w-4xl flex flex-col justify-center gap-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Simulated OBS Studio Preview (1920×1080 Browser Source)</span>
            <button
              type="button"
              onClick={() => setInlineMode('none')}
              className="px-3 py-1.5 rounded-md border border-white/15 text-white hover:bg-white/10 cursor-pointer"
            >
              Back to Full Studio
            </button>
          </div>
          <div className="aspect-video w-full rounded-lg overflow-hidden border border-white/12 bg-black">
            <LayeredOverlayStage
              slide={program}
              theme={activeTheme}
              liveLayers={liveLayers}
              layerTransforms={layerTransforms}
              sectionThemes={sectionThemes}
              customBackgrounds={customBgTemplates}
              isLiveVisible={isLiveVisible}
              isBlackout={isBlackout}
              isHoldLogo={isHoldLogo}
              churchName={churchName}
              blackoutText={stageConfig.blackoutText}
              holdSubtitle={stageConfig.holdSubtitle}
              churchLogoUrl={stageConfig.churchLogoUrl}
              holdLogoSize={stageConfig.holdLogoSize}
              showLogoBug={stageConfig.showLogoBug}
              logoBugPosition={stageConfig.logoBugPosition}
              logoBugSize={stageConfig.logoBugSize}
              logoBugOpacity={stageConfig.logoBugOpacity}
              showLogoOnBlackout={stageConfig.showLogoOnBlackout}
              customVideoUrl={customVideoUrl}
              kenBurns={kenBurns}
              isPreviewMonitor
              interactiveMove
              selectedLayer={selectedStageLayer}
              onSelectLayer={setSelectedStageLayer}
              onChangeLayerTransform={(layer, next) => updateLayerTransform(layer, next)}
              onResetLayerTransform={resetLayerTransform}
              revision={revision}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            In OBS Studio, the right-hand panel snaps directly beside your Sources &amp; Audio Mixer via <strong>Docks → Custom Browser Docks…</strong>
          </p>
        </div>
        <div className="w-full lg:w-[340px] h-[680px] lg:h-[calc(100vh-2rem)] rounded-lg overflow-hidden border border-white/15 shrink-0">
          <ObsDockView
            initialRoomCode={roomCode}
            initialPin={remotePin}
            onExitInline={() => setInlineMode('none')}
          />
        </div>
      </div>
    );
  }
  if (inlineMode === 'submit') {
    return <ViewerSubmitView roomCode={roomCode} onExitInline={() => setInlineMode('none')} />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const pendingSocialCount = socialItems.filter((s) => s.status === 'pending').length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0B0D11] text-[#F2F4F8]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Studio Sidebar Rail */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[216px] shrink-0 bg-[#0E1116] border-r border-white/8 flex flex-col justify-between transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0">
          {/* Single-element Brand Wordmark */}
          <div className="h-12 px-4 flex items-center justify-between border-b border-white/8 shrink-0">
            <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              SanctuaryCast
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Workspace Nav */}
          <nav className="p-2.5 space-y-0.5 overflow-y-auto">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1B202A] text-white'
                      : 'text-slate-400 hover:text-white hover:bg-white/4'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#E4B352]' : 'text-slate-500'}`} />
                    <span className="truncate">{label}</span>
                  </span>
                  {id === 'social' && pendingSocialCount > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-[#E4B352]">
                      {pendingSocialCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Studio Meta & Cloud Sync Account */}
        <div className="p-3 border-t border-white/8 space-y-2.5 text-xs">
          <div className="px-2 space-y-1 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>Room</span>
              <span className="font-mono text-[#E4B352] font-semibold tabular-nums">{roomCode}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>OBS Link</span>
              <span className={obsInfo.status === 'connected' ? 'text-emerald-400' : 'text-slate-500'}>
                {obsInfo.status === 'connected' ? 'Connected' : 'Browser Src'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Connected</span>
              <span className="font-mono tabular-nums text-slate-300">
                {presence.overlays} OBS · {presence.remotes} Rem
              </span>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => setActiveTab('remote')}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#151921] border border-white/8 hover:border-white/20 text-left transition-colors cursor-pointer"
            >
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-white truncate">
                  {user.displayName || 'Cloud Synced'}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {cloudLoading ? 'Syncing...' : 'Cloud backup active'}
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  await signInWithGoogle();
                  showToast('Signed in — cloud sync enabled');
                } catch {
                  showToast('Sign-in cancelled — continuing in free local mode');
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#1A1E26] border border-white/12 text-xs font-medium text-white hover:border-[#D99B26]/60 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#E4B352]" />
              Sign In for Cloud
            </button>
          )}

          <p className="text-[10px] text-slate-500 px-2">Free forever · No watermark</p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Strict Clean Top Bar (Breadcrumb + 1 Primary Action) */}
        <header className="h-12 px-4 border-b border-white/8 bg-[#101319] flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap truncate">
              <span className="truncate max-w-[180px]">{churchName}</span>
              <span aria-hidden="true">/</span>
              <span className="text-white font-semibold">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" onInstalledToast={showToast} />
            <button
              type="button"
              disabled={downloadingPluginZip}
              onClick={async () => {
                if (downloadingPluginZip) return;
                setDownloadingPluginZip(true);
                try {
                  const params = new URLSearchParams({
                    room: roomCode,
                    pin: remotePin,
                  });
                  const resp = await fetch(`/api/obs-plugin/download?${params.toString()}`);
                  if (!resp.ok) {
                    const errData = (await resp.json().catch(() => ({}))) as { error?: string };
                    showToast(errData.error || 'Could not package OBS Links ZIP');
                    return;
                  }
                  const blob = await resp.blob();
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = 'SanctuaryCast-OBS-Links.zip';
                  document.body.appendChild(anchor);
                  anchor.click();
                  anchor.remove();
                  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
                  showToast('Downloaded SanctuaryCast-OBS-Links.zip (Control Dock & Browser Source links)');
                } catch {
                  showToast('OBS Links download failed — please try again');
                } finally {
                  setDownloadingPluginZip(false);
                }
              }}
              title="Download ZIP with only your OBS Control Dock link and Browser Source link"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/14 bg-white/6 text-slate-100 text-xs font-medium hover:bg-white/12 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {downloadingPluginZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D99B26]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#D99B26]" />
              )}
              {downloadingPluginZip ? 'Zipping…' : 'OBS Links ZIP'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(overlayUrl).catch(() => {});
                setCopiedTop(true);
                showToast('OBS Browser Source URL copied — paste into OBS Browser Source (1920×1080)');
                window.setTimeout(() => setCopiedTop(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedTop ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedTop ? 'OBS URL Copied' : 'Copy OBS URL'}
            </button>
          </div>
        </header>

        {/* Single Live Broadcast Program (PGM) Monitor + Multi-Layer Live Switcher */}
        <section className="border-b border-white/8 bg-[#0E1116] shrink-0">
          {monitorsCollapsed ? (
            <div className="flex items-center justify-between gap-3 px-4 py-1.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={isLiveVisible && !isBlackout ? 'text-red-400 font-mono font-semibold shrink-0' : 'text-slate-500 font-mono shrink-0'}>
                  {isBlackout ? 'BLACKOUT' : isHoldLogo ? 'LOGO HOLD' : isLiveVisible ? 'ON AIR' : 'CLEAR'}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <div className="flex items-center gap-2 truncate font-mono text-[11px]">
                  {(['scripture', 'songs', 'preacher', 'other'] as LiveLayerKey[]).map((k) => {
                    const entry = liveLayers[k];
                    if (!entry) return null;
                    const label =
                      k === 'scripture' ? 'Scripture' : k === 'songs' ? 'Songs' : k === 'preacher' ? 'Preacher' : 'Cue';
                    return (
                      <span
                        key={k}
                        className={entry.visible && isLiveVisible ? 'text-[#E4B352]' : 'text-slate-500'}
                      >
                        {label}
                        {entry.visible && isLiveVisible ? ' ●' : ' ○'}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goLiveAllLayers}
                  className="px-2.5 py-1 rounded bg-[#DC2626] text-white text-[11px] font-semibold cursor-pointer"
                >
                  All Live
                </button>
                <button
                  type="button"
                  onClick={clearAllLayers}
                  className="px-2.5 py-1 rounded border border-white/12 text-slate-200 text-[11px] cursor-pointer"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorsCollapsed(false)}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white text-[11px] cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  Show Monitor
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 py-3 space-y-2.5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* PROGRAM (PGM · ON AIR) Monitor — Exact 1920x1080 Interactive Stage */}
                <div className="lg:col-span-5 xl:col-span-5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          isBlackout
                            ? 'text-slate-400'
                            : isHoldLogo
                              ? 'text-[#E4B352]'
                              : isLiveVisible && Object.values(liveLayers).some((l) => l?.visible)
                                ? 'text-red-400'
                                : 'text-slate-400'
                        }`}
                      >
                        {isBlackout
                          ? 'LIVE · BLACKOUT'
                          : isHoldLogo
                            ? 'LIVE · HOLD LOGO'
                            : isLiveVisible && Object.values(liveLayers).some((l) => l?.visible)
                              ? 'LIVE · ON AIR'
                              : 'LIVE · CLEAR'}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400 tabular-nums whitespace-nowrap">1920×1080</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {autoClearRemaining !== null && (
                        <span className="text-[#E4B352] tabular-nums">{autoClearRemaining}s</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMoveLayersEnabled((v) => {
                            const next = !v;
                            if (!next) setSelectedStageLayer(null);
                            return next;
                          });
                        }}
                        title={moveLayersEnabled ? 'Lock layer positions on monitor' : 'Enable dragging layers directly on live screen'}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                          moveLayersEnabled
                            ? 'border-[#D99B26]/55 bg-[#D99B26]/14 text-[#F5CB70]'
                            : 'border-white/12 bg-[#161A22] text-slate-400 hover:text-white'
                        }`}
                      >
                        {moveLayersEnabled ? <Move className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                        {moveLayersEnabled ? 'Drag On' : 'Locked'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStageModalOpen(true)}
                        title="Open large 1920×1080 stage canvas to position layers"
                        className="inline-flex items-center gap-1 text-[10px] font-sans text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        <Maximize2 className="w-2.5 h-2.5" />
                        Arrange
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineMode('overlay')}
                        className="text-[10px] font-sans text-slate-400 hover:text-white underline cursor-pointer whitespace-nowrap"
                      >
                        Full Output
                      </button>
                    </div>
                  </div>
                  {/* Strict 16:9 (1920x1080) frame — no conflicting max-h/w-full side pillarboxes */}
                  <div className="w-full flex justify-center">
                    <div
                      className={`relative aspect-video w-full max-w-[464px] rounded-lg overflow-hidden border bg-[#06080C] shadow-[0_12px_32px_rgba(0,0,0,0.55)] ${
                        isLiveVisible && !isBlackout && Object.values(liveLayers).some((l) => l?.visible)
                          ? 'border-[#DC2626]/80'
                          : 'border-white/15'
                      }`}
                    >
                      <LayeredOverlayStage
                        slide={program}
                        theme={activeTheme}
                        liveLayers={liveLayers}
                        layerTransforms={layerTransforms}
                        sectionThemes={sectionThemes}
                        customBackgrounds={customBgTemplates}
                        isLiveVisible={isLiveVisible}
                        isBlackout={isBlackout}
                        isHoldLogo={isHoldLogo}
                        churchName={churchName}
                        blackoutText={stageConfig.blackoutText}
                        holdSubtitle={stageConfig.holdSubtitle}
                        churchLogoUrl={stageConfig.churchLogoUrl}
                        holdLogoSize={stageConfig.holdLogoSize}
                        showLogoBug={stageConfig.showLogoBug}
                        logoBugPosition={stageConfig.logoBugPosition}
                        logoBugSize={stageConfig.logoBugSize}
                        logoBugOpacity={stageConfig.logoBugOpacity}
                        showLogoOnBlackout={stageConfig.showLogoOnBlackout}
                        customVideoUrl={customVideoUrl}
                        kenBurns={kenBurns}
                        isPreviewMonitor
                        showSafeGuides={showSafeGuides}
                        interactiveMove={moveLayersEnabled}
                        selectedLayer={selectedStageLayer}
                        onSelectLayer={setSelectedStageLayer}
                        onChangeLayerTransform={(layer, next) => updateLayerTransform(layer, next)}
                        onResetLayerTransform={resetLayerTransform}
                        revision={revision}
                      />
                    </div>
                  </div>
                </div>

                {/* Simultaneous Multi-Layer Live Switcher */}
                <div className="lg:col-span-4 xl:col-span-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">
                      Live Layers
                      <span className="text-slate-500 font-normal ml-1.5 tabular-nums">
                        {Object.values(liveLayers).filter((l) => l?.visible).length} active
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Object.keys(layerTransforms).length > 0 && (
                        <button
                          type="button"
                          onClick={resetAllLayerTransforms}
                          className="px-2 py-0.5 rounded border border-white/12 bg-[#161A22] hover:bg-white/10 text-slate-300 text-[10px] font-medium cursor-pointer"
                          title="Reset all custom layer positions"
                        >
                          Reset Pos
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={goLiveAllLayers}
                        className="px-2 py-0.5 rounded bg-[#DC2626] hover:bg-red-500 text-white text-[10px] font-semibold cursor-pointer"
                        title="Show all loaded sections simultaneously"
                      >
                        Go Live All
                      </button>
                      <button
                        type="button"
                        onClick={clearAllLayers}
                        className="px-2 py-0.5 rounded border border-white/12 bg-[#161A22] hover:bg-white/10 text-slate-200 text-[10px] font-medium cursor-pointer"
                        title="Hide all layers without deleting their content"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {([
                      { key: 'scripture', label: 'Scripture', icon: BookOpen },
                      { key: 'songs', label: 'Songs', icon: Music },
                      { key: 'preacher', label: 'Preacher L3', icon: UserSquare2 },
                      { key: 'other', label: 'Social / Cue', icon: MessageSquare },
                    ] as Array<{ key: LiveLayerKey; label: string; icon: typeof BookOpen }>).map(
                      ({ key, label, icon: Icon }) => {
                        const entry = liveLayers[key];
                        const active = Boolean(entry?.visible && isLiveVisible && !isBlackout);
                        const isSelected = selectedStageLayer === key && Boolean(entry);
                        const hasMoved = Boolean(
                          layerTransforms[key] &&
                            (layerTransforms[key]!.x !== 0 ||
                              layerTransforms[key]!.y !== 0 ||
                              layerTransforms[key]!.scale !== 1),
                        );
                        return (
                          <div
                            key={key}
                            onClick={() => {
                              if (active) {
                                setMoveLayersEnabled(true);
                                setSelectedStageLayer((cur) => (cur === key ? null : key));
                              }
                            }}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border transition-colors ${
                              active ? 'cursor-pointer' : ''
                            } ${
                              isSelected
                                ? 'bg-[#D99B26]/14 border-[#D99B26]/70'
                                : active
                                  ? 'bg-[#DC2626]/10 border-[#DC2626]/45 hover:border-[#D99B26]/50'
                                  : entry
                                    ? 'bg-[#13161C] border-white/10'
                                    : 'bg-[#0B0D11]/70 border-white/6 opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected
                                    ? 'text-[#E4B352]'
                                    : active
                                      ? 'text-red-400'
                                      : 'text-slate-500'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <span className="font-semibold text-white whitespace-nowrap">
                                    {label}
                                  </span>
                                  <span className="text-slate-600" aria-hidden="true">·</span>
                                  <span
                                    className={`text-[10px] font-mono ${
                                      active
                                        ? 'text-red-400 font-semibold'
                                        : entry
                                          ? 'text-slate-400'
                                          : 'text-slate-600'
                                    }`}
                                  >
                                    {active ? 'Live' : entry ? 'Hidden' : 'Empty'}
                                  </span>
                                  {hasMoved && (
                                    <>
                                      <span className="text-slate-600" aria-hidden="true">·</span>
                                      <span className="text-[10px] text-[#E4B352] font-mono">
                                        Moved
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {entry ? entry.slide.title || entry.slide.body.slice(0, 36) : 'Click any item to go live'}
                                </p>
                              </div>
                            </div>
                            {entry && (
                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {active && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoveLayersEnabled(true);
                                      setSelectedStageLayer((cur) => (cur === key ? null : key));
                                    }}
                                    className={`p-1 rounded border cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11]'
                                        : 'bg-[#161A22] border-white/10 text-slate-400 hover:text-[#E4B352] hover:border-[#D99B26]/40'
                                    }`}
                                    title={`Position & resize ${label}`}
                                    aria-label={`Position ${label}`}
                                  >
                                    <Move className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleLayerVisibility(key)}
                                  className={`px-2 py-1 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-[#161A22] border-white/15 text-slate-200 hover:bg-white/10'
                                      : 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11]'
                                  }`}
                                  title={active ? `Hide only ${label}` : `Show ${label} live`}
                                >
                                  {active ? 'Hide' : 'Show'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (selectedStageLayer === key) setSelectedStageLayer(null);
                                    removeLiveLayer(key);
                                  }}
                                  className="p-1 rounded border border-white/10 bg-[#161A22] text-slate-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                                  title={`Remove only ${label} from live screen`}
                                  aria-label={`Remove ${label} layer`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

              {/* Compact Transport & Layout Console */}
              <div className="lg:col-span-3 xl:col-span-3 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                  <span>MASTER OUTPUT</span>
                  <button
                    type="button"
                    onClick={() => setMonitorsCollapsed(true)}
                    className="inline-flex items-center gap-0.5 text-slate-400 hover:text-white cursor-pointer"
                    title="Collapse monitor for larger workspace"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    Hide
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsLiveVisible((v) => !v)}
                    className={`py-2 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      !isLiveVisible
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                        : 'bg-[#161A22] border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                    title="Master overlay visibility (C)"
                  >
                    {isLiveVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {isLiveVisible ? 'Master Hide' : 'Master Show'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBlackout((v) => !v)}
                    className={`py-2 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      isBlackout
                        ? 'bg-white text-black border-white'
                        : 'bg-[#161A22] border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                    title="Blackout screen (B)"
                  >
                    <Moon className="w-3.5 h-3.5" />
                    Blackout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsHoldLogo((v) => !v);
                      setIsBlackout(false);
                    }}
                    className={`py-2 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      isHoldLogo
                        ? 'bg-[#D99B26]/25 border-[#D99B26] text-[#F5CB70]'
                        : 'bg-[#161A22] border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                    title="Logo hold screen (L)"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Logo Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSafeGuides((v) => !v)}
                    className={`py-2 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      showSafeGuides
                        ? 'bg-white/16 border-white/30 text-white'
                        : 'bg-[#161A22] border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title="Toggle Title-Safe broadcast guides"
                  >
                    <Grid className="w-3.5 h-3.5" />
                    Safe Grid
                  </button>
                </div>

                {/* Quick Full / Lower 3rd / Dual Split Switch */}
                <div className="space-y-1">
                  <div className="grid grid-cols-3 rounded-md border border-white/10 overflow-hidden bg-[#161A22]">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTheme((prev) => ({
                          ...prev,
                          layout: 'fullscreen',
                          transparentBg: prev.backgroundId === 'alpha-transparent',
                        }));
                        setSectionThemes((prev) =>
                          prev.scripture
                            ? {
                                ...prev,
                                scripture: {
                                  ...prev.scripture,
                                  layout: 'fullscreen',
                                  transparentBg: prev.scripture.backgroundId === 'alpha-transparent',
                                },
                              }
                            : prev,
                        );
                      }}
                      className={`py-1.5 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        scriptureEffectiveTheme.layout === 'fullscreen'
                          ? 'bg-[#D99B26] text-[#0B0D11]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Full
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTheme((prev) => ({
                          ...prev,
                          layout: 'lower-third',
                          transparentBg: true,
                        }));
                        setSectionThemes((prev) =>
                          prev.scripture
                            ? {
                                ...prev,
                                scripture: {
                                  ...prev.scripture,
                                  layout: 'lower-third',
                                  transparentBg: true,
                                },
                              }
                            : prev,
                        );
                      }}
                      className={`py-1.5 text-[10px] font-semibold border-l border-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                        scriptureEffectiveTheme.layout === 'lower-third'
                          ? 'bg-[#D99B26] text-[#0B0D11]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Lower 3rd
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleDualBible(!isDualBibleActive)}
                      className={`py-1.5 text-[10px] font-semibold border-l border-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                        isDualBibleActive
                          ? 'bg-[#D99B26] text-[#0B0D11]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                      title="Toggle Dual Bible side-by-side split"
                    >
                      Dual Bible
                    </button>
                  </div>

                  {scriptureEffectiveTheme.layout === 'lower-third' && (
                    <div className="grid grid-cols-4 gap-1">
                      {([
                        { id: 'broadcast-bar', label: 'Bar' },
                        { id: 'cinema-scrim', label: 'Scrim' },
                        { id: 'floating-glass', label: 'Glass' },
                        { id: 'minimal-subtitle', label: 'Sub' },
                      ] as const).map((st) => {
                        const active = (scriptureEffectiveTheme.lowerThirdStyle || 'broadcast-bar') === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setActiveTheme((prev) => ({ ...prev, lowerThirdStyle: st.id }));
                              setSectionThemes((prev) =>
                                prev.scripture
                                  ? { ...prev, scripture: { ...prev.scripture, lowerThirdStyle: st.id } }
                                  : prev,
                              );
                            }}
                            className={`py-1 rounded text-[9px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-white/18 text-[#F5CB70]'
                                : 'bg-[#14171F] text-slate-400 hover:text-white'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <button
                    type="button"
                    onClick={() => setActiveTab('studio-templates')}
                    className="inline-flex items-center gap-1 text-[#E4B352] hover:underline cursor-pointer"
                  >
                    <Layers className="w-3 h-3" />
                    Templates &amp; BGs
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineMode('dock')}
                    className="text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Open OBS Dock
                  </button>
                </div>
              </div>
              </div>

              {/* Selected Layer Precision Position & Scale Strip */}
              {selectedStageLayer &&
                liveLayers[selectedStageLayer]?.visible &&
                isLiveVisible &&
                !isBlackout && (
                  <LayerPositionControls
                    layer={selectedStageLayer}
                    layout={resolveLayerTheme(selectedStageLayer, activeTheme, sectionThemes).layout}
                    transform={layerTransforms[selectedStageLayer]}
                    hasAnyCustom={Object.keys(layerTransforms).length > 0}
                    onChange={(next) => updateLayerTransform(selectedStageLayer, next)}
                    onBringToFront={() => bringLayerToFront(selectedStageLayer)}
                    onResetLayer={() => resetLayerTransform(selectedStageLayer)}
                    onResetAll={resetAllLayerTransforms}
                  />
                )}
            </div>
          )}
        </section>

        {/* Expandable 1920x1080 Interactive Stage Arrange Modal */}
        {stageModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col p-4 gap-3"
            onClick={() => setStageModalOpen(false)}
          >
            <div
              className="w-full max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3 bg-[#13161C] border border-white/12 rounded-lg px-4 py-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-white">Arrange Live Screen</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-300">1920 × 1080</span>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                <span className="text-slate-400 hidden sm:inline">
                  Drag any layer to move · Drag corner to resize · Double-click to reset · Hold Shift to skip center snap
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-md border border-white/12 overflow-hidden bg-[#0B0D11] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setStageZoom100(false)}
                    className={`px-2.5 py-1 font-medium cursor-pointer ${
                      !stageZoom100 ? 'bg-[#D99B26] text-[#0B0D11]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Fit 16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setStageZoom100(true)}
                    className={`px-2.5 py-1 font-medium border-l border-white/10 cursor-pointer tabular-nums ${
                      stageZoom100 ? 'bg-[#D99B26] text-[#0B0D11]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    1:1 (1920×1080)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSafeGuides((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    showSafeGuides
                      ? 'bg-white/16 border-white/30 text-white'
                      : 'bg-[#0B0D11] border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  Safe Grid
                </button>
                <button
                  type="button"
                  onClick={resetAllLayerTransforms}
                  className="px-2.5 py-1 rounded-md border border-white/12 bg-[#0B0D11] hover:bg-white/10 text-slate-200 text-[11px] font-medium cursor-pointer"
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={() => setStageModalOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-white/12 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Done
                </button>
              </div>
            </div>

            {/* Active layer quick selector row */}
            <div
              className="w-full max-w-[1360px] mx-auto flex flex-wrap items-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              {([
                { key: 'scripture', label: 'Scripture' },
                { key: 'songs', label: 'Songs' },
                { key: 'preacher', label: 'Preacher L3' },
                { key: 'other', label: 'Social / Cue' },
              ] as Array<{ key: LiveLayerKey; label: string }>).map(({ key, label }) => {
                const entry = liveLayers[key];
                if (!entry?.visible) return null;
                const isSel = selectedStageLayer === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedStageLayer(key)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#D99B26] border-[#D99B26] text-[#0B0D11] font-semibold'
                        : 'bg-[#13161C] border-white/12 text-slate-200 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
              {selectedStageLayer && liveLayers[selectedStageLayer]?.visible && (
                <div className="flex-1 min-w-[320px]">
                  <LayerPositionControls
                    layer={selectedStageLayer}
                    layout={resolveLayerTheme(selectedStageLayer, activeTheme, sectionThemes).layout}
                    transform={layerTransforms[selectedStageLayer]}
                    hasAnyCustom={Object.keys(layerTransforms).length > 0}
                    onChange={(next) => updateLayerTransform(selectedStageLayer, next)}
                    onBringToFront={() => bringLayerToFront(selectedStageLayer)}
                    onResetLayer={() => resetLayerTransform(selectedStageLayer)}
                    onResetAll={resetAllLayerTransforms}
                  />
                </div>
              )}
            </div>

            {/* Exact 1920x1080 interactive canvas */}
            <div
              className={`flex-1 min-h-0 w-full flex ${
                stageZoom100 ? 'overflow-auto items-start justify-start p-2' : 'items-center justify-center'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="relative rounded-lg overflow-hidden border border-[#D99B26]/50 bg-[#05070A] shadow-[0_24px_80px_rgba(0,0,0,0.75)] shrink-0"
                style={
                  stageZoom100
                    ? { width: 1920, height: 1080 }
                    : {
                        width: 'min(100%, calc((100vh - 180px) * 16 / 9))',
                        aspectRatio: '16 / 9',
                      }
                }
              >
                <LayeredOverlayStage
                  slide={program}
                  theme={activeTheme}
                  liveLayers={liveLayers}
                  layerTransforms={layerTransforms}
                  sectionThemes={sectionThemes}
                  customBackgrounds={customBgTemplates}
                  isLiveVisible={isLiveVisible}
                  isBlackout={isBlackout}
                  isHoldLogo={isHoldLogo}
                  churchName={churchName}
                  blackoutText={stageConfig.blackoutText}
                  holdSubtitle={stageConfig.holdSubtitle}
                  churchLogoUrl={stageConfig.churchLogoUrl}
                  holdLogoSize={stageConfig.holdLogoSize}
                  showLogoBug={stageConfig.showLogoBug}
                  logoBugPosition={stageConfig.logoBugPosition}
                  logoBugSize={stageConfig.logoBugSize}
                  logoBugOpacity={stageConfig.logoBugOpacity}
                  showLogoOnBlackout={stageConfig.showLogoOnBlackout}
                  customVideoUrl={customVideoUrl}
                  kenBurns={kenBurns}
                  isPreviewMonitor
                  showSafeGuides={showSafeGuides}
                  interactiveMove
                  selectedLayer={selectedStageLayer}
                  onSelectLayer={setSelectedStageLayer}
                  onChangeLayerTransform={(layer, next) => updateLayerTransform(layer, next)}
                  onResetLayerTransform={resetLayerTransform}
                  revision={revision}
                />
              </div>
            </div>
          </div>
        )}

        {/* Bottom Workspace + Right Run-of-Show Queue */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <main className="flex-1 min-w-0 h-full overflow-hidden">
            {activeTab === 'scripture' && (
              <ScriptureDeck
                translations={translations}
                activeTransId={activeTransId}
                secondaryTransId={secondaryTransId}
                onChangeActiveTrans={setActiveTransId}
                onChangeSecondaryTrans={setSecondaryTransId}
                hiddenBundledIds={hiddenBundledIds}
                hydratingBibleIds={hydratingBibleIds}
                onHideBundledTranslation={(id) => {
                  if (translations.length <= 1) {
                    showToast('Keep at least one Bible version active');
                    return;
                  }
                  const label = BUNDLED_TRANSLATIONS.find((b) => b.id === id)?.code || id.toUpperCase();
                  setHiddenBundledIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                  showToast(`Removed ${label} from bar · Re-add anytime from Restore or Library`);
                }}
                onRestoreBundledTranslation={(id) => {
                  const bid = id as BundledBibleId;
                  setHiddenBundledIds((prev) => prev.filter((x) => x !== id));
                  setActiveTransId(id);
                  const existing = importedTranslations.find((x) => x.id === id);
                  if (!isBundledBibleFull(existing) && (id === 'kjv' || id === 'web' || id === 'asv')) {
                    void runHydrateBundled(bid);
                  }
                  const label = BUNDLED_TRANSLATIONS.find((b) => b.id === id)?.code || id.toUpperCase();
                  showToast(`Added ${label} (66 books) back to your Bible bar`);
                }}
                onRequestHydrateBundled={(id) => {
                  if (id === 'kjv' || id === 'web' || id === 'asv') {
                    void runHydrateBundled(id);
                  }
                }}
                onImportTranslation={async (t) => {
                  await saveImportedBible(t);
                  setImportedTranslations((prev) => {
                    const idx = prev.findIndex((x) => x.id === t.id);
                    if (idx >= 0) {
                      const next = [...prev];
                      next[idx] = t;
                      return next;
                    }
                    return [...prev, t];
                  });
                  if (BUNDLED_TRANSLATIONS.some((b) => b.id === t.id)) {
                    setHiddenBundledIds((prev) => prev.filter((x) => x !== t.id));
                  }
                  setActiveTransId(t.id);
                }}
                onUpdateTranslation={async (updated) => {
                  await saveImportedBible(updated);
                  setImportedTranslations((prev) =>
                    prev.map((x) => (x.id === updated.id ? updated : x)),
                  );
                }}
                onDeleteTranslation={async (id) => {
                  if (translations.length <= 1) {
                    showToast('Keep at least one Bible version active');
                    return;
                  }
                  if (BUNDLED_TRANSLATIONS.some((b) => b.id === id)) {
                    const label = BUNDLED_TRANSLATIONS.find((b) => b.id === id)?.code || id.toUpperCase();
                    setHiddenBundledIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                    showToast(`Removed ${label} from bar · Re-add anytime`);
                    return;
                  }
                  const removed = translations.find((t) => t.id === id);
                  await deleteImportedBible(id);
                  setImportedTranslations((prev) => prev.filter((x) => x.id !== id));
                  showToast(`Removed ${removed?.code || 'Bible version'}`);
                }}
                autoLive={autoLive}
                onStageSlide={(slide) => {
                  sendToProgram(slide, undefined, 'scripture');
                }}
                onAddCue={(cue) => setQueue((prev) => [...prev, cue])}
                activeSlideId={liveLayers.scripture?.slide.id || program.id}
                previewSlideId={preview.id}
                onShowToast={showToast}
                isDualActive={isDualBibleActive}
                onToggleDualBible={handleToggleDualBible}
              />
            )}

            {activeTab === 'songs' && (
              <SongsDeck
                songs={allSongs}
                onSaveSong={async (song) => {
                  await saveOfflineSong(song);
                  setSavedSongs((prev) => {
                    const idx = prev.findIndex((x) => x.id === song.id);
                    const next =
                      idx >= 0 ? prev.map((x) => (x.id === song.id ? song : x)) : [song, ...prev];
                    return next.sort((a, b) => b.savedAt - a.savedAt);
                  });
                }}
                onDeleteSong={async (id) => {
                  await deleteOfflineSong(id);
                  setSavedSongs((prev) => prev.filter((x) => x.id !== id));
                  showToast('Removed song from offline library');
                }}
                autoLive={autoLive}
                onStageSlide={(slide) => {
                  sendToProgram(slide, undefined, 'songs');
                }}
                onAddCue={(cue) => setQueue((prev) => [...prev, cue])}
                onAddCuesBulk={(newCues) => setQueue((prev) => [...prev, ...newCues])}
                activeSlideId={liveLayers.songs?.slide.id || program.id}
                previewSlideId={preview.id}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'preacher' && (
              <PreacherDeck
                profiles={preacherProfiles}
                activeTheme={sectionThemes.preacher || activeTheme}
                churchName={churchName}
                churchLogoUrl={stageConfig.churchLogoUrl}
                activeSlideId={liveLayers.preacher?.slide.id || program.id}
                incomingDraft={preacherDraft}
                onSaveProfile={(profile) => {
                  setPreacherProfiles((prev) => {
                    const exists = prev.some((p) => p.id === profile.id);
                    return exists
                      ? prev.map((p) => (p.id === profile.id ? profile : p))
                      : [profile, ...prev];
                  });
                }}
                onDeleteProfile={(id) => {
                  setPreacherProfiles((prev) => prev.filter((p) => p.id !== id));
                  showToast('Removed saved preacher profile');
                }}
                onGoLiveLowerThird={(slide, hideSec) => {
                  sendToProgram(slide, hideSec, 'preacher');
                  showToast(`Preacher L3 live (coexists with Scripture & Songs): ${slide.title}`);
                }}
                onSendPreview={(slide) => {
                  sendToProgram(slide, undefined, 'preacher');
                  showToast(`Preacher L3 live: ${slide.title}`);
                }}
                onAddCue={(cue) => setQueue((prev) => [...prev, cue])}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'studio-templates' && (
              <TemplateBgStudio
                activeTheme={activeTheme}
                churchName={churchName}
                customBackgrounds={customBackgrounds}
                sectionTemplates={sectionTemplates}
                sectionThemes={sectionThemes}
                onSaveCustomBackground={(bg) => {
                  setCustomBackgrounds((prev) => {
                    const exists = prev.some((x) => x.id === bg.id);
                    return exists ? prev.map((x) => (x.id === bg.id ? bg : x)) : [bg, ...prev];
                  });
                }}
                onDeleteCustomBackground={(id) => {
                  setCustomBackgrounds((prev) => prev.filter((x) => x.id !== id));
                  showToast('Deleted custom background');
                }}
                onSaveSectionTemplate={(tpl) => {
                  setSectionTemplates((prev) => {
                    const exists = prev.some((x) => x.id === tpl.id);
                    return exists ? prev.map((x) => (x.id === tpl.id ? tpl : x)) : [tpl, ...prev];
                  });
                }}
                onDeleteSectionTemplate={(id) => {
                  setSectionTemplates((prev) => prev.filter((x) => x.id !== id));
                  showToast('Deleted section template');
                }}
                onApplySectionTheme={applySectionTheme}
                onApplySectionBackground={applySectionBackground}
                onClearSectionTheme={clearSectionTheme}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'sermons' && (
              <SermonDatabase
                sermons={sermons}
                activeTrans={activeTrans}
                obsScenes={obsInfo.scenes}
                isCloudSignedIn={Boolean(user)}
                onSaveSermon={async (sermon, isNew) => {
                  setSermons((prev) =>
                    isNew
                      ? [sermon, ...prev]
                      : prev.map((s) => (s.id === sermon.id ? sermon : s)),
                  );
                  if (user) {
                    await saveSermonCloud(user.uid, sermon, isNew);
                  }
                }}
                onRestoreSermon={async (sermonId) => {
                  setSermons((prev) =>
                    prev.map((s) => (s.id === sermonId ? { ...s, status: 'draft' } : s)),
                  );
                  if (user) await restoreSermonCloud(user.uid, sermonId);
                }}
                onDeleteSermon={async (sermonId) => {
                  setSermons((prev) => prev.filter((s) => s.id !== sermonId));
                  if (user) await deleteSermonCloud(user.uid, sermonId);
                  showToast('Sermon deleted');
                }}
                onLoadToQueue={(sermon) => {
                  setQueue(sermon.cues);
                  setQueueIndex(0);
                  showToast(`Loaded "${sermon.title}" (${sermon.cues.length} cues) into Service Queue`);
                }}
                onTriggerCue={triggerCue}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'themes' && (
              <ThemeDesigner
                activeTheme={activeTheme}
                savedThemes={savedThemes}
                customBackgrounds={customBgTemplates}
                customVideoUrl={customVideoUrl}
                kenBurns={kenBurns}
                isCloudSignedIn={Boolean(user)}
                onChangeTheme={setActiveTheme}
                onSaveCustomTheme={async (theme, isNew) => {
                  setSavedThemes((prev) =>
                    isNew ? [theme, ...prev] : prev.map((t) => (t.id === theme.id ? theme : t)),
                  );
                  if (user) await saveThemeCloud(user.uid, theme, isNew);
                }}
                onDeleteCustomTheme={async (themeId) => {
                  setSavedThemes((prev) => prev.filter((t) => t.id !== themeId));
                  if (user) await deleteThemeCloud(user.uid, themeId);
                  showToast('Theme deleted');
                }}
                onChangeCustomVideoUrl={setCustomVideoUrl}
                onToggleKenBurns={setKenBurns}
                onReplayTransition={() => setRevision((r) => r + 1)}
                onShowToast={showToast}
              />
            )}



            {activeTab === 'social' && (
              <SocialFeedDeck
                items={socialItems}
                submitUrl={submitUrl}
                activeSlideId={program.id}
                viewerCount={presence.viewers}
                onCreateItem={async (item) => {
                  setSocialItems((prev) => [item, ...prev]);
                  if (user) await createSocialItemCloud(user.uid, item);
                }}
                onUpdateStatus={async (id, status: SocialStatus) => {
                  setSocialItems((prev) =>
                    prev.map((x) => (x.id === id ? { ...x, status } : x)),
                  );
                  if (user) await updateSocialStatusCloud(user.uid, id, status);
                }}
                onToggleStar={async (id, starred) => {
                  setSocialItems((prev) =>
                    prev.map((x) => (x.id === id ? { ...x, starred } : x)),
                  );
                  if (user) await updateSocialStarCloud(user.uid, id, starred);
                }}
                onDeleteItem={async (id) => {
                  setSocialItems((prev) => prev.filter((x) => x.id !== id));
                  if (user) await deleteSocialItemCloud(user.uid, id);
                }}
                onPushToOverlay={(slide) => {
                  sendToProgram(slide, undefined, 'other');
                  showToast(`Airing message from ${slide.title}`);
                }}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'automation' && (
              <AutomationDeck
                rules={automationRules}
                cameras={cameras}
                autoClearSec={autoClearSec}
                autoClearRemaining={autoClearRemaining}
                loopEnabled={loopEnabled}
                loopIntervalSec={loopIntervalSec}
                queueLength={queue.length}
                onChangeAutoClearSec={setAutoClearSec}
                onToggleLoop={(en) => {
                  setLoopEnabled(en);
                  showToast(en ? `Queue loop started (${loopIntervalSec}s)` : 'Queue loop stopped');
                }}
                onChangeLoopInterval={setLoopIntervalSec}
                onSaveRule={async (rule, isNew) => {
                  setAutomationRules((prev) =>
                    isNew ? [...prev, rule] : prev.map((r) => (r.id === rule.id ? rule : r)),
                  );
                  if (user) await saveAutomationRuleCloud(user.uid, rule, isNew);
                }}
                onToggleRule={async (id, enabled) => {
                  setAutomationRules((prev) =>
                    prev.map((r) => (r.id === id ? { ...r, enabled } : r)),
                  );
                  if (user) await toggleAutomationRuleCloud(user.uid, id, enabled);
                }}
                onDeleteRule={async (id) => {
                  setAutomationRules((prev) => prev.filter((r) => r.id !== id));
                  if (user) await deleteAutomationRuleCloud(user.uid, id);
                  showToast('Automation rule removed');
                }}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'stage' && (
              <StageSettingsDeck
                broadcastState={broadcastState}
                stageUrl={stageUrl}
                overlayUrl={overlayUrl}
                dockUrl={dockUrl}
                churchName={churchName}
                stageConfig={stageConfig}
                stageMessage={stageMessage}
                timerTargetAt={stageTimerTargetAt}
                timerPausedSec={stageTimerPausedSec}
                activeTheme={activeTheme}
                autoLive={autoLive}
                showSafeGuides={showSafeGuides}
                onSaveChurchName={async (nextName) => {
                  setChurchName(nextName);
                  if (user) {
                    await updateChurchNameCloud(
                      user.uid,
                      nextName,
                      user.displayName || 'Media Operator',
                    );
                  }
                  showToast(`Updated church name to ${nextName}`);
                }}
                onChangeStageConfig={setStageConfig}
                onSendStageMessage={setStageMessage}
                onStartTimer={(minutes) => {
                  setStageTimerTargetAt(Date.now() + minutes * 60 * 1000);
                  setStageTimerPausedSec(null);
                }}
                onToggleTimerPause={() => {
                  if (stageTimerTargetAt && stageTimerTargetAt > 0) {
                    const rem = Math.ceil((stageTimerTargetAt - Date.now()) / 1000);
                    setStageTimerPausedSec(rem);
                    setStageTimerTargetAt(null);
                  } else if (typeof stageTimerPausedSec === 'number') {
                    setStageTimerTargetAt(Date.now() + stageTimerPausedSec * 1000);
                    setStageTimerPausedSec(null);
                  }
                }}
                onClearTimer={() => {
                  setStageTimerTargetAt(null);
                  setStageTimerPausedSec(null);
                }}
                onChangeTheme={setActiveTheme}
                onToggleAutoLive={setAutoLive}
                onToggleSafeGuides={setShowSafeGuides}
                onOpenInlinePreview={(m) => setInlineMode(m)}
                onResetStageDefaults={() => {
                  setStageConfig(DEFAULT_STAGE_CONFIG);
                  setStageMessage('');
                  setStageTimerTargetAt(null);
                  setStageTimerPausedSec(null);
                  setShowSafeGuides(false);
                  showToast('Stage settings reset to defaults');
                }}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'remote' && (
              <RemoteSyncPanel
                roomCode={roomCode}
                remotePin={remotePin}
                churchName={churchName}
                presence={presence}
                relayStatus={relayStatus}
                overlayUrl={overlayUrl}
                dockUrl={dockUrl}
                remoteUrl={remoteUrl}
                user={user}
                onUpdateChurchName={setChurchName}
                onSaveChurchName={async () => {
                  if (user) {
                    await updateChurchNameCloud(
                      user.uid,
                      churchName,
                      user.displayName || 'Media Operator',
                    );
                  }
                  showToast('Sanctuary name updated');
                }}
                onRotatePin={async (nextPin) => {
                  setRemotePin(nextPin);
                  localStorage.setItem('sc_remote_pin', nextPin);
                  relayRef.current?.updatePin(nextPin);
                  if (user) await updateCloudRoomPin(user.uid, 'primary', churchName, nextPin);
                  showToast('Remote control PIN updated');
                }}
                onRegenerateRoom={() => {
                  const next = generateRoomCode();
                  setRoomCode(next);
                  localStorage.setItem('sc_room_code', next);
                  showToast(`Switched to new room code ${next}`);
                }}
                onSignInGoogle={async () => {
                  try {
                    await signInWithGoogle();
                    showToast('Signed in with Google — cloud sync ready');
                  } catch {
                    showToast('Google sign-in was cancelled');
                  }
                }}
                onSignOut={async () => {
                  await signOutUser();
                  showToast('Signed out — local mode active');
                }}
                onOpenInlineMode={(m) => setInlineMode(m)}
                onShowToast={showToast}
              />
            )}
          </main>

          {/* Right Run-of-Show Queue Rail */}
          <aside className="hidden xl:flex w-[276px] shrink-0 border-l border-white/8 bg-[#0E1116] flex-col min-h-0">
            <div className="px-3.5 py-2.5 border-b border-white/8 flex items-center justify-between">
              <div className="text-xs font-semibold text-white">
                Service Queue <span className="text-slate-500 font-mono tabular-nums font-normal">· {queue.length}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setQuickTitleOpen((v) => !v)}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
                  title="Add quick speaker lower-third"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepQueue(-1)}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
                  title="Previous cue (Left Arrow)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepQueue(1)}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
                  title="Next cue (Right Arrow)"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {quickTitleOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickTitleName.trim()) return;
                  const cue: SermonCue = {
                    id: makeSafeId('cue'),
                    kind: 'lower-third',
                    title: quickTitleName.trim(),
                    body: quickTitleRole.trim(),
                    sermonHeading: quickTitleHeading.trim() || undefined,
                    subtitle: churchName,
                    preacherStyle: 'broadcast-plate',
                    preacherAlign: 'left',
                    avatarShape: 'circle',
                    avatarPosition: 'top',
                    showChurchTag: true,
                    obsScene: '',
                    cameraId: '',
                  };
                  setQueue((prev) => [...prev, cue]);
                  setQuickTitleName('');
                  setQuickTitleRole('');
                  setQuickTitleHeading('');
                  setQuickTitleOpen(false);
                }}
                className="p-2.5 border-b border-white/8 bg-[#13161C] space-y-1.5"
              >
                <input
                  type="text"
                  required
                  value={quickTitleName}
                  onChange={(e) => setQuickTitleName(e.target.value)}
                  placeholder="Preacher Name / Slide Title"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                />
                <input
                  type="text"
                  value={quickTitleRole}
                  onChange={(e) => setQuickTitleRole(e.target.value)}
                  placeholder="Title / Ministry Role"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                />
                <input
                  type="text"
                  value={quickTitleHeading}
                  onChange={(e) => setQuickTitleHeading(e.target.value)}
                  placeholder="Sermon heading (optional)"
                  className="w-full bg-[#0B0D11] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                />
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTitleOpen(false);
                      setActiveTab('preacher');
                    }}
                    className="text-[10px] text-[#E4B352] hover:underline cursor-pointer"
                  >
                    + With Photo
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickTitleOpen(false)}
                      className="px-2 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-[#D99B26] text-[#0B0D11] text-[11px] font-semibold cursor-pointer"
                    >
                      Queue
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {queue.length === 0 ? (
                <div className="py-12 px-4 text-center text-xs text-slate-500 space-y-1">
                  <p>Queue is empty.</p>
                  <p>Click + on any Bible verse or send a sermon script here.</p>
                </div>
              ) : (
                queue.map((cue, idx) => {
                  const isLive = program.id === `cue_${cue.id}` && isLiveVisible;
                  const isNote = cue.kind === 'note';
                  const isL3 = cue.kind === 'lower-third';
                  const isEditing = editingCueId === cue.id;
                  const hasAvatar = isSafeImageUrl(cue.avatarUrl);

                  if (isEditing) {
                    const safeEditAvatar = isSafeImageUrl(editCueAvatarUrl);
                    return (
                      <form
                        key={cue.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveEditQueueCue(cue, false);
                        }}
                        className="rounded-lg border border-[#D99B26]/60 bg-[#141820] p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#E4B352]">
                          <span>
                            EDIT {String(idx + 1).padStart(2, '0')} · {cue.kind.replace('-', ' ').toUpperCase()}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingCueId(null)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Cancel editing cue"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isL3 && (
                          <div className="flex items-center gap-2">
                            <div className="w-9 h-9 rounded-full overflow-hidden bg-[#0B0D11] border border-white/15 shrink-0 flex items-center justify-center text-[10px] text-slate-400">
                              {safeEditAvatar ? (
                                <img
                                  src={editCueAvatarUrl}
                                  alt=""
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <UserSquare2 className="w-4 h-4 text-slate-500" />
                              )}
                            </div>
                            <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0B0D11] border border-white/12 text-[10px] text-slate-200 hover:border-[#D99B26]/60 cursor-pointer">
                              <ImageUp className="w-3 h-3 text-[#E4B352]" />
                              {editCuePhotoBusy
                                ? 'Processing...'
                                : safeEditAvatar
                                  ? 'Change Photo'
                                  : 'Add Photo'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                className="sr-only"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!f) return;
                                  setEditCuePhotoBusy(true);
                                  try {
                                    const dataUrl = await processPortraitImage(f);
                                    setEditCueAvatarUrl(dataUrl);
                                  } catch (err) {
                                    showToast(
                                      err instanceof Error
                                        ? err.message
                                        : 'Could not read portrait image',
                                    );
                                  } finally {
                                    setEditCuePhotoBusy(false);
                                  }
                                }}
                              />
                            </label>
                            {safeEditAvatar && (
                              <button
                                type="button"
                                onClick={() => setEditCueAvatarUrl('')}
                                className="p-1.5 rounded bg-[#0B0D11] border border-white/10 text-slate-400 hover:text-red-400 cursor-pointer"
                                title="Remove photo"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <input
                            type="text"
                            required
                            value={editCueTitle}
                            onChange={(e) => setEditCueTitle(e.target.value)}
                            placeholder={isL3 ? 'Preacher Name' : 'Cue Title'}
                            className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                          />
                          {isL3 ? (
                            <>
                              <input
                                type="text"
                                value={editCueBody}
                                onChange={(e) => setEditCueBody(e.target.value)}
                                placeholder="Title / Role (e.g. Lead Pastor)"
                                className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                              />
                              <input
                                type="text"
                                value={editCueHeading}
                                onChange={(e) => setEditCueHeading(e.target.value)}
                                placeholder="Sermon Heading / Topic"
                                className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                              />
                            </>
                          ) : (
                            <textarea
                              rows={2}
                              value={editCueBody}
                              onChange={(e) => setEditCueBody(e.target.value)}
                              placeholder="Slide text / note"
                              className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D99B26] resize-none"
                            />
                          )}
                          <input
                            type="text"
                            value={editCueSubtitle}
                            onChange={(e) => setEditCueSubtitle(e.target.value)}
                            placeholder={isL3 ? 'Scripture Ref / Service Tag' : 'Subtitle / Reference'}
                            className="w-full bg-[#0B0D11] border border-white/12 rounded px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-[#D99B26]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          {isL3 ? (
                            <button
                              type="button"
                              onClick={() => openCueInPreacherEditor(cue)}
                              className="text-[10px] text-[#E4B352] hover:underline cursor-pointer whitespace-nowrap"
                            >
                              Full L3 Editor
                            </button>
                          ) : (
                            <span />
                          )}
                          <div className="flex items-center gap-1">
                            <button
                              type="submit"
                              className="px-2 py-1 rounded bg-[#D99B26] text-[#0B0D11] text-[10px] font-semibold hover:bg-[#EAB308] cursor-pointer"
                            >
                              Save
                            </button>
                            {!isNote && (
                              <button
                                type="button"
                                onClick={() => saveEditQueueCue(cue, true)}
                                className="px-2 py-1 rounded bg-[#DC2626] text-white text-[10px] font-semibold hover:bg-red-500 cursor-pointer"
                              >
                                Live
                              </button>
                            )}
                          </div>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={cue.id}
                      onClick={() => {
                        if (isNote) return;
                        setQueueIndex(idx);
                        triggerCue(cue, autoLive);
                      }}
                      onDoubleClick={() => {
                        if (isNote) return;
                        setQueueIndex(idx);
                        triggerCue(cue, true);
                      }}
                      className={`group rounded-lg border px-2.5 py-2 transition-colors ${
                        isNote
                          ? 'bg-[#101318] border-dashed border-white/10 opacity-80'
                          : isLive
                            ? 'bg-[#DC2626]/14 border-[#DC2626]/65 cursor-pointer'
                            : queueIndex === idx
                              ? 'bg-[#161A22] border-white/22 cursor-pointer'
                              : 'bg-[#13161C] border-white/6 hover:border-white/18 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[11px]">
                        <span className="font-mono tabular-nums text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {hasAvatar && (
                          <img
                            src={cue.avatarUrl}
                            alt=""
                            className="w-4 h-4 rounded-full object-cover object-top shrink-0 border border-white/20"
                          />
                        )}
                        <span className="font-semibold text-white truncate flex-1">{cue.title}</span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditQueueCue(cue);
                            }}
                            className="p-1 text-slate-500 hover:text-[#E4B352] transition-colors cursor-pointer"
                            title="Edit cue inline"
                            aria-label={`Edit ${cue.title}`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {!isNote && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setQueueIndex(idx);
                                triggerCue(cue, true);
                              }}
                              className="p-1 text-red-300/80 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Air live"
                              aria-label={`Air ${cue.title} live`}
                            >
                              <Play className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQueue((prev) => prev.filter((x) => x.id !== cue.id));
                            }}
                            className="p-1 text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Remove from queue"
                            aria-label={`Remove ${cue.title}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {(cue.body || cue.sermonHeading) && (
                        <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-snug">
                          {cue.sermonHeading
                            ? cue.body
                              ? `${cue.body} · ${cue.sermonHeading}`
                              : cue.sermonHeading
                            : cue.body}
                        </p>
                      )}
                      <div className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5 capitalize">
                        <span>{isNote ? 'Operator Note' : cue.kind.replace('-', ' ')}</span>
                        {isLive && <span className="text-red-400 font-semibold">· On Air</span>}
                        {cue.obsScene && <span className="truncate">· {cue.obsScene}</span>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {queue.length > 0 && (
              <div className="px-3 py-2 border-t border-white/8 flex items-center justify-between text-[11px] text-slate-500">
                <span>← / → step · 1–6 cams</span>
                <button
                  type="button"
                  onClick={() => setQueue([])}
                  className="hover:text-red-400 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Subtle Transient Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 bg-[#1B202A] border border-white/15 text-xs text-white px-4 py-2.5 rounded-lg shadow-xl max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
