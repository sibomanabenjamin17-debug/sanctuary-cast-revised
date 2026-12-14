import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Laptop, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

const SHARED_APP_URL = 'https://ais-pre-nvxwdxu3wkpzwx3huc7xij-1463314359.europe-west3.run.app';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onInstalledToast?: (msg: string) => void;
}

function getStandaloneInstallUrl(): string {
  if (typeof window === 'undefined') return `${SHARED_APP_URL}/?install=1`;
  const origin = window.location.origin;
  if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
    return `${SHARED_APP_URL}/?install=1`;
  }
  return `${origin}/?install=1`;
}

export function PWAInstallButton({
  variant = 'header',
  onInstalledToast,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isInIframe, isIOS, isEdge, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);

  // If opened from an "Open in Chrome to Install" link (?install=1), open the install sheet once ready
  useEffect(() => {
    if (variant !== 'header' || isInstalled || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1' && !isInIframe) {
      setShowGuide(true);
      params.delete('install');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [variant, isInstalled, isInIframe]);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
          <Check className="w-3.5 h-3.5" />
          Installed as Desktop App (Offline Ready)
        </div>
      );
    }
    return null;
  }

  const triggerNativeInstall = async () => {
    setInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        setShowGuide(false);
        onInstalledToast?.('SanctuaryCast installed — open it anytime from your Desktop or Start Menu, even offline.');
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleClick = async () => {
    if (isInstallable) {
      await triggerNativeInstall();
      return;
    }
    setShowGuide(true);
  };

  const installUrl = getStandaloneInstallUrl();

  const handleCopyUrl = async () => {
    await navigator.clipboard.writeText(installUrl.replace('/?install=1', '/')).catch(() => {});
    setCopied(true);
    onInstalledToast?.('App link copied — open it in Google Chrome or Edge to install');
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleClick()}
        title={
          isInstallable
            ? 'Click to install SanctuaryCast as a standalone offline desktop app'
            : 'Install SanctuaryCast as an offline desktop application'
        }
        className={
          variant === 'card'
            ? 'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-semibold hover:bg-[#EAB308] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : isInstallable
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D99B26]/20 border border-[#D99B26] text-[#F5CB70] text-xs font-semibold hover:bg-[#D99B26] hover:text-[#0B0D11] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/14 bg-white/6 text-slate-100 text-xs font-medium hover:bg-white/12 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5" />
        ) : (
          <Laptop className={variant === 'card' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 text-[#D99B26]'} />
        )}
        {installing
          ? 'Installing…'
          : variant === 'card'
            ? isInstallable
              ? 'Install Desktop App Now'
              : 'Install Desktop App (Offline)'
            : 'Install App'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[#13161C] border border-white/14 p-5 space-y-4 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {isIOS
                    ? 'Install on iPhone / iPad'
                    : isInstallable
                      ? 'Ready to Install SanctuaryCast'
                      : isInIframe
                        ? 'Open in Chrome Tab to Install'
                        : 'Install as Offline Desktop App'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Runs in its own standalone desktop window with Bibles, songs, preacher photos, templates, and backgrounds cached offline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close install dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-200 leading-relaxed">
                  Your browser is ready to install <strong>SanctuaryCast</strong> directly onto your computer. Click the button below to create a Desktop and Start Menu shortcut.
                </p>
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void triggerNativeInstall()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-bold hover:bg-[#EAB308] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {installing ? 'Opening Install Prompt…' : 'Install SanctuaryCast Now'}
                </button>
              </div>
            ) : isIOS ? (
              <ol className="text-xs text-slate-200 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to launch SanctuaryCast offline anytime.
                </li>
              </ol>
            ) : isInIframe ? (
              <div className="space-y-3">
                <p className="text-xs text-amber-200/95 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 leading-relaxed">
                  Chrome does not allow installing apps from inside an embedded preview frame. Open SanctuaryCast in its own browser tab once and click <strong>Install App</strong>.
                </p>
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B26] text-[#0B0D11] text-xs font-bold hover:bg-[#EAB308] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Full Tab to Install
                </a>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  After opening the new tab, click the <strong>Install SanctuaryCast Now</strong> button or Chrome&apos;s <strong>Install</strong> icon on the right side of the address bar.
                </p>
              </div>
            ) : (
              <ol className="text-xs text-slate-200 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Look for the <strong>Install</strong> icon on the right side of your {isEdge ? 'Edge' : 'Chrome'} address bar and click it.
                </li>
                <li>
                  Or open the top-right browser menu{' '}
                  {isEdge ? (
                    <strong>⋯ → Apps → Install SanctuaryCast</strong>
                  ) : (
                    <strong>⋮ → Cast, save, and share → Install page as app…</strong>
                  )}
                </li>
                <li>
                  Click <strong>Install</strong> to create your Desktop &amp; Start Menu app shortcut. Once loaded once, it opens and works offline.
                </li>
              </ol>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8">
              <a
                href="/api/desktop-app/download"
                download="SanctuaryCast-Offline-Desktop.zip"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D99B26]/45 bg-[#D99B26]/12 text-[11px] font-semibold text-[#F5CB70] hover:bg-[#D99B26]/22"
              >
                <Download className="w-3 h-3" />
                Offline Desktop &amp; .EXE Kit (.zip)
              </a>
              {!isIOS && (
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Link Copied' : 'Copy App Link'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="ml-auto px-3 py-1.5 rounded-lg border border-white/14 bg-white/6 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-lg bg-[#1A1610] border border-[#D99B26]/65 px-3 py-1.5 text-xs font-medium text-[#F5CB70] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Local Bibles, songs, photos &amp; overlays active</span>
    </div>
  );
}
