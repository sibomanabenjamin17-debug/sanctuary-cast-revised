import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { buildObsLinksZipBuffer } from '../src/server/obsPluginBuilder.ts';

type ClientRole = 'studio' | 'overlay' | 'remote' | 'viewer';

interface ClientMeta {
  ws: WebSocket;
  roomCode: string;
  role: ClientRole;
  authorized: boolean;
  lastSubmitAt: number;
}

interface RoomRecord {
  roomCode: string;
  pin: string;
  state: Record<string, unknown> | null;
  cues: unknown[];
  cameras: unknown[];
  obsScenes: string[];
  clients: Set<ClientMeta>;
  updatedAt: number;
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

function sanitizePin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^0-9]/g, '').slice(0, 12);
}

function clampString(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, max);
}

export interface OfflineServerHandle {
  port: number;
  host: string;
  baseUrl: string;
  close: () => Promise<void>;
}

export async function startOfflineServer(opts?: {
  port?: number;
  host?: string;
  distDir?: string;
}): Promise<OfflineServerHandle> {
  const preferredPort = Number(opts?.port ?? process.env.SANCTUARY_PORT ?? 41935);
  const host = opts?.host ?? process.env.SANCTUARY_HOST ?? '127.0.0.1';
  const distDir =
    opts?.distDir ||
    process.env.SANCTUARY_DIST_DIR ||
    path.resolve(__dirname, 'dist');

  const rooms = new Map<string, RoomRecord>();

  function getOrCreateRoom(roomCode: string, pin = ''): RoomRecord {
    let room = rooms.get(roomCode);
    if (!room) {
      room = {
        roomCode,
        pin: pin || '2468',
        state: null,
        cues: [],
        cameras: [],
        obsScenes: [],
        clients: new Set(),
        updatedAt: Date.now(),
      };
      rooms.set(roomCode, room);
    }
    return room;
  }

  function presencePayload(room: RoomRecord) {
    let studios = 0;
    let overlays = 0;
    let remotes = 0;
    let viewers = 0;
    for (const client of room.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.role === 'studio') studios++;
      else if (client.role === 'overlay') overlays++;
      else if (client.role === 'remote' && client.authorized) remotes++;
      else if (client.role === 'viewer') viewers++;
    }
    return { type: 'room:presence', studios, overlays, remotes, viewers };
  }

  function broadcastToRoom(
    room: RoomRecord,
    payload: unknown,
    filter?: (client: ClientMeta) => boolean,
  ) {
    const serialized = JSON.stringify(payload);
    for (const client of room.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (filter && !filter(client)) continue;
      client.ws.send(serialized);
    }
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  let boundPort = preferredPort;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'desktop-offline', port: boundPort, activeRooms: rooms.size });
  });

  // Offline-first Bible download route: serves bundled gzipped Bible archives immediately without internet
  app.get('/api/bible/download/:id', async (req, res) => {
    const rawId = clampString(req.params.id, 40);
    if (!rawId || !/^[A-Za-z0-9_-]{2,40}$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid Bible translation ID.' });
      return;
    }

    const gzFile = path.join(distDir, 'offline-bibles', `${rawId}.json.gz`);
    if (fs.existsSync(gzFile)) {
      try {
        const gzBuf = fs.readFileSync(gzFile);
        const jsonBuf = gunzipSync(gzBuf);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(jsonBuf);
        return;
      } catch {
        // Fall through
      }
    }

    // Optional online fallback if user has internet and requests extra catalog translations
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const upstream = await fetch(
        `https://bible.helloao.org/api/${encodeURIComponent(rawId)}/complete.simple.json`,
        { signal: controller.signal, headers: { Accept: 'application/json' } },
      );
      if (!upstream.ok) {
        res.status(404).json({ error: 'Translation unavailable offline.' });
        return;
      }
      const payload = (await upstream.json()) as {
        books?: Array<{
          id?: string;
          name?: string;
          commonName?: string;
          order?: number;
          chapters?: Array<{
            chapter?: {
              number?: number;
              content?: Array<{ type?: string; number?: number; text?: string }>;
            };
          }>;
        }>;
      };
      const rawBooks = Array.isArray(payload.books) ? [...payload.books] : [];
      rawBooks.sort((a, b) => Number(a.order ?? 999) - Number(b.order ?? 999));
      const books: Record<string, Record<number, Record<number, string>>> = {};
      let verseCount = 0;
      for (const b of rawBooks) {
        const bookName = String(b.commonName || b.name || b.id || '').trim();
        if (!bookName) continue;
        for (const chWrap of b.chapters || []) {
          const chNum = Number(chWrap.chapter?.number || 0);
          if (!Number.isFinite(chNum) || chNum < 1) continue;
          for (const item of chWrap.chapter?.content || []) {
            if (item.type !== 'verse' || typeof item.text !== 'string') continue;
            const vNum = Number(item.number || 0);
            const txt = item.text.replace(/\s+/g, ' ').trim();
            if (!Number.isFinite(vNum) || vNum < 1 || !txt) continue;
            if (!books[bookName]) books[bookName] = {};
            if (!books[bookName][chNum]) books[bookName][chNum] = {};
            books[bookName][chNum][vNum] = txt;
            verseCount++;
          }
        }
      }
      res.json({
        id: `dl_${rawId.toLowerCase()}`,
        code: rawId.toUpperCase().slice(0, 8),
        name: rawId,
        language: 'Unknown',
        format: 'Online Offline-Pack',
        verseCount,
        importedAt: Date.now(),
        isBundled: false,
        books,
      });
    } catch {
      res.status(503).json({
        error: 'Offline mode: import .SQLite3 / .XML / .JSON / .ZIP Bible files directly inside Scripture or OBS Dock.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/obs-plugin/download', async (req, res) => {
    const qRoom = typeof req.query.room === 'string' ? req.query.room : undefined;
    const qPin = typeof req.query.pin === 'string' ? req.query.pin : undefined;
    const localBaseUrl = `http://127.0.0.1:${boundPort}`;
    try {
      const { buffer, fileCount } = await buildObsLinksZipBuffer({
        roomCode: qRoom,
        pin: qPin,
        baseUrl: localBaseUrl,
        allowLoopback: true,
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="SanctuaryCast-OBS-Links.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Package-Files', String(fileCount));
      res.end(buffer);
    } catch {
      res.status(500).json({ error: 'Could not generate OBS links ZIP.' });
    }
  });

  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.webmanifest') || filePath.endsWith(`${path.sep}manifest.json`)) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        }
      },
    }),
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      next();
      return;
    }
    const indexFile = path.join(distDir, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
    } else {
      res.status(404).send('Offline desktop build files missing.');
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/broadcast',
    maxPayload: 4 * 1024 * 1024,
  });

  wss.on('connection', (ws) => {
    let meta: ClientMeta | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }

      if (msg.type === 'room:join') {
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const role = msg.role as ClientRole;
        if (!roomCode || roomCode.length < 4) return;
        if (!['studio', 'overlay', 'remote', 'viewer'].includes(role)) return;

        if (meta) {
          const prev = rooms.get(meta.roomCode);
          if (prev) {
            prev.clients.delete(meta);
            broadcastToRoom(prev, presencePayload(prev));
          }
        }

        const pin = sanitizePin(msg.pin);
        const room = getOrCreateRoom(roomCode, pin);

        if (role === 'studio' && pin.length >= 4) {
          room.pin = pin;
        } else if (role === 'remote' && room.pin !== '' && pin !== room.pin) {
          ws.send(
            JSON.stringify({
              type: 'auth:error',
              message: 'Incorrect remote control PIN. Check the Studio Console.',
            }),
          );
          return;
        }

        meta = {
          ws,
          roomCode,
          role,
          authorized: true,
          lastSubmitAt: 0,
        };
        room.clients.add(meta);
        room.updatedAt = Date.now();

        ws.send(
          JSON.stringify({
            type: 'room:joined',
            roomCode,
            role,
            state: room.state,
            cues: role === 'remote' || role === 'studio' ? room.cues : [],
            cameras: role === 'remote' || role === 'studio' ? room.cameras : [],
            obsScenes: role === 'remote' || role === 'studio' ? room.obsScenes : [],
          }),
        );
        broadcastToRoom(room, presencePayload(room));
        return;
      }

      if (!meta || !meta.authorized) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      room.updatedAt = Date.now();

      if (msg.type === 'room:update_pin' && meta.role === 'studio') {
        const nextPin = sanitizePin(msg.pin);
        if (nextPin.length >= 4) room.pin = nextPin;
        return;
      }

      if (msg.type === 'state:sync' && (meta.role === 'studio' || meta.role === 'remote')) {
        if (msg.state && typeof msg.state === 'object') {
          room.state = msg.state as Record<string, unknown>;
        }
        if (Array.isArray(msg.cues) && meta.role === 'studio') {
          room.cues = msg.cues.slice(0, 120);
        }
        if (Array.isArray(msg.cameras) && meta.role === 'studio') {
          room.cameras = msg.cameras.slice(0, 16);
        }
        if (Array.isArray(msg.obsScenes) && meta.role === 'studio') {
          room.obsScenes = msg.obsScenes.filter((s): s is string => typeof s === 'string').slice(0, 40);
        }
        broadcastToRoom(
          room,
          {
            type: 'state:sync',
            state: room.state,
            cues: room.cues,
            cameras: room.cameras,
            obsScenes: room.obsScenes,
          },
          (client) => client !== meta && client.role !== 'viewer',
        );
        return;
      }

      if (msg.type === 'remote:command' && (meta.role === 'remote' || meta.role === 'studio')) {
        const command = clampString(msg.command, 40);
        if (!command) return;
        const payload = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};
        broadcastToRoom(
          room,
          { type: 'remote:command', command, payload, sentAt: Date.now() },
          (client) => client.role === 'studio',
        );
      }
    });

    ws.on('close', () => {
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (room) {
        room.clients.delete(meta);
        broadcastToRoom(room, presencePayload(room));
      }
      meta = null;
    });
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.listen(0, host);
        return;
      }
      reject(err);
    };
    server.once('error', onError);
    server.listen(preferredPort, host, () => {
      server.off('error', onError);
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        boundPort = addr.port;
      }
      resolve();
    });
  });

  return {
    port: boundPort,
    host,
    baseUrl: `http://${host}:${boundPort}`,
    close: async () => {
      for (const client of wss.clients) {
        client.close();
      }
      await new Promise<void>((res) => wss.close(() => res()));
      await new Promise<void>((res) => server.close(() => res()));
    },
  };
}

// Allow running directly as a standalone offline Node server: `node server.cjs`
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  startOfflineServer()
    .then((handle) => {
      console.log(`SanctuaryCast Offline Server running at ${handle.baseUrl}`);
    })
    .catch((err) => {
      console.error('Failed to start offline server:', err);
      process.exit(1);
    });
}
