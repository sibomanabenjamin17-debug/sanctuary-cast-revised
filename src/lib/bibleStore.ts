import type { BibleTranslation } from '../types';
import { BUNDLED_CATALOG_SOURCE, type BundledBibleId } from './bibleData';

const DB_NAME = 'sanctuarycast_bibles_v1';
const STORE_NAME = 'translations';
export const HIDDEN_BUNDLED_KEY = 'sc_hidden_bundled_bibles';
export const BIBLES_SYNC_KEY = 'sc_bibles_updated_at';

function notifyBibleLibraryChanged(): void {
  try {
    window.localStorage.setItem(BIBLES_SYNC_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadImportedBibles(): Promise<BibleTranslation[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as BibleTranslation[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveImportedBible(translation: BibleTranslation): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(translation);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyBibleLibraryChanged();
}

export async function deleteImportedBible(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notifyBibleLibraryChanged();
}

export function loadHiddenBundledIds(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_BUNDLED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenBundledIds(ids: string[]): void {
  try {
    window.localStorage.setItem(HIDDEN_BUNDLED_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

const inFlightHydrations = new Map<BundledBibleId, Promise<BibleTranslation | null>>();

/**
 * Downloads the complete 66-book public-domain text for a built-in Bible (KJV, WEB, ASV)
 * once from our server proxy and persists it permanently in IndexedDB under its built-in ID.
 */
export function hydrateBundledBible(id: BundledBibleId): Promise<BibleTranslation | null> {
  const existing = inFlightHydrations.get(id);
  if (existing) return existing;

  const meta = BUNDLED_CATALOG_SOURCE[id];
  const task = (async () => {
    try {
      let data: BibleTranslation | null = null;
      try {
        const resp = await fetch(`/api/bible/download/${encodeURIComponent(meta.catalogId)}`);
        if (resp.ok) {
          data = (await resp.json()) as BibleTranslation;
        }
      } catch {
        // Offline or server unavailable; try cached static gzip archive below
      }

      if (!data && id === 'kjv' && typeof DecompressionStream !== 'undefined') {
        try {
          const gzResp = await fetch('/offline-bibles/eng_kjv.json.gz');
          if (gzResp.ok && gzResp.body) {
            const ds = new DecompressionStream('gzip');
            const text = await new Response(gzResp.body.pipeThrough(ds)).text();
            data = JSON.parse(text) as BibleTranslation;
          }
        } catch {
          // Ignore fallback errors
        }
      }

      if (!data?.books || Object.keys(data.books).length < 66) return null;

      const full: BibleTranslation = {
        id,
        code: meta.code,
        name: meta.name,
        language: meta.language,
        format: 'Full 66 Books · Offline',
        isBundled: true,
        verseCount: data.verseCount,
        importedAt: Date.now(),
        books: data.books,
      };
      await saveImportedBible(full);
      return full;
    } catch {
      return null;
    } finally {
      inFlightHydrations.delete(id);
    }
  })();

  inFlightHydrations.set(id, task);
  return task;
}
