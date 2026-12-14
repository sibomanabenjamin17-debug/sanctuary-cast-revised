import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { buildObsLinksZipBuffer } from './src/server/obsPluginBuilder.ts';
import { buildOfflineDesktopZipBuffer } from './src/server/desktopPackageBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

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

const rooms = new Map<string, RoomRecord>();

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

function getOrCreateRoom(roomCode: string, pin = ''): RoomRecord {
  let room = rooms.get(roomCode);
  if (!room) {
    room = {
      roomCode,
      pin: pin || '2026',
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

// Prune empty rooms idle for > 24 hours
setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 && room.updatedAt < cutoff) {
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // Free public-domain online Bible lookup proxy (bible-api.com)
  const ALLOWED_TRANSLATIONS = new Set([
    'kjv',
    'web',
    'bbe',
    'oeb-us',
    'oeb-cw',
    'webbe',
    'asv',
    'ylt',
    'darby',
    'almeida',
    'rccv',
    'clementine',
    'cherokee',
  ]);

  app.get('/api/bible/lookup', async (req, res) => {
    const rawRef = clampString(req.query.ref, 80);
    const rawTrans = clampString(req.query.translation, 20).toLowerCase() || 'kjv';
    const translation = ALLOWED_TRANSLATIONS.has(rawTrans) ? rawTrans : 'kjv';

    if (!rawRef || !/^[a-zA-Z0-9\s:,\-.\u00C0-\u024F]+$/.test(rawRef)) {
      res.status(400).json({ error: 'Invalid scripture reference.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const targetUrl = `https://bible-api.com/${encodeURIComponent(rawRef)}?translation=${encodeURIComponent(translation)}`;
      const upstream = await fetch(targetUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: 'Passage not found in online public-domain Bible library.',
        });
        return;
      }
      const data = await upstream.json();
      res.json(data);
    } catch {
      res.status(503).json({
        error: 'Online Bible lookup unavailable. Using local library and imported Bible files.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Free openly licensed offline Bible library catalog & full-Bible downloader (bible.helloao.org)
  interface HelloAoRawTranslation {
    id: string;
    name?: string;
    englishName?: string;
    shortName?: string;
    language?: string;
    languageName?: string;
    languageEnglishName?: string;
    textDirection?: string;
    numberOfBooks?: number;
    totalNumberOfChapters?: number;
    totalNumberOfVerses?: number;
    simpleCompleteTranslationApiLink?: string;
    license?: { publicDomain?: boolean };
  }

  interface CatalogEntry {
    id: string;
    code: string;
    name: string;
    englishName: string;
    language: string;
    languageName: string;
    languageEnglishName: string;
    books: number;
    chapters: number;
    verses: number;
    direction: 'ltr' | 'rtl';
    publicDomain: boolean;
  }

  const FRIENDLY_CODES: Record<string, string> = {
    eng_kjv: 'KJV',
    ENGWEBP: 'WEB',
    eng_asv: 'ASV',
    BSB: 'BSB',
    eng_net: 'NET',
    eng_leb: 'LEB',
    eng_bbe: 'BBE',
    eng_dby: 'DBY',
    eng_gnv: 'GNV',
    eng_lsv: 'LSV',
    eng_fbv: 'FBV',
    eng_dra: 'DRA',
    eng_ylt: 'YLT',
    lug_bib: 'LUG',
    nyn_bsu: 'NYN',
    swh_bib: 'SWH',
    swh_ulb: 'SW-ULB',
    ach_abr: 'ACH',
    run_bib: 'RUN',
    kin_ruf: 'KIN-NT',
  };

  const FEATURED_IDS = [
    'BSB',
    'eng_kjv',
    'ENGWEBP',
    'eng_asv',
    'eng_net',
    'eng_leb',
    'eng_bbe',
    'eng_lsv',
    'eng_fbv',
    'eng_dby',
    'eng_gnv',
    'eng_dra',
    'lug_bib',
    'nyn_bsu',
    'swh_bib',
    'swh_ulb',
    'ach_abr',
    'run_bib',
    'kin_ruf',
    'fra_lsg',
    'spa_rvg',
    'spa_r09',
    'por_blj',
    'deu_l12',
    'arb_vdv',
  ];

  const EAST_AFRICA_LANGS = new Set([
    'lug',
    'nyn',
    'swh',
    'swc',
    'kin',
    'run',
    'ach',
    'teo',
    'lgg',
    'xog',
    'luo',
    'kik',
    'kam',
    'luy',
    'amh',
    'orm',
    'tir',
    'som',
  ]);

  let cachedCatalog: CatalogEntry[] = [];
  let cachedCatalogMap = new Map<string, CatalogEntry>();
  let catalogFetchedAt = 0;
  const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;

  async function getBibleCatalog(): Promise<{ list: CatalogEntry[]; map: Map<string, CatalogEntry> }> {
    const now = Date.now();
    if (cachedCatalog.length > 0 && now - catalogFetchedAt < CATALOG_TTL_MS) {
      return { list: cachedCatalog, map: cachedCatalogMap };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const resp = await fetch('https://bible.helloao.org/api/available_translations.json', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        throw new Error(`Upstream catalog responded ${resp.status}`);
      }
      const json = (await resp.json()) as { translations?: HelloAoRawTranslation[] };
      const rawList = Array.isArray(json.translations) ? json.translations : [];
      const entries: CatalogEntry[] = [];
      const map = new Map<string, CatalogEntry>();

      for (const t of rawList) {
        if (!t.id || !/^[A-Za-z0-9_-]{2,40}$/.test(t.id)) continue;
        if (!t.simpleCompleteTranslationApiLink) continue;
        const verses = Number(t.totalNumberOfVerses || 0);
        if (verses < 100) continue;

        const baseCode = (
          FRIENDLY_CODES[t.id] ||
          t.shortName ||
          t.id.replace(/^[a-z]{3}_/, '')
        )
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '')
          .slice(0, 10);

        const entry: CatalogEntry = {
          id: t.id,
          code: baseCode || 'BIB',
          name: String(t.name || t.englishName || t.id).trim(),
          englishName: String(t.englishName || t.name || t.id).trim(),
          language: String(t.language || 'und').toLowerCase(),
          languageName: String(t.languageName || t.languageEnglishName || t.language || '').trim(),
          languageEnglishName: String(t.languageEnglishName || t.languageName || t.language || '').trim(),
          books: Number(t.numberOfBooks || 0),
          chapters: Number(t.totalNumberOfChapters || 0),
          verses,
          direction: t.textDirection === 'rtl' ? 'rtl' : 'ltr',
          publicDomain: Boolean(t.license?.publicDomain),
        };
        entries.push(entry);
        map.set(entry.id, entry);
      }

      cachedCatalog = entries;
      cachedCatalogMap = map;
      catalogFetchedAt = now;
      return { list: entries, map };
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/bible/catalog', async (req, res) => {
    try {
      const { list, map } = await getBibleCatalog();
      const q = clampString(req.query.q, 64).toLowerCase();
      const group = clampString(req.query.group, 24).toLowerCase() || 'featured';
      const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 150);

      let results: CatalogEntry[] = [];

      if (q.length > 0) {
        const terms = q.split(/\s+/).filter(Boolean);
        results = list
          .filter((item) => {
            const hay = `${item.id} ${item.code} ${item.name} ${item.englishName} ${item.language} ${item.languageName} ${item.languageEnglishName}`.toLowerCase();
            return terms.every((term) => hay.includes(term));
          })
          .sort((a, b) => {
            const aExact = a.code.toLowerCase() === q || a.id.toLowerCase() === q ? 1 : 0;
            const bExact = b.code.toLowerCase() === q || b.id.toLowerCase() === q ? 1 : 0;
            if (aExact !== bExact) return bExact - aExact;
            if (b.books !== a.books) return b.books - a.books;
            return b.verses - a.verses;
          });
      } else if (group === 'featured') {
        const seen = new Set<string>();
        for (const id of FEATURED_IDS) {
          const hit = map.get(id);
          if (hit) {
            results.push(hit);
            seen.add(hit.id);
          }
        }
        // Fill in a top French / Spanish / Portuguese full Bible if specific IDs differed
        for (const lang of ['fra', 'spa', 'por', 'deu', 'arb', 'zho', 'hin', 'kor', 'rus']) {
          if (results.some((r) => r.language === lang)) continue;
          const candidate = list
            .filter((x) => x.language === lang && x.books >= 66 && !seen.has(x.id))
            .sort((a, b) => b.verses - a.verses)[0];
          if (candidate) {
            results.push(candidate);
            seen.add(candidate.id);
          }
        }
      } else if (group === 'east-africa') {
        results = list
          .filter((x) => EAST_AFRICA_LANGS.has(x.language))
          .sort((a, b) => b.books - a.books || a.languageEnglishName.localeCompare(b.languageEnglishName));
      } else if (group === 'all') {
        results = [...list].sort(
          (a, b) => b.books - a.books || a.languageEnglishName.localeCompare(b.languageEnglishName),
        );
      } else {
        results = list
          .filter((x) => x.language === group)
          .sort((a, b) => b.books - a.books || b.verses - a.verses);
      }

      res.json({
        totalAvailable: list.length,
        matched: results.length,
        translations: results.slice(0, limit),
      });
    } catch {
      res.status(503).json({
        error: 'Could not load online Bible catalog. Check your internet connection or import a local Bible file.',
      });
    }
  });

  interface CachedBiblePayload {
    jsonBuf: Buffer;
    gzBuf: Buffer;
    cachedAt: number;
  }
  const bibleDownloadCache = new Map<string, CachedBiblePayload>();
  const MAX_CACHED_BIBLES = 8;

  function sendCachedBible(req: express.Request, res: express.Response, entry: CachedBiblePayload) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Vary', 'Accept-Encoding');
    const accept = String(req.headers['accept-encoding'] || '');
    if (accept.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gzBuf.length));
      res.send(entry.gzBuf);
    } else {
      res.setHeader('Content-Length', String(entry.jsonBuf.length));
      res.send(entry.jsonBuf);
    }
  }

  app.get('/api/bible/download/:id', async (req, res) => {
    const rawId = clampString(req.params.id, 40);
    if (!rawId || !/^[A-Za-z0-9_-]{2,40}$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid Bible translation ID.' });
      return;
    }

    const cached = bibleDownloadCache.get(rawId);
    if (cached) {
      sendCachedBible(req, res, cached);
      return;
    }

    const localGzPath = path.resolve(__dirname, 'public', 'offline-bibles', `${rawId}.json.gz`);
    if (fs.existsSync(localGzPath)) {
      try {
        const gzBuf = fs.readFileSync(localGzPath);
        const jsonBuf = gunzipSync(gzBuf);
        const entry: CachedBiblePayload = { jsonBuf, gzBuf, cachedAt: Date.now() };
        bibleDownloadCache.set(rawId, entry);
        sendCachedBible(req, res, entry);
        return;
      } catch {
        // Fall through to online archive if local archive is unreadable
      }
    }

    try {
      const { map } = await getBibleCatalog();
      const meta = map.get(rawId);
      if (!meta) {
        res.status(404).json({ error: 'Translation not found in the online free Bible catalog.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        // Strict allowlisted origin + verified catalog ID prevents SSRF
        const upstreamUrl = `https://bible.helloao.org/api/${encodeURIComponent(meta.id)}/complete.simple.json`;
        const upstream = await fetch(upstreamUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Failed to download ${meta.code} from online archive.` });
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
          const chaps = Array.isArray(b.chapters) ? b.chapters : [];
          for (const chWrap of chaps) {
            const chNum = Number(chWrap.chapter?.number || 0);
            if (!Number.isFinite(chNum) || chNum < 1) continue;
            const content = Array.isArray(chWrap.chapter?.content) ? chWrap.chapter!.content! : [];
            for (const item of content) {
              if (item.type !== 'verse') continue;
              const vNum = Number(item.number || 0);
              const text = typeof item.text === 'string'
                ? item.text.replace(/\s+/g, ' ').trim()
                : '';
              if (!Number.isFinite(vNum) || vNum < 1 || !text) continue;
              if (!books[bookName]) books[bookName] = {};
              if (!books[bookName][chNum]) books[bookName][chNum] = {};
              books[bookName][chNum][vNum] = text;
              verseCount++;
            }
          }
        }

        if (verseCount === 0) {
          res.status(502).json({ error: 'Downloaded translation contained no readable verses.' });
          return;
        }

        const responseObj = {
          id: `dl_${meta.id.toLowerCase()}`,
          code: meta.code,
          name: meta.englishName || meta.name,
          language: meta.language,
          format: 'Online Offline-Pack',
          verseCount,
          importedAt: Date.now(),
          isBundled: false,
          books,
        };
        const jsonBuf = Buffer.from(JSON.stringify(responseObj), 'utf8');
        const gzBuf = gzipSync(jsonBuf, { level: 6 });

        if (bibleDownloadCache.size >= MAX_CACHED_BIBLES) {
          const oldestKey = bibleDownloadCache.keys().next().value;
          if (oldestKey) bibleDownloadCache.delete(oldestKey);
        }
        const cacheEntry: CachedBiblePayload = { jsonBuf, gzBuf, cachedAt: Date.now() };
        bibleDownloadCache.set(meta.id, cacheEntry);

        sendCachedBible(req, res, cacheEntry);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.status(503).json({
        error: 'Download timed out or failed. Check your internet connection and try again.',
      });
    }
  });

  // Free online worship song & lyrics search proxy (lrclib.net with lyrics.ovh fallback)
  function stripLrcTimestamps(synced: string): string {
    return synced
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]\s*)+/, '').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  app.get('/api/songs/search', async (req, res) => {
    const q = clampString(req.query.q, 100);
    if (!q || q.length < 2) {
      res.status(400).json({ error: 'Enter at least 2 characters to search songs.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const targetUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
      const upstream = await fetch(targetUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'SanctuaryCast/1.0 (Free Worship Broadcast Studio)',
        },
      });

      const items: Array<{
        id: string;
        title: string;
        artist: string;
        album: string;
        duration: number;
        lyrics: string;
        source: string;
      }> = [];

      if (upstream.ok) {
        const raw = (await upstream.json()) as Array<{
          id?: number;
          trackName?: string;
          name?: string;
          artistName?: string;
          albumName?: string;
          duration?: number;
          instrumental?: boolean;
          plainLyrics?: string | null;
          syncedLyrics?: string | null;
        }>;

        const seen = new Set<string>();
        for (const r of Array.isArray(raw) ? raw : []) {
          if (r.instrumental) continue;
          const plain =
            (typeof r.plainLyrics === 'string' && r.plainLyrics.trim()) ||
            (typeof r.syncedLyrics === 'string' && stripLrcTimestamps(r.syncedLyrics)) ||
            '';
          if (plain.length < 25) continue;

          const title = String(r.trackName || r.name || '').trim();
          const artist = String(r.artistName || 'Unknown Artist').trim();
          if (!title) continue;

          const dedupeKey = `${title.toLowerCase().replace(/[^a-z0-9]/g, '')}_${artist.toLowerCase().replace(/[^a-z0-9]/g, '')}_${plain.length}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);

          items.push({
            id: `lrc_${r.id ?? items.length}`,
            title,
            artist,
            album: String(r.albumName || '').trim(),
            duration: Number(r.duration || 0),
            lyrics: plain.replace(/\r\n/g, '\n').trim(),
            source: 'LRCLIB',
          });
          if (items.length >= 24) break;
        }
      }

      // Optional fallback to lyrics.ovh when user types "Artist - Song Title" and lrclib had no matches
      if (items.length === 0 && q.includes(' - ')) {
        const [artistPart, ...titleParts] = q.split(' - ');
        const artist = artistPart.trim();
        const title = titleParts.join(' - ').trim();
        if (artist.length >= 2 && title.length >= 2) {
          try {
            const ovhResp = await fetch(
              `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
              { signal: controller.signal, headers: { Accept: 'application/json' } },
            );
            if (ovhResp.ok) {
              const ovhData = (await ovhResp.json()) as { lyrics?: string };
              const text = typeof ovhData.lyrics === 'string' ? ovhData.lyrics.replace(/\r\n/g, '\n').trim() : '';
              if (text.length >= 25) {
                items.push({
                  id: `ovh_${Date.now()}`,
                  title,
                  artist,
                  album: '',
                  duration: 0,
                  lyrics: text,
                  source: 'Lyrics.ovh',
                });
              }
            }
          } catch {
            // Fallback failed silently
          }
        }
      }

      res.json({ query: q, count: items.length, songs: items });
    } catch {
      res.status(503).json({
        error: 'Online song search unavailable. Check your internet connection or use your offline song library.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Downloadable minimal ZIP containing only the OBS Control Dock link & Browser Source link
  const pluginZipRate = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/obs-plugin/download', async (req, res) => {
    const clientKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = pluginZipRate.get(clientKey);
    if (!bucket || now >= bucket.resetAt) {
      pluginZipRate.set(clientKey, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 30) {
      res.status(429).json({ error: 'Too many download requests. Please wait a minute and try again.' });
      return;
    } else {
      bucket.count += 1;
    }

    if (pluginZipRate.size > 500) {
      for (const [k, v] of pluginZipRate) {
        if (now >= v.resetAt) pluginZipRate.delete(k);
      }
    }

    const qRoom = typeof req.query.room === 'string' ? req.query.room : undefined;
    const qPin = typeof req.query.pin === 'string' ? req.query.pin : undefined;

    const forwardedHost = (req.get('x-forwarded-host') || '').split(',')[0].trim();
    const rawHost = forwardedHost || (req.get('host') || '').trim();
    const candidateOrigin = rawHost ? `https://${rawHost}` : undefined;

    try {
      const { buffer, fileCount } = await buildObsLinksZipBuffer({
        roomCode: qRoom,
        pin: qPin,
        baseUrl: candidateOrigin,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="SanctuaryCast-OBS-Links.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Package-Files', String(fileCount));
      res.end(buffer);
    } catch {
      res.status(500).json({ error: 'Could not generate the OBS links ZIP archive.' });
    }
  });

  // Downloadable self-contained Offline Desktop Package (.zip) with embedded server, full offline assets & Windows .exe builder
  const execFileAsync = promisify(execFile);
  let desktopBuildInFlight: Promise<void> | null = null;

  async function ensureDesktopAppBundle(): Promise<void> {
    const distHtml = path.resolve(__dirname, 'desktop', 'app', 'dist', 'index.html');
    const serverCjs = path.resolve(__dirname, 'desktop', 'app', 'server.cjs');
    if (fs.existsSync(distHtml) && fs.existsSync(serverCjs)) return;

    if (!desktopBuildInFlight) {
      desktopBuildInFlight = (async () => {
        try {
          if (!fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'))) {
            await execFileAsync('npm', ['run', 'build'], { cwd: __dirname, timeout: 120_000 });
          } else {
            await execFileAsync('npm', ['run', 'build:desktop'], { cwd: __dirname, timeout: 60_000 });
          }
        } finally {
          desktopBuildInFlight = null;
        }
      })();
    }
    await desktopBuildInFlight;
  }

  app.get('/api/desktop-app/download', async (req, res) => {
    const clientKey = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const bucket = pluginZipRate.get(`desktop:${clientKey}`);
    if (!bucket || now >= bucket.resetAt) {
      pluginZipRate.set(`desktop:${clientKey}`, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 15) {
      res.status(429).json({ error: 'Too many download requests. Please wait a minute and try again.' });
      return;
    } else {
      bucket.count += 1;
    }

    const qRoom = typeof req.query.room === 'string' ? req.query.room : undefined;
    const qPin = typeof req.query.pin === 'string' ? req.query.pin : undefined;

    try {
      await ensureDesktopAppBundle();
      const { buffer, fileCount } = await buildOfflineDesktopZipBuffer({
        projectRoot: __dirname,
        roomCode: qRoom,
        pin: qPin,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="SanctuaryCast-Offline-Desktop.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Package-Files', String(fileCount));
      res.end(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not package Offline Desktop bundle.',
      });
    }
  });

  // Serve static files or Vite dev middleware
  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest') || filePath.endsWith(`${path.sep}manifest.json`)) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith(`${path.sep}sw.js`)) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);

  // Ultra-low-latency WebSocket broadcast relay on /ws/broadcast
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
        if (!roomCode || roomCode.length < 4) {
          ws.send(JSON.stringify({ type: 'room:error', message: 'Invalid room code.' }));
          return;
        }
        if (!['studio', 'overlay', 'remote', 'viewer'].includes(role)) return;

        // Clean up prior room membership if switching
        if (meta) {
          const prev = rooms.get(meta.roomCode);
          if (prev) {
            prev.clients.delete(meta);
            broadcastToRoom(prev, presencePayload(prev));
          }
        }

        const pin = sanitizePin(msg.pin);
        const room = getOrCreateRoom(roomCode, pin);

        let authorized = true;
        if (role === 'studio') {
          if (pin.length >= 4) {
            room.pin = pin;
          }
          authorized = true;
        } else if (role === 'remote') {
          authorized = room.pin === '' || pin === room.pin;
          if (!authorized) {
            ws.send(
              JSON.stringify({
                type: 'auth:error',
                message: 'Incorrect remote control PIN. Check the Studio Console.',
              }),
            );
            return;
          }
        }

        meta = {
          ws,
          roomCode,
          role,
          authorized,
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
        if (nextPin.length >= 4) {
          room.pin = nextPin;
        }
        return;
      }

      if (msg.type === 'state:sync' && (meta.role === 'studio' || (meta.role === 'remote' && meta.authorized))) {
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
          {
            type: 'remote:command',
            command,
            payload,
            sentAt: Date.now(),
          },
          (client) => client.role === 'studio',
        );
        return;
      }

      if (msg.type === 'viewer:submit' && meta.role === 'viewer') {
        const now = Date.now();
        if (now - meta.lastSubmitAt < 4000) {
          ws.send(JSON.stringify({ type: 'viewer:ack', ok: false, message: 'Please wait a few seconds before sending again.' }));
          return;
        }
        const author = clampString(msg.author, 80);
        const handle = clampString(msg.handle, 80);
        const message = clampString(msg.message, 600);
        const platformRaw = clampString(msg.platform, 24);
        const platform = ['prayer', 'congregation', 'youtube', 'facebook'].includes(platformRaw)
          ? platformRaw
          : 'prayer';

        if (!author || !message) {
          ws.send(JSON.stringify({ type: 'viewer:ack', ok: false, message: 'Name and message are required.' }));
          return;
        }
        meta.lastSubmitAt = now;

        const submission = {
          id: `sub_${now}_${Math.random().toString(36).slice(2, 7)}`,
          author,
          handle,
          message,
          platform,
          receivedAt: now,
        };

        broadcastToRoom(
          room,
          { type: 'viewer:submission', item: submission },
          (client) => client.role === 'studio',
        );
        ws.send(JSON.stringify({ type: 'viewer:ack', ok: true, message: 'Received by the sanctuary media desk.' }));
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

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SanctuaryCast studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SanctuaryCast server:', err);
  process.exit(1);
});
