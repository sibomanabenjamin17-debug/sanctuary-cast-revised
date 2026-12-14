import type { BroadcastState, CameraSource, RoomPresence, SermonCue, SocialPlatform } from '../types';

export type RelayRole = 'studio' | 'overlay' | 'remote' | 'viewer';

export interface ViewerSubmission {
  id: string;
  author: string;
  handle: string;
  message: string;
  platform: SocialPlatform;
  receivedAt: number;
}

export interface RelayCallbacks {
  onStatus?: (status: 'connecting' | 'connected' | 'reconnecting' | 'auth_error', message?: string) => void;
  onStateSync?: (payload: {
    state: BroadcastState | null;
    cues: SermonCue[];
    cameras: CameraSource[];
    obsScenes: string[];
  }) => void;
  onPresence?: (presence: RoomPresence) => void;
  onRemoteCommand?: (command: string, payload: Record<string, unknown>) => void;
  onViewerSubmission?: (item: ViewerSubmission) => void;
  onViewerAck?: (ok: boolean, message: string) => void;
}

export class BroadcastRelayClient {
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private role: RelayRole;
  private roomCode: string;
  private pin: string;
  private callbacks: RelayCallbacks;
  private closed = false;
  private retryMs = 800;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastPublished: {
    state: BroadcastState;
    cues: SermonCue[];
    cameras: CameraSource[];
    obsScenes: string[];
  } | null = null;
  private seenCmdIds = new Set<string>();

  private acceptCommandOnce(cmdId?: unknown): boolean {
    if (typeof cmdId !== 'string' || !cmdId) return true;
    if (this.seenCmdIds.has(cmdId)) return false;
    this.seenCmdIds.add(cmdId);
    if (this.seenCmdIds.size > 80) {
      const first = this.seenCmdIds.values().next().value;
      if (first) this.seenCmdIds.delete(first);
    }
    return true;
  }

  constructor(role: RelayRole, roomCode: string, pin: string, callbacks: RelayCallbacks) {
    this.role = role;
    this.roomCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16) || 'MAIN01';
    this.pin = pin.replace(/[^0-9]/g, '').slice(0, 12);
    this.callbacks = callbacks;

    // Instant same-browser BroadcastChannel mirror for sub-millisecond local overlay tabs
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`sanctuarycast_room_${this.roomCode}`);
        this.bc.onmessage = (ev) => {
          const msg = ev.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'state:sync' && (this.role === 'overlay' || this.role === 'remote')) {
            this.callbacks.onStateSync?.({
              state: msg.state || null,
              cues: msg.cues || [],
              cameras: msg.cameras || [],
              obsScenes: msg.obsScenes || [],
            });
          } else if (msg.type === 'remote:command' && this.role === 'studio') {
            if (this.acceptCommandOnce(msg.cmdId)) {
              this.callbacks.onRemoteCommand?.(msg.command, msg.payload || {});
            }
          } else if (msg.type === 'viewer:submission' && this.role === 'studio') {
            this.callbacks.onViewerSubmission?.(msg.item);
          } else if (msg.type === 'studio:hello_request' && this.role === 'studio' && this.lastPublished) {
            this.bc?.postMessage({ type: 'state:sync', ...this.lastPublished });
          }
        };
        if (this.role === 'overlay' || this.role === 'remote') {
          this.bc.postMessage({ type: 'studio:hello_request' });
        }
      } catch {
        this.bc = null;
      }
    }

    this.connect();
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/broadcast`;
  }

  private connect() {
    if (this.closed) return;
    this.callbacks.onStatus?.(this.retryMs > 800 ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.retryMs = 800;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: this.roomCode,
            role: this.role,
            pin: this.pin,
          }),
        );
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (msg.type === 'room:joined') {
          this.callbacks.onStatus?.('connected');
          if (msg.state && (this.role === 'overlay' || this.role === 'remote')) {
            this.callbacks.onStateSync?.({
              state: msg.state as BroadcastState,
              cues: (msg.cues as SermonCue[]) || [],
              cameras: (msg.cameras as CameraSource[]) || [],
              obsScenes: (msg.obsScenes as string[]) || [],
            });
          } else if (this.role === 'studio' && this.lastPublished) {
            this.sendState(
              this.lastPublished.state,
              this.lastPublished.cues,
              this.lastPublished.cameras,
              this.lastPublished.obsScenes,
            );
          }
        } else if (msg.type === 'auth:error') {
          this.callbacks.onStatus?.('auth_error', String(msg.message || 'Invalid PIN'));
        } else if (msg.type === 'state:sync') {
          this.callbacks.onStateSync?.({
            state: (msg.state as BroadcastState) || null,
            cues: (msg.cues as SermonCue[]) || [],
            cameras: (msg.cameras as CameraSource[]) || [],
            obsScenes: (msg.obsScenes as string[]) || [],
          });
        } else if (msg.type === 'room:presence') {
          this.callbacks.onPresence?.({
            studios: Number(msg.studios || 0),
            overlays: Number(msg.overlays || 0),
            remotes: Number(msg.remotes || 0),
            viewers: Number(msg.viewers || 0),
          });
        } else if (msg.type === 'remote:command') {
          const payloadObj = (msg.payload as Record<string, unknown>) || {};
          if (this.acceptCommandOnce(msg.cmdId ?? payloadObj.__cmdId)) {
            this.callbacks.onRemoteCommand?.(String(msg.command || ''), payloadObj);
          }
        } else if (msg.type === 'viewer:submission') {
          this.callbacks.onViewerSubmission?.(msg.item as ViewerSubmission);
        } else if (msg.type === 'viewer:ack') {
          this.callbacks.onViewerAck?.(Boolean(msg.ok), String(msg.message || ''));
        }
      };

      ws.onclose = () => {
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        if (this.closed) return;
        this.callbacks.onStatus?.('reconnecting');
        const wait = this.retryMs;
        this.retryMs = Math.min(8000, Math.round(this.retryMs * 1.6));
        this.retryTimer = window.setTimeout(() => this.connect(), wait);
      };

      ws.onerror = () => {
        // Handled by onclose auto-reconnect
      };
    } catch {
      // Fallback to BroadcastChannel only
    }
  }

  sendState(
    state: BroadcastState,
    cues: SermonCue[],
    cameras: CameraSource[],
    obsScenes: string[],
  ) {
    this.lastPublished = { state, cues, cameras, obsScenes };
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'state:sync', state, cues, cameras, obsScenes }));
    }
    this.bc?.postMessage({ type: 'state:sync', state, cues, cameras, obsScenes });
  }

  updatePin(pin: string) {
    this.pin = pin.replace(/[^0-9]/g, '').slice(0, 12);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:update_pin', pin: this.pin }));
    }
  }

  sendCommand(command: string, payload: Record<string, unknown> = {}) {
    const cmdId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const enrichedPayload = { ...payload, __cmdId: cmdId };
    // Always fire on BroadcastChannel immediately for sub-2ms same-origin OBS dock/source updates
    try {
      this.bc?.postMessage({ type: 'remote:command', cmdId, command, payload: enrichedPayload });
    } catch {
      // Ignore BroadcastChannel post failure
    }
    // Also send over WebSocket for cross-device / isolated CEF process delivery (deduped by cmdId)
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'remote:command', cmdId, command, payload: enrichedPayload }));
    }
  }

  submitViewerMessage(author: string, handle: string, message: string, platform: SocialPlatform) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'viewer:submit', author, handle, message, platform }));
    } else {
      const item: ViewerSubmission = {
        id: `sub_${Date.now()}`,
        author,
        handle,
        message,
        platform,
        receivedAt: Date.now(),
      };
      this.bc?.postMessage({ type: 'viewer:submission', item });
      this.callbacks.onViewerAck?.(true, 'Sent locally to open studio console.');
    }
  }

  close() {
    this.closed = true;
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    try {
      this.ws?.close();
    } catch {
      // Ignore
    }
    try {
      this.bc?.close();
    } catch {
      // Ignore
    }
  }
}
