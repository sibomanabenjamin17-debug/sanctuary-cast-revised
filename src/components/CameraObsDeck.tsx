import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Disc,
  Eye,
  EyeOff,
  Layers,
  Plug,
  Radio,
  Unplug,
  Video,
} from 'lucide-react';
import type { CameraSource, ObsConnectionInfo } from '../types';
import { obsController } from '../lib/obsClient';

interface CameraObsDeckProps {
  cameras: CameraSource[];
  activeCameraId: string;
  previewCameraId: string;
  obsInfo: ObsConnectionInfo;
  overlayUrl: string;
  dockUrl: string;
  onSelectCamera: (camId: string, toProgram: boolean) => void;
  onTakeCamera: () => void;
  onUpdateCamera: (camId: string, patch: Partial<CameraSource>) => void;
  onSwitchObsScene: (sceneName: string) => void;
  onPreviewDock: () => void;
  onShowToast: (msg: string) => void;
}

function WebcamFeed({ deviceId }: { deviceId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { deviceId: { exact: deviceId }, width: 640, height: 360 }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {
        // Permission denied or device busy
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);

  return <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />;
}

export function CameraObsDeck({
  cameras,
  activeCameraId,
  previewCameraId,
  obsInfo,
  overlayUrl,
  dockUrl,
  onSelectCamera,
  onTakeCamera,
  onUpdateCamera,
  onSwitchObsScene,
  onPreviewDock,
  onShowToast,
}: CameraObsDeckProps) {
  const [wsUrl, setWsUrl] = useState(obsInfo.url || 'ws://localhost:4455');
  const [wsPassword, setWsPassword] = useState('');
  const [transitionMs, setTransitionMs] = useState(350);
  const [copied, setCopied] = useState(false);
  const [copiedDock, setCopiedDock] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [devicesLoaded, setDevicesLoaded] = useState(false);

  const handleCopyOverlay = async () => {
    try {
      await navigator.clipboard.writeText(overlayUrl);
      setCopied(true);
      onShowToast('OBS Browser Source URL copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onShowToast('Select and copy the URL manually');
    }
  };

  const handleCopyDock = async () => {
    try {
      await navigator.clipboard.writeText(dockUrl);
      setCopiedDock(true);
      onShowToast('OBS Custom Browser Dock URL copied');
      window.setTimeout(() => setCopiedDock(false), 2000);
    } catch {
      onShowToast('Select and copy the URL manually');
    }
  };

  const scanLocalCameras = async () => {
    try {
      const temp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      temp.getTracks().forEach((t) => t.stop());
      const all = await navigator.mediaDevices.enumerateDevices();
      const vids = all.filter((d) => d.kind === 'videoinput');
      setVideoDevices(vids);
      setDevicesLoaded(true);
      onShowToast(`Detected ${vids.length} local camera / capture input${vids.length === 1 ? '' : 's'}`);
    } catch {
      onShowToast('Camera access was not granted — using OBS scene mapping mode');
    }
  };

  const handleConnect = async () => {
    const ok = await obsController.connect(wsUrl, wsPassword);
    if (ok) {
      onShowToast('Connected to OBS Studio WebSocket v5');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-6 bg-[#0B0D11]">
      {/* Top Split: OBS WebSocket v5 Link + Browser Source URL */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">OBS Studio WebSocket v5 Link</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {obsInfo.status === 'connected'
                  ? obsInfo.version
                  : 'In OBS 28+, open Tools → WebSocket Server Settings to enable port 4455.'}
              </p>
            </div>
            <div className="text-xs font-medium">
              {obsInfo.status === 'connected' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Connected
                </span>
              ) : obsInfo.status === 'connecting' ? (
                <span className="text-[#E4B352]">Connecting...</span>
              ) : (
                <span className="text-slate-400">Not connected</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              placeholder="ws://localhost:4455"
              disabled={obsInfo.status === 'connected'}
              className="sm:col-span-5 bg-[#0E1116] border border-white/10 rounded-md px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
            />
            <input
              type="password"
              value={wsPassword}
              onChange={(e) => setWsPassword(e.target.value)}
              placeholder="Server password (optional)"
              disabled={obsInfo.status === 'connected'}
              className="sm:col-span-4 bg-[#0E1116] border border-white/10 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D99B26] disabled:opacity-60"
            />
            {obsInfo.status === 'connected' ? (
              <button
                type="button"
                onClick={() => void obsController.disconnect()}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-white/15 text-xs font-semibold text-white hover:bg-white/8 cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnect()}
                disabled={obsInfo.status === 'connecting'}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
              >
                <Plug className="w-3.5 h-3.5" />
                Connect OBS
              </button>
            )}
          </div>

          {obsInfo.errorMessage && (
            <p className="text-xs text-amber-300 bg-amber-950/35 border border-amber-500/25 rounded-md px-3 py-2 leading-relaxed">
              {obsInfo.errorMessage}
            </p>
          )}

          {obsInfo.status === 'connected' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/8">
              <button
                type="button"
                onClick={() => void obsController.toggleStream()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  obsInfo.isStreaming
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-white/8 text-slate-200 hover:bg-white/14'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {obsInfo.isStreaming ? 'Stop Stream' : 'Start Stream'}
              </button>
              <button
                type="button"
                onClick={() => void obsController.toggleRecord()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  obsInfo.isRecording
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-white/8 text-slate-200 hover:bg-white/14'
                }`}
              >
                <Disc className="w-3.5 h-3.5" />
                {obsInfo.isRecording ? 'Stop Recording' : 'Start Recording'}
              </button>
              <div className="ml-auto flex items-center gap-2 text-xs text-slate-400">
                <span>OBS Transition</span>
                <select
                  value={transitionMs}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTransitionMs(v);
                    void obsController.setTransitionDuration(v);
                  }}
                  className="bg-[#0E1116] border border-white/10 rounded px-2 py-1 font-mono text-xs text-white"
                >
                  {[0, 150, 300, 350, 500, 800, 1200].map((ms) => (
                    <option key={ms} value={ms}>
                      {ms === 0 ? 'Cut (0ms)' : `${ms}ms`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Direct OBS Browser Source + Control Dock URLs */}
        <div className="xl:col-span-5 bg-[#13161C] border border-white/8 rounded-lg p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-white">OBS Control Dock URL</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                In OBS: <strong>Docks → Custom Browser Docks…</strong> to control verses inside OBS.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                value={dockUrl}
                className="flex-1 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-1.5 text-[11px] font-mono text-[#E4B352] truncate focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyDock()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer whitespace-nowrap"
              >
                {copiedDock ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedDock ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={onPreviewDock}
                className="px-2.5 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-200 hover:bg-white/8 cursor-pointer whitespace-nowrap"
              >
                Preview
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-white/8 pt-3">
            <div>
              <h3 className="text-xs font-semibold text-white">OBS Browser Source (1920×1080)</h3>
              <p className="text-[11px] text-slate-400">
                Read-only clean overlay feed. Use Transparent Alpha theme to float over video.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                value={overlayUrl}
                className="flex-1 bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-1.5 text-[11px] font-mono text-slate-200 truncate focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyOverlay()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/10 text-xs font-medium text-white hover:bg-white/16 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Camera Switcher Multiview */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Multi-Camera Multiview Switcher</h3>
            <p className="text-xs text-slate-400">
              Click a camera to stage preview, double-click (or press keys 1–6) to cut live on program &amp; OBS.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void scanLocalCameras()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/12 text-xs font-medium text-slate-200 hover:bg-white/6 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#D99B26]" />
              {devicesLoaded ? `Inputs (${videoDevices.length})` : 'Link Local Cameras'}
            </button>
            <button
              type="button"
              onClick={onTakeCamera}
              className="px-4 py-1.5 rounded-md bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-500 transition-colors cursor-pointer"
            >
              Cut PVW → PGM
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cameras.map((cam) => {
            const isPgm = activeCameraId === cam.id;
            const isPvw = previewCameraId === cam.id && !isPgm;
            return (
              <div
                key={cam.id}
                onClick={() => onSelectCamera(cam.id, false)}
                onDoubleClick={() => onSelectCamera(cam.id, true)}
                className={`rounded-lg overflow-hidden border cursor-pointer transition-colors bg-[#13161C] ${
                  isPgm
                    ? 'border-[#DC2626]'
                    : isPvw
                      ? 'border-[#16A34A]'
                      : 'border-white/8 hover:border-white/22'
                }`}
              >
                {/* 16:9 Camera Monitor */}
                <div
                  className="relative aspect-video w-full overflow-hidden flex items-center justify-center"
                  style={{ backgroundColor: cam.accentTone }}
                >
                  {cam.deviceId ? (
                    <WebcamFeed deviceId={cam.deviceId} />
                  ) : (
                    <div className="text-center space-y-1.5 opacity-55">
                      <Camera className="w-6 h-6 mx-auto text-slate-400" />
                      <div className="font-mono text-[11px] text-slate-400">
                        CAM {cam.number} · {cam.angle}
                      </div>
                    </div>
                  )}

                  {/* Minimal rule-of-thirds viewfinder reticle */}
                  <div className="pointer-events-none absolute inset-0 border border-white/6" />
                  <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono">
                    <span className="bg-black/70 px-1.5 py-0.5 rounded text-white font-semibold tabular-nums">
                      {cam.number} · {cam.name}
                    </span>
                    {isPgm && (
                      <span className="bg-[#DC2626] text-white px-1.5 py-0.5 rounded font-semibold">
                        PGM
                      </span>
                    )}
                    {isPvw && (
                      <span className="bg-[#16A34A] text-white px-1.5 py-0.5 rounded font-semibold">
                        PVW
                      </span>
                    )}
                  </div>
                </div>

                {/* Camera Mapping Footer */}
                <div
                  className="p-2.5 space-y-2 border-t border-white/8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cam.obsScene}
                      onChange={(e) => onUpdateCamera(cam.id, { obsScene: e.target.value })}
                      list="obs-cam-scenes"
                      placeholder="Mapped OBS scene name"
                      className="flex-1 bg-[#0E1116] border border-white/8 rounded px-2 py-1 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-[#D99B26]"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectCamera(cam.id, true)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        isPgm
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-white/8 text-slate-200 hover:bg-[#DC2626] hover:text-white'
                      }`}
                    >
                      Take
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400">Dur:</span>
                      <select
                        value={cam.transitionMs ?? 350}
                        onChange={(e) => onUpdateCamera(cam.id, { transitionMs: Number(e.target.value) })}
                        className="w-full bg-[#0E1116] border border-white/8 rounded px-1.5 py-1 text-[11px] font-mono text-slate-200"
                      >
                        {[0, 150, 300, 350, 500, 750, 1000, 1500, 2000].map((ms) => (
                          <option key={ms} value={ms}>
                            {ms === 0 ? 'Cut (0ms)' : `${ms}ms`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400">Type:</span>
                      <select
                        value={cam.transitionType || 'Fade'}
                        onChange={(e) => onUpdateCamera(cam.id, { transitionType: e.target.value })}
                        className="w-full bg-[#0E1116] border border-white/8 rounded px-1.5 py-1 text-[11px] text-slate-200"
                      >
                        {['Fade', 'Cut', 'Slide', 'Swipe', 'Stinger', 'Fade to Color'].map((tr) => (
                          <option key={tr} value={tr}>
                            {tr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {videoDevices.length > 0 && (
                    <select
                      value={cam.deviceId || ''}
                      onChange={(e) => onUpdateCamera(cam.id, { deviceId: e.target.value || undefined })}
                      className="w-full bg-[#0E1116] border border-white/8 rounded px-2 py-1 text-[11px] text-slate-300"
                    >
                      <option value="">No local capture preview</option>
                      {videoDevices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera Input ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <datalist id="obs-cam-scenes">
          {obsInfo.scenes.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      {/* Live OBS Scene List & Source Toggles (when connected) */}
      {obsInfo.status === 'connected' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border-t border-white/8 pt-5">
          <div className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Layers className="w-3.5 h-3.5 text-[#D99B26]" />
              Live OBS Scenes ({obsInfo.scenes.length})
            </div>
            <div className="grid grid-cols-2 gap-2">
              {obsInfo.scenes.map((scene) => {
                const active = obsInfo.currentScene === scene;
                return (
                  <button
                    key={scene}
                    type="button"
                    onClick={() => onSwitchObsScene(scene)}
                    className={`text-left px-3 py-2 rounded-md border text-xs font-medium truncate cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#DC2626]/20 border-[#DC2626] text-white font-semibold'
                        : 'bg-[#0E1116] border-white/8 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {scene}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#13161C] border border-white/8 rounded-lg p-4 space-y-2.5">
            <div className="text-xs font-semibold text-white">
              Sources in &ldquo;{obsInfo.currentScene}&rdquo;
            </div>
            <div className="divide-y divide-white/6">
              {obsInfo.sceneItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No sources found in this scene.</p>
              ) : (
                obsInfo.sceneItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                    <span className={item.enabled ? 'text-white' : 'text-slate-500'}>
                      {item.sourceName}
                    </span>
                    <button
                      type="button"
                      onClick={() => void obsController.setSceneItemEnabled(item.id, !item.enabled)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer ${
                        item.enabled
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-white/6 text-slate-400 hover:text-white'
                      }`}
                    >
                      {item.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {item.enabled ? 'Visible' : 'Hidden'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
