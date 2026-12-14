import { useEffect, useState } from 'react';
import { ArrowLeft, Maximize2 } from 'lucide-react';
import type { BroadcastState, StageConfig } from '../types';
import { PRESET_THEMES } from '../lib/templates';
import { BroadcastRelayClient } from '../lib/broadcastRelay';

interface StageOutputViewProps {
  roomCode: string;
  initialState?: BroadcastState;
  onExitInline?: () => void;
  embeddedPreview?: boolean;
}

export const DEFAULT_STAGE_CONFIG: StageConfig = {
  showClock: true,
  clock24h: false,
  showNextSlide: true,
  showTimer: true,
  fontScale: 100,
  accentTone: 'gold',
  layoutMode: 'stacked',
  blackoutText: 'NYAKISI RGC',
  holdSubtitle: 'WORSHIP GATHERING',
  stagePadding: 48,
  churchLogoUrl: '',
  holdLogoSize: 176,
  showLogoBug: false,
  logoBugPosition: 'top-right',
  logoBugSize: 88,
  logoBugOpacity: 0.85,
  showLogoOnBlackout: false,
};

const TONE_HEX: Record<StageConfig['accentTone'], string> = {
  gold: '#E4B352',
  white: '#F8FAFC',
  emerald: '#34D399',
  sky: '#38BDF8',
};

const FALLBACK_STATE: BroadcastState = {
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
  stageConfig: DEFAULT_STAGE_CONFIG,
};

function formatClock(date: Date, use24h: boolean): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24h,
  });
}

function formatCountdown(sec: number): string {
  const neg = sec < 0;
  const abs = Math.abs(Math.floor(sec));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${neg ? '-' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StageOutputView({
  roomCode,
  initialState,
  onExitInline,
  embeddedPreview = false,
}: StageOutputViewProps) {
  const [state, setState] = useState<BroadcastState>(() => {
    if (initialState) return initialState;
    try {
      const cached = localStorage.getItem(`sanctuarycast_live_${roomCode}`);
      if (cached) return JSON.parse(cached) as BroadcastState;
    } catch {
      // Ignore storage error
    }
    return FALLBACK_STATE;
  });

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (initialState) setState(initialState);
  }, [initialState]);

  useEffect(() => {
    if (embeddedPreview) return;
    const relay = new BroadcastRelayClient('overlay', roomCode, '', {
      onStateSync: ({ state: next }) => {
        if (next) setState(next);
      },
    });
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === `sanctuarycast_live_${roomCode}` && ev.newValue) {
        try {
          setState(JSON.parse(ev.newValue) as BroadcastState);
        } catch {
          // Ignore malformed JSON
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      relay.close();
      window.removeEventListener('storage', onStorage);
    };
  }, [roomCode, embeddedPreview]);

  const cfg: StageConfig = {
    ...DEFAULT_STAGE_CONFIG,
    ...(state.stageConfig || {}),
  };
  const accent = TONE_HEX[cfg.accentTone] || TONE_HEX.gold;
  const brand = (state.churchName || 'Nyakisi RGC').toUpperCase();
  const blackoutWord = (cfg.blackoutText || state.churchName || 'NYAKISI RGC').toUpperCase();

  let timerDisplay: string | null = null;
  let timerOver = false;
  if (cfg.showTimer) {
    if (typeof state.stageTimerTargetAt === 'number' && state.stageTimerTargetAt > 0) {
      const rem = Math.ceil((state.stageTimerTargetAt - now.getTime()) / 1000);
      timerDisplay = formatCountdown(rem);
      timerOver = rem <= 0;
    } else if (typeof state.stageTimerPausedSec === 'number') {
      timerDisplay = formatCountdown(state.stageTimerPausedSec);
      timerOver = state.stageTimerPausedSec <= 0;
    }
  }

  const hasCurrent =
    state.isLiveVisible &&
    !state.isBlackout &&
    !state.isHoldLogo &&
    state.program.kind !== 'empty' &&
    Boolean(state.program.body || state.program.title);

  const nextSlide = state.nextSlide && state.nextSlide.kind !== 'empty' ? state.nextSlide : null;
  const alertMsg = (state.stageMessage || '').trim();

  const scaleFactor = embeddedPreview ? 0.34 : 1;
  const currentFontPx = Math.round(52 * (cfg.fontScale / 100) * scaleFactor);
  const nextFontPx = Math.round(28 * (cfg.fontScale / 100) * scaleFactor);

  return (
    <div
      className={`${
        embeddedPreview ? 'w-full h-full' : 'fixed inset-0 w-screen h-screen'
      } bg-black text-white flex flex-col overflow-hidden select-none`}
      style={{
        padding: embeddedPreview ? 12 : Math.max(20, Math.min(72, cfg.stagePadding * 0.65)),
      }}
    >
      {/* Top Bar: Church / Status / Timer / Live Clock */}
      <div
        className={`flex items-center justify-between gap-4 border-b border-white/15 shrink-0 ${
          embeddedPreview ? 'pb-1.5 mb-2 text-[9px]' : 'pb-4 mb-6 text-sm'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {onExitInline && !embeddedPreview && (
            <button
              type="button"
              onClick={onExitInline}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          <span
            className="font-mono font-bold tracking-[0.18em] truncate"
            style={{ color: accent }}
          >
            {brand} · STAGE
          </span>
          <span
            className={`font-mono font-semibold uppercase ${
              state.isBlackout
                ? 'text-slate-400'
                : state.isHoldLogo
                  ? 'text-[#E4B352]'
                  : state.isLiveVisible
                    ? 'text-red-400'
                    : 'text-slate-500'
            }`}
          >
            {state.isBlackout
              ? '· BLACKOUT'
              : state.isHoldLogo
                ? '· LOGO HOLD'
                : state.isLiveVisible
                  ? '· ON AIR'
                  : '· CLEAR'}
          </span>
        </div>

        <div className="flex items-center gap-5 font-mono tabular-nums shrink-0">
          {timerDisplay && (
            <span
              className={`font-bold ${embeddedPreview ? 'text-[11px]' : 'text-3xl'} ${
                timerOver ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {timerDisplay}
            </span>
          )}
          {cfg.showClock && (
            <span
              className={`font-semibold text-white/90 ${
                embeddedPreview ? 'text-[10px]' : 'text-2xl'
              }`}
            >
              {formatClock(now, cfg.clock24h)}
            </span>
          )}
          {!embeddedPreview && (
            <button
              type="button"
              onClick={() => {
                if (!document.fullscreenElement) {
                  void document.documentElement.requestFullscreen().catch(() => {});
                } else {
                  void document.exitFullscreen().catch(() => {});
                }
              }}
              className="p-1.5 rounded bg-white/8 hover:bg-white/16 text-slate-300 hover:text-white cursor-pointer"
              title="Toggle fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Private Stage Alert Banner (visible ONLY to pastor/worship band, never on OBS stream) */}
      {alertMsg && (
        <div
          className={`shrink-0 rounded-lg border font-sans font-semibold text-center ${
            embeddedPreview
              ? 'mb-2 px-2 py-1 text-[9px]'
              : 'mb-6 px-6 py-4 text-3xl'
          }`}
          style={{
            backgroundColor: 'rgba(217, 155, 38, 0.18)',
            borderColor: accent,
            color: '#FFFBEB',
          }}
        >
          {alertMsg}
        </div>
      )}

      {/* Main Current + Next Slide Canvas */}
      <div
        className={`flex-1 min-h-0 grid gap-4 ${
          cfg.showNextSlide && cfg.layoutMode === 'split'
            ? 'grid-cols-12'
            : 'grid-cols-1 grid-rows-12'
        }`}
      >
        {/* Current Live Slide */}
        <div
          className={`flex flex-col justify-center min-h-0 overflow-hidden ${
            cfg.showNextSlide && cfg.layoutMode === 'split'
              ? 'col-span-8 pr-4 border-r border-white/15'
              : cfg.showNextSlide && cfg.layoutMode === 'stacked'
                ? 'row-span-8 pb-3 border-b border-white/15'
                : 'row-span-12'
          }`}
        >
          <div
            className={`font-mono uppercase tracking-[0.16em] mb-1.5 ${
              embeddedPreview ? 'text-[7px]' : 'text-sm'
            }`}
            style={{ color: accent }}
          >
            {hasCurrent
              ? `CURRENT · ${state.program.title}${state.program.subtitle ? ` · ${state.program.subtitle}` : ''}`
              : state.isBlackout
                ? `BLACKOUT DISPLAY · ${blackoutWord}`
                : state.isHoldLogo
                  ? 'HOLD LOGO ACTIVE'
                  : 'OUTPUT CLEAR'}
          </div>

          {hasCurrent ? (
            <div
              className="font-sans font-semibold text-white whitespace-pre-line leading-snug overflow-hidden"
              style={{ fontSize: Math.max(10, currentFontPx) }}
            >
              {state.program.body}
            </div>
          ) : state.isBlackout ? (
            <div
              className="font-sans font-bold uppercase tracking-[0.16em] text-white/85"
              style={{ fontSize: Math.max(12, currentFontPx * 0.95) }}
            >
              {blackoutWord}
            </div>
          ) : (
            <div
              className="font-sans text-white/35"
              style={{ fontSize: Math.max(10, currentFontPx * 0.65) }}
            >
              Waiting for next scripture or song slide...
            </div>
          )}
        </div>

        {/* Next Up Slide (Confidence Preview) */}
        {cfg.showNextSlide && cfg.layoutMode !== 'current-only' && (
          <div
            className={`flex flex-col justify-center min-h-0 overflow-hidden ${
              cfg.layoutMode === 'split' ? 'col-span-4 pl-2' : 'row-span-4 pt-1'
            }`}
          >
            <div
              className={`font-mono uppercase tracking-[0.16em] text-slate-400 mb-1 ${
                embeddedPreview ? 'text-[7px]' : 'text-xs'
              }`}
            >
              NEXT UP {nextSlide?.title ? `· ${nextSlide.title}` : ''}
            </div>
            {nextSlide ? (
              <div
                className="font-sans text-slate-300/85 whitespace-pre-line leading-snug line-clamp-4"
                style={{ fontSize: Math.max(8, nextFontPx) }}
              >
                {nextSlide.body || nextSlide.title}
              </div>
            ) : (
              <div
                className="font-sans text-slate-600"
                style={{ fontSize: Math.max(8, nextFontPx * 0.85) }}
              >
                End of preview / queue
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
