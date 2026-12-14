import OBSWebSocket from 'obs-websocket-js';
import type { ObsConnectionInfo } from '../types';

type ObsListener = (info: ObsConnectionInfo) => void;

class ObsController {
  private obs = new OBSWebSocket();
  private listeners = new Set<ObsListener>();
  private state: ObsConnectionInfo = {
    status: 'disconnected',
    url: 'ws://localhost:4455',
    errorMessage: '',
    scenes: [],
    currentScene: '',
    sceneItems: [],
    isStreaming: false,
    isRecording: false,
    version: '',
  };

  constructor() {
    this.obs.on('ConnectionClosed', () => {
      if (this.state.status === 'connected') {
        this.patch({
          status: 'disconnected',
          errorMessage: 'OBS WebSocket connection closed.',
          sceneItems: [],
        });
      }
    });

    this.obs.on('CurrentProgramSceneChanged', ({ sceneName }) => {
      this.patch({ currentScene: sceneName });
      void this.refreshSceneItems(sceneName);
    });

    this.obs.on('SceneListChanged', ({ scenes }) => {
      const names = scenes
        .map((s) => String((s as Record<string, unknown>).sceneName || ''))
        .filter(Boolean)
        .reverse();
      this.patch({ scenes: names });
    });

    this.obs.on('StreamStateChanged', ({ outputActive }) => {
      this.patch({ isStreaming: Boolean(outputActive) });
    });

    this.obs.on('RecordStateChanged', ({ outputActive }) => {
      this.patch({ isRecording: Boolean(outputActive) });
    });

    this.obs.on('SceneItemEnableStateChanged', ({ sceneItemId, sceneItemEnabled }) => {
      this.patch({
        sceneItems: this.state.sceneItems.map((item) =>
          item.id === sceneItemId ? { ...item, enabled: sceneItemEnabled } : item,
        ),
      });
    });
  }

  private patch(partial: Partial<ObsConnectionInfo>) {
    this.state = { ...this.state, ...partial };
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  subscribe(listener: ObsListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): ObsConnectionInfo {
    return this.state;
  }

  async connect(url: string, password?: string): Promise<boolean> {
    const cleanUrl = url.trim() || 'ws://localhost:4455';
    this.patch({ status: 'connecting', url: cleanUrl, errorMessage: '' });

    try {
      await this.obs.connect(cleanUrl, password || undefined, {
        rpcVersion: 1,
      });

      const [versionRes, sceneRes, streamRes, recRes] = await Promise.all([
        this.obs.call('GetVersion'),
        this.obs.call('GetSceneList'),
        this.obs.call('GetStreamStatus').catch(() => ({ outputActive: false })),
        this.obs.call('GetRecordStatus').catch(() => ({ outputActive: false })),
      ]);

      const scenes = sceneRes.scenes
        .map((s) => String((s as Record<string, unknown>).sceneName || ''))
        .filter(Boolean)
        .reverse();
      const currentScene = sceneRes.currentProgramSceneName || scenes[0] || '';

      this.patch({
        status: 'connected',
        url: cleanUrl,
        errorMessage: '',
        version: `OBS ${versionRes.obsVersion} · WS ${versionRes.obsWebSocketVersion}`,
        scenes,
        currentScene,
        isStreaming: Boolean(streamRes.outputActive),
        isRecording: Boolean(recRes.outputActive),
      });

      if (currentScene) {
        await this.refreshSceneItems(currentScene);
      }
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach OBS WebSocket v5. Enable Tools → WebSocket Server Settings in OBS 28+.';
      this.patch({
        status: 'error',
        errorMessage: msg.includes('Failed to construct') || msg.includes('insecure')
          ? 'Browser blocked insecure ws:// from HTTPS. Connect via wss:// tunnel, localhost OBS, or add the Overlay URL as an OBS Browser Source directly.'
          : msg,
      });
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.obs.disconnect();
    } catch {
      // Ignore already disconnected
    }
    this.patch({
      status: 'disconnected',
      errorMessage: '',
      scenes: [],
      sceneItems: [],
      currentScene: '',
      isStreaming: false,
      isRecording: false,
      version: '',
    });
  }

  async refreshSceneItems(sceneName: string): Promise<void> {
    if (this.state.status !== 'connected' || !sceneName) return;
    try {
      const res = await this.obs.call('GetSceneItemList', { sceneName });
      const items = res.sceneItems.map((it) => {
        const rec = it as Record<string, unknown>;
        return {
          id: Number(rec.sceneItemId),
          sourceName: String(rec.sourceName || ''),
          enabled: Boolean(rec.sceneItemEnabled),
        };
      });
      this.patch({ sceneItems: items.reverse() });
    } catch {
      // Ignore unavailable scene
    }
  }

  async setScene(sceneName: string): Promise<boolean> {
    if (this.state.status !== 'connected' || !sceneName) return false;
    try {
      await this.obs.call('SetCurrentProgramScene', { sceneName });
      return true;
    } catch {
      return false;
    }
  }

  async setSourceVisibleByName(sourceName: string, visible: boolean): Promise<boolean> {
    if (this.state.status !== 'connected' || !this.state.currentScene || !sourceName) return false;
    try {
      const target = this.state.sceneItems.find(
        (i) => i.sourceName.toLowerCase() === sourceName.toLowerCase(),
      );
      if (!target) return false;
      await this.obs.call('SetSceneItemEnabled', {
        sceneName: this.state.currentScene,
        sceneItemId: target.id,
        sceneItemEnabled: visible,
      });
      return true;
    } catch {
      return false;
    }
  }

  async setSceneItemEnabled(sceneItemId: number, enabled: boolean): Promise<void> {
    if (this.state.status !== 'connected' || !this.state.currentScene) return;
    try {
      await this.obs.call('SetSceneItemEnabled', {
        sceneName: this.state.currentScene,
        sceneItemId,
        sceneItemEnabled: enabled,
      });
    } catch {
      // Ignore failure
    }
  }

  async setTransitionDuration(durationMs: number): Promise<void> {
    if (this.state.status !== 'connected') return;
    try {
      await this.obs.call('SetCurrentSceneTransitionDuration', {
        transitionDuration: Math.max(0, Math.min(5000, Math.round(durationMs))),
      });
    } catch {
      // Ignore unsupported transition
    }
  }

  async setTransitionType(transitionName: string): Promise<void> {
    if (this.state.status !== 'connected' || !transitionName) return;
    try {
      await this.obs.call('SetCurrentSceneTransition', {
        transitionName,
      });
    } catch {
      // Ignore unsupported transition type
    }
  }

  async toggleStream(): Promise<void> {
    if (this.state.status !== 'connected') return;
    try {
      await this.obs.call('ToggleStream');
    } catch {
      // Ignore
    }
  }

  async toggleRecord(): Promise<void> {
    if (this.state.status !== 'connected') return;
    try {
      await this.obs.call('ToggleRecord');
    } catch {
      // Ignore
    }
  }
}

export const obsController = new ObsController();
