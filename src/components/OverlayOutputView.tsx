import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { BroadcastState } from '../types';
import { PRESET_THEMES } from '../lib/templates';
import { BroadcastRelayClient } from '../lib/broadcastRelay';
import {
  LayeredOverlayStage,
  resolveCompositeTransparency,
} from './LayeredOverlayStage';
import {
  CUSTOM_BG_STORAGE_KEY,
  loadCustomBackgrounds,
  toBackgroundTemplate,
} from '../lib/customStudioStore';

interface OverlayOutputViewProps {
  roomCode: string;
  initialState?: BroadcastState;
  onExitInline?: () => void;
}

const DEFAULT_FALLBACK: BroadcastState = {
  program: {
    id: 'idle',
    kind: 'empty',
    title: '',
    body: '',
    subtitle: '',
  },
  theme: PRESET_THEMES[0],
  isLiveVisible: false,
  isBlackout: false,
  isHoldLogo: false,
  churchName: 'Nyakisi RGC',
  activeCameraId: 'cam-1',
  activeSceneName: '',
  customVideoUrl: '',
  kenBurns: true,
  autoClearRemainingSec: null,
  revision: 0,
  updatedAt: Date.now(),
};

export function OverlayOutputView({ roomCode, initialState, onExitInline }: OverlayOutputViewProps) {
  const storageKey = `sanctuarycast_live_${roomCode}`;

  const [state, setState] = useState<BroadcastState>(() => {
    if (initialState) return initialState;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached) as BroadcastState;
        if (!parsed.churchName || parsed.churchName === 'Grace Sanctuary') {
          parsed.churchName = 'Nyakisi RGC';
        }
        return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_FALLBACK;
  });

  const [localCustomBgs, setLocalCustomBgs] = useState(() =>
    loadCustomBackgrounds().map(toBackgroundTemplate),
  );

  useEffect(() => {
    if (initialState) {
      setState(initialState);
    }
  }, [initialState]);

  // Listen to WebSocket + BroadcastChannel for real-time updates
  useEffect(() => {
    const relay = new BroadcastRelayClient('overlay', roomCode, '', {
      onStateSync: ({ state: incoming }) => {
        if (!incoming) return;
        setState((prev) =>
          incoming.updatedAt && prev.updatedAt && incoming.updatedAt < prev.updatedAt - 5000
            ? prev
            : incoming,
        );
      },
    });
    return () => relay.close();
  }, [roomCode]);

  // Instant cross-tab / OBS CEF same-origin storage listener for immediate zero-lag changes
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === storageKey && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue) as BroadcastState;
          if (parsed) setState(parsed);
        } catch {
          // Ignore invalid JSON
        }
      } else if (ev.key === CUSTOM_BG_STORAGE_KEY) {
        setLocalCustomBgs(loadCustomBackgrounds().map(toBackgroundTemplate));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageKey]);

  const mergedCustomBgs =
    state.customBackgrounds && state.customBackgrounds.length > 0
      ? state.customBackgrounds
      : localCustomBgs;

  // Keep document background truly transparent or chroma green for OBS CEF Browser Source
  const { isAlpha, isChroma } = resolveCompositeTransparency(state);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    html.classList.toggle('obs-transparent', isAlpha && !state.isBlackout);
    body.classList.toggle('obs-transparent', isAlpha && !state.isBlackout);
    html.classList.toggle('obs-chroma', isChroma && !state.isBlackout);
    body.classList.toggle('obs-chroma', isChroma && !state.isBlackout);
    return () => {
      html.classList.remove('obs-transparent', 'obs-chroma');
      body.classList.remove('obs-transparent', 'obs-chroma');
    };
  }, [isAlpha, isChroma, state.isBlackout]);

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden flex items-center justify-center group"
      style={{
        backgroundColor:
          isAlpha && !state.isBlackout
            ? 'transparent'
            : isChroma && !state.isBlackout
              ? '#00B140'
              : '#000000',
      }}
    >
      {/* Strict 1920×1080 (16:9) broadcast frame — exact 1:1 in a 1920×1080 OBS Browser Source */}
      <div
        className="relative overflow-hidden shrink-0"
        style={{
          width: 'min(100vw, calc(100vh * 16 / 9))',
          height: 'min(100vh, calc(100vw * 9 / 16))',
        }}
      >
        <LayeredOverlayStage
          slide={state.program}
          theme={state.theme}
          liveLayers={state.liveLayers}
          layerTransforms={state.layerTransforms}
          sectionThemes={state.sectionThemes}
          customBackgrounds={mergedCustomBgs}
          isLiveVisible={state.isLiveVisible}
          isBlackout={state.isBlackout}
          isHoldLogo={state.isHoldLogo}
          churchName={state.churchName}
          churchLogoUrl={state.stageConfig?.churchLogoUrl}
          holdLogoSize={state.stageConfig?.holdLogoSize}
          showLogoBug={state.stageConfig?.showLogoBug}
          logoBugPosition={state.stageConfig?.logoBugPosition}
          logoBugSize={state.stageConfig?.logoBugSize}
          logoBugOpacity={state.stageConfig?.logoBugOpacity}
          showLogoOnBlackout={state.stageConfig?.showLogoOnBlackout}
          blackoutText={state.stageConfig?.blackoutText}
          holdSubtitle={state.stageConfig?.holdSubtitle}
          customVideoUrl={state.customVideoUrl}
          kenBurns={state.kenBurns}
          isPreviewMonitor={false}
          showAlphaChecker={false}
          revision={state.revision}
        />
      </div>

      {/* Hover-only exit button when opened inline inside the same browser tab */}
      {onExitInline && (
        <button
          type="button"
          onClick={onExitInline}
          className="fixed top-4 left-4 z-50 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/80 border border-white/20 text-xs font-medium text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Studio
        </button>
      )}
    </div>
  );
}
