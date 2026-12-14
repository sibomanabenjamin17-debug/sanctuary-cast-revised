import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __scDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __scAppInstalled?: boolean;
    sanctuaryDesktop?: { isDesktopApp?: boolean; platform?: string };
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__scAppInstalled || window.sanctuaryDesktop?.isDesktopApp) return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__scDeferredInstallPrompt || null : null,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [isInIframe, setIsInIframe] = useState<boolean>(detectInIframe);
  const [isIOS, setIsIOS] = useState(false);
  const [isEdge, setIsEdge] = useState(false);

  useEffect(() => {
    setIsInstalled(detectStandalone());
    setIsInIframe(detectInIframe());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsEdge(/edg\//.test(ua));

    // Pick up any prompt captured before React mounted
    if (window.__scDeferredInstallPrompt) {
      setDeferredPrompt(window.__scDeferredInstallPrompt);
    }

    const syncFromWindow = () => {
      if (window.__scDeferredInstallPrompt) {
        setDeferredPrompt(window.__scDeferredInstallPrompt);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__scDeferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__scDeferredInstallPrompt = null;
      window.__scAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => setIsInstalled(detectStandalone());

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('sc:install-prompt-ready', syncFromWindow);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('sc:app-installed', handleAppInstalled);
    standaloneMq.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('sc:install-prompt-ready', syncFromWindow);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('sc:app-installed', handleAppInstalled);
      standaloneMq.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const activePrompt = deferredPrompt || window.__scDeferredInstallPrompt || null;
    if (!activePrompt) return false;
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      window.__scDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        window.__scAppInstalled = true;
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      window.__scDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isInIframe,
    isIOS,
    isEdge,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
