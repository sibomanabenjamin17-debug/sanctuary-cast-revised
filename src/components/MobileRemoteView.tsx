import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Search,
  Sparkles,
} from 'lucide-react';
import type { BroadcastState, CameraSource, OverlayLayout, SermonCue } from '../types';
import { DEFAULT_CAMERAS, PRESET_THEMES } from '../lib/templates';
import { BroadcastRelayClient } from '../lib/broadcastRelay';
import { OverlayStage } from './OverlayStage';

interface MobileRemoteViewProps {
  initialRoomCode: string;
  initialPin: string;
  onExitInline?: () => void;
}

export function MobileRemoteView({
  initialRoomCode,
  initialPin,
  onExitInline,
}: MobileRemoteViewProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode || 'MAIN01');
  const [pin, setPin] = useState(initialPin || '');
  const [paired, setPaired] = useState(Boolean(initialRoomCode && initialPin));
  const [status, setStatus] = useState<string>('connecting');
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState<'cues' | 'bible' | 'cameras'>('cues');

  const [state, setState] = useState<BroadcastState | null>(null);
  const [cues, setCues] = useState<SermonCue[]>([]);
  const [cameras, setCameras] = useState<CameraSource[]>(DEFAULT_CAMERAS);
  const [quickRef, setQuickRef] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const relayRef = useRef<BroadcastRelayClient | null>(null);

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
      onStateSync: ({ state: s, cues: c, cameras: cams }) => {
        if (s) setState(s);
        if (c) setCues(c);
        if (cams && cams.length > 0) setCameras(cams);
      },
    });
    relayRef.current = client;
    return () => {
      client.close();
      relayRef.current = null;
    };
  }, [paired, roomCode, pin]);

  const send = (command: string, payload: Record<string, unknown> = {}) => {
    relayRef.current?.sendCommand(command, payload);
  };

  const handleQuickBible = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRef.trim()) return;
    setQuickBusy(true);
    try {
      const resp = await fetch(
        `/api/bible/lookup?ref=${encodeURIComponent(quickRef.trim())}&translation=kjv`,
      );
      if (resp.ok) {
        const data = await resp.json();
        const text = String(data.text || '').replace(/\s+/g, ' ').trim();
        if (text) {
          send('push_slide', {
            id: `rem_${Date.now()}`,
            kind: 'verse',
            title: data.reference || quickRef.trim(),
            body: text,
            subtitle: 'KJV · Remote Push',
          });
          setQuickRef('');
        }
      }
    } finally {
      setQuickBusy(false);
    }
  };

  if (!paired) {
    return (
      <div className="min-h-screen bg-[#07090D] text-white flex items-center justify-center p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (roomCode.trim().length >= 4 && pin.trim().length >= 4) setPaired(true);
          }}
          className="w-full max-w-sm bg-[#13161C] border border-white/10 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h1 className="text-base font-semibold text-white">Worship Leader Remote</h1>
            {onExitInline && (
              <button
                type="button"
                onClick={onExitInline}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Enter the Room Code and PIN shown on the SanctuaryCast Studio Console.
          </p>
          {authError && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-500/25 rounded-md px-3 py-2">
              {authError}
            </p>
          )}
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Room Code</label>
              <input
                type="text"
                required
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full bg-[#0B0D11] border border-white/12 rounded-lg px-3.5 py-3 font-mono text-base tracking-widest text-[#E4B352] focus:outline-none focus:border-[#D99B26]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Remote PIN</label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="4-digit PIN"
                className="w-full bg-[#0B0D11] border border-white/12 rounded-lg px-3.5 py-3 font-mono text-base tracking-widest text-white focus:outline-none focus:border-[#D99B26]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-lg bg-[#D99B26] text-[#0B0D11] text-sm font-semibold hover:bg-[#EAB308] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Connect to Studio
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07090D] text-white flex flex-col max-w-md mx-auto border-x border-white/6">
      {/* Compact Sanctuary-Safe Top Bar (under 10% mobile height) */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-white/8 bg-[#0E1116]">
        <div className="flex items-center gap-2.5 min-w-0">
          {onExitInline && (
            <button
              type="button"
              onClick={onExitInline}
              className="p-1.5 -ml-1 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Back to studio"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span className="text-sm font-semibold tracking-tight truncate">SanctuaryCast</span>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className={status === 'connected' ? 'text-emerald-400' : 'text-[#E4B352]'}>
            {status === 'connected' ? 'Synced' : 'Connecting'}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-300">{roomCode}</span>
        </div>
      </header>

      {/* Live Mini Program Monitor */}
      <div className="p-3 bg-[#0B0D11] border-b border-white/8 space-y-2.5">
        <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-white/12">
          <OverlayStage
            slide={
              state?.program || {
                id: 'wait',
                kind: 'empty',
                title: '',
                body: '',
                subtitle: '',
              }
            }
            theme={state?.theme || PRESET_THEMES[0]}
            isLiveVisible={Boolean(state?.isLiveVisible)}
            isBlackout={Boolean(state?.isBlackout)}
            isHoldLogo={Boolean(state?.isHoldLogo)}
            churchName={state?.churchName || 'Nyakisi RGC'}
            isPreviewMonitor
          />
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 font-mono text-[10px] font-semibold">
            {state?.isBlackout ? (
              <span className="text-slate-300">BLACKOUT</span>
            ) : state?.isHoldLogo ? (
              <span className="text-[#E4B352]">LOGO HOLD</span>
            ) : state?.isLiveVisible ? (
              <span className="text-red-400">ON AIR</span>
            ) : (
              <span className="text-slate-400">CLEAR</span>
            )}
          </div>
        </div>

        {/* Large Ergonomic Step Controls (>=48px touch targets) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => send('prev_cue')}
            className="h-14 rounded-xl bg-[#161A22] border border-white/10 active:bg-white/15 flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => send('next_cue')}
            className="h-14 rounded-xl bg-[#D99B26] active:bg-[#EAB308] flex items-center justify-center gap-2 text-sm font-bold text-[#0B0D11] cursor-pointer"
          >
            Next Slide
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Output Kill / Visibility Row */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => send('toggle_live')}
            className={`h-11 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              state?.isLiveVisible
                ? 'bg-[#DC2626] border-[#DC2626] text-white'
                : 'bg-[#13161C] border-white/10 text-slate-200'
            }`}
          >
            {state?.isLiveVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {state?.isLiveVisible ? 'Clear' : 'Show'}
          </button>
          <button
            type="button"
            onClick={() => send('toggle_blackout')}
            className={`h-11 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              state?.isBlackout
                ? 'bg-white text-black border-white'
                : 'bg-[#13161C] border-white/10 text-slate-200'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Blackout
          </button>
          <button
            type="button"
            onClick={() => send('toggle_logo')}
            className={`h-11 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              state?.isHoldLogo
                ? 'bg-[#D99B26]/25 border-[#D99B26] text-[#F5CB70]'
                : 'bg-[#13161C] border-white/10 text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Logo
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-3 gap-1 p-2 bg-[#0E1116] border-b border-white/8">
        {([
          { id: 'cues', label: `Queue (${cues.length})` },
          { id: 'bible', label: 'Quick Verse' },
          { id: 'cameras', label: 'Cameras' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`h-10 rounded-lg text-xs font-semibold cursor-pointer ${
              activeTab === t.id ? 'bg-[#262C38] text-white' : 'text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Deck */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-8">
        {activeTab === 'cues' && (
          <>
            {cues.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-10">
                Waiting for cues from the Studio Console queue.
              </p>
            ) : (
              cues.map((cue, idx) => {
                const isLive = state?.program?.title === cue.title && state?.isLiveVisible;
                return (
                  <button
                    key={cue.id}
                    type="button"
                    disabled={cue.kind === 'note'}
                    onClick={() => send('goto_cue', { index: idx })}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      cue.kind === 'note'
                        ? 'bg-[#101319] border-dashed border-white/10 opacity-75'
                        : isLive
                          ? 'bg-[#DC2626]/18 border-[#DC2626]'
                          : 'bg-[#13161C] border-white/8 active:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-[#E4B352]">
                        {String(idx + 1).padStart(2, '0')}. {cue.title}
                      </span>
                      <span className="text-[11px] capitalize text-slate-400">
                        {isLive ? 'On Air' : cue.kind}
                      </span>
                    </div>
                    {cue.body && (
                      <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">{cue.body}</p>
                    )}
                  </button>
                );
              })
            )}
          </>
        )}

        {activeTab === 'bible' && (
          <div className="space-y-4 pt-1">
            <form onSubmit={(e) => void handleQuickBible(e)} className="space-y-2.5">
              <label className="block text-xs text-slate-400">Push any Bible verse straight to OBS</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickRef}
                  onChange={(e) => setQuickRef(e.target.value)}
                  placeholder="e.g. John 3:16 or Psalm 46:10"
                  className="w-full h-12 bg-[#13161C] border border-white/12 rounded-xl pl-10 pr-3 text-sm text-white focus:outline-none focus:border-[#D99B26]"
                />
              </div>
              <button
                type="submit"
                disabled={quickBusy}
                className="w-full h-12 rounded-xl bg-[#DC2626] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {quickBusy ? 'Fetching...' : 'Send Verse Live'}
              </button>
            </form>

            <div className="space-y-2 border-t border-white/8 pt-4">
              <div className="text-xs text-slate-400">Overlay Layout</div>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'fullscreen', label: 'Full Screen' },
                  { id: 'lower-third', label: 'Lower Third' },
                  { id: 'side-card', label: 'Side Pillar' },
                  { id: 'dual-split', label: 'Dual Split' },
                ] as Array<{ id: OverlayLayout; label: string }>).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => send('set_layout', { layout: l.id })}
                    className={`h-11 rounded-lg border text-xs font-medium cursor-pointer ${
                      state?.theme?.layout === l.id
                        ? 'bg-[#D99B26]/20 border-[#D99B26] text-white'
                        : 'bg-[#13161C] border-white/10 text-slate-300'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'cameras' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {cameras.map((cam) => {
              const active = state?.activeCameraId === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => send('switch_camera', { cameraId: cam.id })}
                  className={`h-20 rounded-xl border p-3 text-left flex flex-col justify-between cursor-pointer ${
                    active
                      ? 'bg-[#DC2626]/22 border-[#DC2626] text-white'
                      : 'bg-[#13161C] border-white/10 text-slate-200 active:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span>CAM {cam.number}</span>
                    {active ? <span className="text-red-300 font-bold">PGM</span> : <Camera className="w-3.5 h-3.5 opacity-45" />}
                  </div>
                  <div className="text-xs font-semibold truncate">{cam.name}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
