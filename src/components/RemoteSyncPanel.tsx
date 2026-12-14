import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  MonitorPlay,
  Package,
  PanelRight,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { RoomPresence } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface RemoteSyncPanelProps {
  roomCode: string;
  remotePin: string;
  churchName: string;
  presence: RoomPresence;
  relayStatus: string;
  overlayUrl: string;
  dockUrl: string;
  remoteUrl: string;
  user: User | null;
  onUpdateChurchName: (name: string) => void;
  onSaveChurchName: () => Promise<void>;
  onRotatePin: (nextPin: string) => Promise<void>;
  onRegenerateRoom: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenInlineMode: (mode: 'overlay' | 'remote' | 'submit' | 'dock') => void;
  onShowToast: (msg: string) => void;
}

export function RemoteSyncPanel({
  roomCode,
  remotePin,
  churchName,
  presence,
  relayStatus,
  overlayUrl,
  dockUrl,
  remoteUrl,
  user,
  onUpdateChurchName,
  onSaveChurchName,
  onRotatePin,
  onRegenerateRoom,
  onSignInGoogle,
  onSignOut,
  onOpenInlineMode,
  onShowToast,
}: RemoteSyncPanelProps) {
  const [remoteQr, setRemoteQr] = useState('');
  const [overlayQr, setOverlayQr] = useState('');
  const [pinDraft, setPinDraft] = useState(remotePin);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [downloadingPlugin, setDownloadingPlugin] = useState(false);
  const [downloadingDesktop, setDownloadingDesktop] = useState(false);

  useEffect(() => {
    setPinDraft(remotePin);
  }, [remotePin]);

  useEffect(() => {
    QRCode.toDataURL(remoteUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0B0D11', light: '#FFFFFF' },
    })
      .then(setRemoteQr)
      .catch(() => {});

    QRCode.toDataURL(overlayUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0B0D11', light: '#FFFFFF' },
    })
      .then(setOverlayQr)
      .catch(() => {});
  }, [remoteUrl, overlayUrl]);

  const copyText = async (key: string, text: string, label: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    onShowToast(`${label} copied`);
    window.setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleDownloadObsLinksZip = async () => {
    if (downloadingPlugin) return;
    setDownloadingPlugin(true);
    try {
      const params = new URLSearchParams({
        room: roomCode,
        pin: remotePin,
      });
      const resp = await fetch(`/api/obs-plugin/download?${params.toString()}`);
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        onShowToast(errData.error || 'Could not generate OBS links ZIP');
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
      onShowToast('Downloaded SanctuaryCast-OBS-Links.zip (Control Dock & Browser Source links)');
    } catch {
      onShowToast('Download failed — please check your connection and try again');
    } finally {
      setDownloadingPlugin(false);
    }
  };

  const handleDownloadDesktopBundle = async () => {
    if (downloadingDesktop) return;
    setDownloadingDesktop(true);
    try {
      const params = new URLSearchParams({
        room: roomCode,
        pin: remotePin,
      });
      const resp = await fetch(`/api/desktop-app/download?${params.toString()}`);
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        onShowToast(errData.error || 'Could not package Offline Desktop bundle');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'SanctuaryCast-Offline-Desktop.zip';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      onShowToast('Downloaded SanctuaryCast-Offline-Desktop.zip (Full offline app + Windows .exe builder)');
    } catch {
      onShowToast('Offline Desktop download failed — please try again');
    } finally {
      setDownloadingDesktop(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 space-y-6 bg-[#0B0D11]">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/8">
        <div>
          <h2 className="text-sm font-semibold text-white">Mobile Remote, OBS Output &amp; Cloud Sync</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Control worship transitions from any phone or tablet worldwide. 100% free — no watermarks, no subscriptions.
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums flex items-center gap-2">
          <span>Relay: {relayStatus}</span>
          <span aria-hidden="true">·</span>
          <span>{presence.overlays} OBS</span>
          <span aria-hidden="true">·</span>
          <span>{presence.remotes} Remotes</span>
        </div>
      </div>

      {/* Downloadable Minimal OBS Links ZIP (Instant-Open Browser Shortcuts) */}
      <div className="bg-[#13161C] border border-[#D99B26]/35 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Package className="w-4 h-4 text-[#D99B26]" />
              Download OBS Links (.zip)
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Contains only two script-free HTTPS shortcuts for Room <span className="font-mono text-white">{roomCode}</span>:{' '}
              <span className="font-mono text-slate-200">OBS-Control-Dock.html</span> and{' '}
              <span className="font-mono text-slate-200">OBS-Browser-Source.html</span> (standard port 443, no local server or scripts). Double-click to open directly in Chrome (if another browser opens, right-click once → Open with → Google Chrome → Always).
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingPlugin}
            onClick={() => void handleDownloadObsLinksZip()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-60 transition-colors cursor-pointer shrink-0"
          >
            {downloadingPlugin ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {downloadingPlugin ? 'Zipping…' : 'Download OBS Links (.zip)'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/8 text-[11px]">
          <a
            href={dockUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#0E1116] hover:bg-[#161B24] border border-white/8 hover:border-[#D99B26]/45 rounded-md px-3 py-2 space-y-1 min-w-0 transition-colors block"
          >
            <div className="text-slate-300 font-medium flex items-center justify-between gap-2">
              <span>OBS-Control-Dock.html</span>
              <span className="text-[#E4B352] text-[10px]">Open ↗</span>
            </div>
            <div className="font-mono text-slate-400 truncate">{dockUrl}</div>
          </a>
          <a
            href={overlayUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#0E1116] hover:bg-[#161B24] border border-white/8 hover:border-[#D99B26]/45 rounded-md px-3 py-2 space-y-1 min-w-0 transition-colors block"
          >
            <div className="text-slate-300 font-medium flex items-center justify-between gap-2">
              <span>OBS-Browser-Source.html</span>
              <span className="text-[#E4B352] text-[10px]">Open ↗</span>
            </div>
            <div className="font-mono text-slate-400 truncate">{overlayUrl}</div>
          </a>
        </div>
      </div>

      {/* Offline Desktop Application (PWA Install + Self-Contained Offline Bundle / Windows EXE Builder) */}
      <div className="bg-[#13161C] border border-white/10 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Laptop className="w-4 h-4 text-[#D99B26]" />
              Desktop Application &amp; Windows .EXE Builder (Works Offline)
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Install directly in Chrome/Edge as a standalone window, or download the complete offline bundle containing the embedded server, full 66-book KJV Bible, hymns, backgrounds, offline SQLite Bible importer, local loopback OBS links, and <span className="font-mono text-slate-200">Build-Windows-EXE.bat</span> to build standalone <span className="font-mono text-slate-200">SanctuaryCast-Portable.exe</span> &amp; Setup installers on Windows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingDesktop}
              onClick={() => void handleDownloadDesktopBundle()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/14 bg-white/6 hover:bg-white/12 text-slate-100 text-xs font-semibold disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {downloadingDesktop ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D99B26]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#D99B26]" />
              )}
              {downloadingDesktop ? 'Bundling Offline App…' : 'Offline Desktop & .EXE Kit (.zip)'}
            </button>
            <PWAInstallButton variant="card" onInstalledToast={onShowToast} />
          </div>
        </div>
      </div>

      {/* Room Credentials + Cloud Account */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#13161C] border border-white/8 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              {user ? <Cloud className="w-4 h-4 text-emerald-400" /> : <CloudOff className="w-4 h-4 text-slate-400" />}
              Firebase Cloud Sync
            </div>
            {user && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            )}
          </div>

          {user ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Signed in as <strong className="text-white">{user.displayName || user.email}</strong>. Sermons, custom themes, automation rules, social feed items, and live broadcast room state sync securely in your private cloud workspace.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={140}
                  value={churchName}
                  onChange={(e) => onUpdateChurchName(e.target.value)}
                  placeholder="Sanctuary / Church Name (shown on Hold screen)"
                  className="flex-1 bg-[#0E1116] border border-white/10 rounded-md px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D99B26]"
                />
                <button
                  type="button"
                  onClick={() => void onSaveChurchName()}
                  className="px-3 py-2 rounded-md bg-white/10 text-xs font-medium text-white hover:bg-white/16 cursor-pointer whitespace-nowrap"
                >
                  Save Name
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                Sign in with Google to back up your sermon database, custom broadcast themes, social moderation queue, and automation rules across any computer or mobile phone. Local studio mode works offline without signing in.
              </p>
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                Sign in with Google for Cloud Sync
              </button>
            </div>
          )}
        </div>

        <div className="bg-[#13161C] border border-white/8 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <KeyRound className="w-4 h-4 text-[#D99B26]" />
              Live Room Credentials
            </div>
            <button
              type="button"
              onClick={onRegenerateRoom}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              New Code
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Room Code</label>
              <div className="bg-[#0E1116] border border-white/10 rounded-md px-3 py-2 font-mono text-sm font-semibold tracking-widest text-[#E4B352] tabular-nums">
                {roomCode}
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Remote PIN (4–12 digits)</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full bg-[#0E1116] border border-white/10 rounded-md px-2.5 py-2 font-mono text-sm text-white tracking-widest focus:outline-none focus:border-[#D99B26]"
                />
                <button
                  type="button"
                  disabled={pinDraft.length < 4}
                  onClick={() => void onRotatePin(pinDraft)}
                  className="px-2.5 py-2 rounded-md bg-white/10 text-xs font-medium text-white hover:bg-white/18 disabled:opacity-40 cursor-pointer"
                >
                  Set
                </button>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Worship leaders need both Room Code and PIN to control transitions. OBS Browser Source is strictly read-only.
          </p>
        </div>
      </div>

      {/* Dedicated OBS Custom Browser Dock Card */}
      <div className="bg-[#13161C] border border-[#D99B26]/35 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <PanelRight className="w-4 h-4 text-[#E4B352]" />
              OBS Studio Custom Browser Dock (Control Inside OBS)
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
              Embed SanctuaryCast directly inside OBS Studio as a docked control panel—step cues, search and push Bible verses (including imported translations), switch layouts, transitions, backgrounds, and cameras without leaving OBS. Works synced with Studio or standalone with your OBS Browser Source.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenInlineMode('dock')}
            className="px-3.5 py-2 rounded-md border border-white/15 text-xs font-medium text-white hover:bg-white/8 cursor-pointer whitespace-nowrap shrink-0"
          >
            Preview OBS Dock
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="text"
            readOnly
            value={dockUrl}
            className="flex-1 bg-[#0E1116] border border-white/12 rounded-md px-3 py-2 text-xs font-mono text-[#E4B352] truncate focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void copyText('dock', dockUrl, 'OBS Custom Browser Dock URL')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedKey === 'dock' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'dock' ? 'Dock URL Copied' : 'Copy OBS Dock URL'}
          </button>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-400 pt-1">
          <li className="bg-[#0E1116] border border-white/6 rounded-md px-3 py-2">
            <span className="font-mono text-[#E4B352] mr-1.5">01.</span>
            In OBS Studio, click <strong className="text-slate-200">Docks → Custom Browser Docks…</strong>
          </li>
          <li className="bg-[#0E1116] border border-white/6 rounded-md px-3 py-2">
            <span className="font-mono text-[#E4B352] mr-1.5">02.</span>
            Name it <strong className="text-slate-200">SanctuaryCast</strong> and paste the Dock URL above.
          </li>
          <li className="bg-[#0E1116] border border-white/6 rounded-md px-3 py-2">
            <span className="font-mono text-[#E4B352] mr-1.5">03.</span>
            Click <strong className="text-slate-200">Apply</strong>, then snap the panel to either side of OBS.
          </li>
        </ol>
        <p className="text-[11px] text-slate-500">
          Keep this Dock URL private—it includes your PIN (<span className="font-mono text-slate-300">{remotePin}</span>) for instant auto-login inside OBS.
        </p>
      </div>

      {/* QR Pairing Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Mobile Remote Card */}
        <div className="bg-[#13161C] border border-white/8 rounded-lg p-5 flex flex-col sm:flex-row gap-5">
          <div className="shrink-0 flex flex-col items-center">
            {remoteQr ? (
              <img src={remoteQr} alt="Mobile remote pairing QR code" className="w-36 h-36 rounded-lg bg-white p-1.5" />
            ) : (
              <div className="w-36 h-36 rounded-lg bg-[#0E1116] border border-white/10" />
            )}
            <span className="text-[11px] text-slate-500 mt-1.5">Scan with phone camera</span>
          </div>
          <div className="flex-1 min-w-0 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Smartphone className="w-4 h-4 text-[#D99B26]" />
                Worship Leader Mobile Remote
              </div>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Dark stage-safe touch remote for phones &amp; tablets. Advance scripture, trigger sermon cues, blackout, or switch cameras from the pulpit.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={remoteUrl}
                  className="flex-1 bg-[#0E1116] border border-white/10 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-300 truncate"
                />
                <button
                  type="button"
                  onClick={() => void copyText('remote', remoteUrl, 'Mobile Remote URL')}
                  className="p-1.5 rounded bg-white/10 text-white hover:bg-white/18 cursor-pointer"
                  aria-label="Copy mobile remote URL"
                >
                  {copiedKey === 'remote' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenInlineMode('remote')}
                className="w-full py-2 rounded-md border border-white/12 text-xs font-medium text-white hover:bg-white/6 cursor-pointer"
              >
                Preview Mobile Remote in App
              </button>
            </div>
          </div>
        </div>

        {/* OBS Browser Source Card */}
        <div className="bg-[#13161C] border border-white/8 rounded-lg p-5 flex flex-col sm:flex-row gap-5">
          <div className="shrink-0 flex flex-col items-center">
            {overlayQr ? (
              <img src={overlayQr} alt="OBS overlay URL QR code" className="w-36 h-36 rounded-lg bg-white p-1.5" />
            ) : (
              <div className="w-36 h-36 rounded-lg bg-[#0E1116] border border-white/10" />
            )}
            <span className="text-[11px] text-slate-500 mt-1.5">1920 × 1080 Clean Feed</span>
          </div>
          <div className="flex-1 min-w-0 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MonitorPlay className="w-4 h-4 text-[#D99B26]" />
                OBS Studio Browser Source
              </div>
              <ol className="text-xs text-slate-400 mt-1 space-y-1 list-decimal list-inside">
                <li>In OBS Studio, click <strong>+ → Browser</strong>.</li>
                <li>Paste URL below · Set <strong>1920 × 1080</strong>.</li>
                <li>Check <em>Refresh browser when scene becomes active</em>.</li>
              </ol>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={overlayUrl}
                  className="flex-1 bg-[#0E1116] border border-white/10 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-300 truncate"
                />
                <button
                  type="button"
                  onClick={() => void copyText('overlay', overlayUrl, 'OBS Overlay URL')}
                  className="p-1.5 rounded bg-white/10 text-white hover:bg-white/18 cursor-pointer"
                  aria-label="Copy OBS overlay URL"
                >
                  {copiedKey === 'overlay' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenInlineMode('overlay')}
                className="w-full py-2 rounded-md border border-white/12 text-xs font-medium text-white hover:bg-white/6 cursor-pointer"
              >
                Open Full-Screen Clean Projection
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
