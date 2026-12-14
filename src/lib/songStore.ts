import type { SongSection, WorshipSong } from '../types';
import { makeSafeId } from '../types';

const DB_NAME = 'sanctuarycast_songs_v1';
const STORE_NAME = 'songs';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open song database'));
  });
}

export async function loadOfflineSongs(): Promise<WorshipSong[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as WorshipSong[]) || [];
        list.sort((a, b) => a.title.localeCompare(b.title));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineSong(song: WorshipSong): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(song);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save song offline'));
  });
}

export async function deleteOfflineSong(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to remove song'));
  });
}

const SECTION_HEADER_RE =
  /^(?:\[([^\]]{1,40})\]|((?:verse|chorus|pre-?chorus|bridge|tag|outro|intro|refrain|hook|ending|coda|interlude|vamp|stanza|part|kiboko|kiitikio|ubet|inyikirizo|igitero)\s*\d*[a-z]?)\s*:?)$/i;

/**
 * Splits plain or labeled worship lyrics into clean broadcast-ready stanza slides.
 * Pass `maxLinesPerSlide` (1..8) to force a specific number of lines per slide,
 * or 0 / undefined for automatic stanza grouping (splitting > 6-line blocks into 4-line slides).
 */
export function parseLyricsToSections(raw: string, maxLinesPerSlide = 0): SongSection[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) =>
      b
        .split('\n')
        .map((line) => line.replace(/^\s*(?:\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]\s*)+/, '').trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);

  const sections: SongSection[] = [];
  let verseCounter = 1;

  for (const lines of blocks) {
    let label = '';
    let contentLines = lines;

    const headerMatch = lines[0].match(SECTION_HEADER_RE);
    if (headerMatch && lines.length > 1) {
      label = (headerMatch[1] || headerMatch[2] || '').trim();
      label = label.charAt(0).toUpperCase() + label.slice(1);
      contentLines = lines.slice(1);
    } else if (headerMatch && lines.length === 1) {
      // Standalone header before empty line — skip
      continue;
    } else {
      label = `Verse ${verseCounter++}`;
    }

    const explicitLimit =
      Number.isFinite(maxLinesPerSlide) && maxLinesPerSlide > 0
        ? Math.max(1, Math.min(12, Math.floor(maxLinesPerSlide)))
        : 0;

    if (explicitLimit > 0 && contentLines.length > explicitLimit) {
      const totalParts = Math.ceil(contentLines.length / explicitLimit);
      for (let i = 0; i < contentLines.length; i += explicitLimit) {
        const partNum = Math.floor(i / explicitLimit) + 1;
        sections.push({
          id: makeSafeId('sec'),
          label: totalParts > 1 ? `${label} (${partNum}/${totalParts})` : label,
          lines: contentLines.slice(i, i + explicitLimit).join('\n'),
        });
      }
    } else if (explicitLimit === 0 && contentLines.length > 6) {
      // Auto mode: break very long stanza into balanced 4-line projection slides
      const chunkSize = 4;
      const totalParts = Math.ceil(contentLines.length / chunkSize);
      for (let i = 0; i < contentLines.length; i += chunkSize) {
        const partNum = Math.floor(i / chunkSize) + 1;
        sections.push({
          id: makeSafeId('sec'),
          label: totalParts > 1 ? `${label} (${partNum}/${totalParts})` : label,
          lines: contentLines.slice(i, i + chunkSize).join('\n'),
        });
      }
    } else {
      sections.push({
        id: makeSafeId('sec'),
        label,
        lines: contentLines.join('\n'),
      });
    }
  }

  return sections;
}

/**
 * Dynamically re-chunks an existing song's stored sections to display at most
 * `linesPerSlide` lines on screen (0 = keep original stanzas as saved).
 * Deterministic IDs preserve Live/Preview highlight tracking.
 */
export function splitSectionsByLineLimit(
  sections: SongSection[],
  linesPerSlide: number,
): SongSection[] {
  const limit = Math.floor(linesPerSlide);
  if (!Number.isFinite(limit) || limit <= 0) return sections;

  const out: SongSection[] = [];
  for (const sec of sections) {
    const rows = sec.lines
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (rows.length <= limit) {
      out.push(sec);
      continue;
    }
    const baseLabel = sec.label.replace(/\s*\(\d+\/\d+\)$/, '');
    const totalParts = Math.ceil(rows.length / limit);
    for (let i = 0; i < rows.length; i += limit) {
      const partNum = Math.floor(i / limit) + 1;
      out.push({
        id: `${sec.id}_l${limit}_p${partNum}`,
        label: totalParts > 1 ? `${baseLabel} (${partNum}/${totalParts})` : baseLabel,
        lines: rows.slice(i, i + limit).join('\n'),
      });
    }
  }
  return out;
}

export function serializeSectionsToText(sections: SongSection[]): string {
  return sections.map((s) => `[${s.label}]\n${s.lines}`).join('\n\n');
}

/**
 * Parses uploaded .txt, .json, or OpenLyrics .xml song files into WorshipSong entries.
 */
export async function parseSongFile(file: File): Promise<WorshipSong[]> {
  const raw = await file.text();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'txt';
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled Song';

  if (ext === 'json') {
    const parsed = JSON.parse(raw) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const out: WorshipSong[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const title = String(obj.title || baseName).trim();
      const artist = String(obj.artist || obj.author || 'Unknown Artist').trim();
      let sections: SongSection[] = [];
      if (Array.isArray(obj.sections)) {
        sections = obj.sections
          .map((s, idx) => {
            const so = s as Record<string, unknown>;
            const lines = String(so.lines || so.text || '').trim();
            if (!lines) return null;
            return {
              id: makeSafeId('sec'),
              label: String(so.label || `Slide ${idx + 1}`).trim(),
              lines,
            };
          })
          .filter((x): x is SongSection => Boolean(x));
      } else if (typeof obj.lyrics === 'string') {
        sections = parseLyricsToSections(obj.lyrics);
      }
      if (sections.length > 0) {
        out.push({
          id: makeSafeId('song'),
          title,
          artist,
          key: obj.key ? String(obj.key) : undefined,
          language: obj.language ? String(obj.language) : undefined,
          source: 'Imported · JSON',
          sections,
          savedAt: Date.now(),
        });
      }
    }
    if (out.length === 0) throw new Error('No valid song lyrics found in JSON file.');
    return out;
  }

  if (ext === 'xml') {
    const doc = new DOMParser().parseFromString(raw, 'application/xml');
    const title =
      doc.querySelector('titles title, title')?.textContent?.trim() || baseName;
    const artist =
      doc.querySelector('authors author, author')?.textContent?.trim() || 'Unknown Artist';
    const verses = Array.from(doc.querySelectorAll('lyrics verse, verse'));
    const sections: SongSection[] = verses
      .map((el, idx) => {
        const nameAttr = el.getAttribute('name') || '';
        const prettyLabel = /^v(\d+)/i.test(nameAttr)
          ? `Verse ${nameAttr.slice(1)}`
          : /^c(\d*)/i.test(nameAttr)
            ? `Chorus${nameAttr.length > 1 ? ` ${nameAttr.slice(1)}` : ''}`
            : /^b(\d*)/i.test(nameAttr)
              ? `Bridge${nameAttr.length > 1 ? ` ${nameAttr.slice(1)}` : ''}`
              : nameAttr || `Slide ${idx + 1}`;
        const linesEl = el.querySelector('lines') || el;
        const text = (linesEl.innerHTML || linesEl.textContent || '')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('\n');
        if (!text) return null;
        return { id: makeSafeId('sec'), label: prettyLabel, lines: text };
      })
      .filter((x): x is SongSection => Boolean(x));

    if (sections.length === 0) throw new Error('Could not find <verse> lyrics in XML file.');
    return [
      {
        id: makeSafeId('song'),
        title,
        artist,
        source: 'Imported · OpenLyrics XML',
        sections,
        savedAt: Date.now(),
      },
    ];
  }

  // Plain text / ChordPro / SongSelect (.txt, .cho, .pro, .usr)
  const cleaned = raw
    .replace(/\{(?:title|t)\s*:\s*([^}]+)\}/gi, '')
    .replace(/\{(?:subtitle|artist|st|a)\s*:\s*([^}]+)\}/gi, '')
    .replace(/\{[^}]+\}/g, '')
    .replace(/\[[A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?\]/g, '');
  const titleMatch = raw.match(/\{(?:title|t)\s*:\s*([^}]+)\}/i);
  const artistMatch = raw.match(/\{(?:subtitle|artist|a)\s*:\s*([^}]+)\}/i);
  const sections = parseLyricsToSections(cleaned);
  if (sections.length === 0) throw new Error('File contains no readable song lyrics.');

  return [
    {
      id: makeSafeId('song'),
      title: titleMatch ? titleMatch[1].trim() : baseName,
      artist: artistMatch ? artistMatch[1].trim() : 'Imported Song',
      source: `Imported · ${ext.toUpperCase()}`,
      sections,
      savedAt: Date.now(),
    },
  ];
}

// Built-in Public Domain classic worship hymns — ready offline out of the box
export const BUNDLED_SONGS: WorshipSong[] = [
  {
    id: 'hymn_amazing_grace',
    title: 'Amazing Grace',
    artist: 'John Newton (1779)',
    key: 'G',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 1,
    sections: [
      {
        id: 'ag_v1',
        label: 'Verse 1',
        lines: 'Amazing grace! How sweet the sound\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.',
      },
      {
        id: 'ag_v2',
        label: 'Verse 2',
        lines: "’Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed!",
      },
      {
        id: 'ag_v3',
        label: 'Verse 3',
        lines: 'Through many dangers, toils, and snares,\nI have already come;\n’Tis grace hath brought me safe thus far,\nAnd grace will lead me home.',
      },
      {
        id: 'ag_v4',
        label: 'Verse 4',
        lines: 'When we’ve been there ten thousand years,\nBright shining as the sun,\nWe’ve no less days to sing God’s praise\nThan when we’d first begun.',
      },
    ],
  },
  {
    id: 'hymn_holy_holy_holy',
    title: 'Holy, Holy, Holy',
    artist: 'Reginald Heber (1826)',
    key: 'D',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 2,
    sections: [
      {
        id: 'hhh_v1',
        label: 'Verse 1',
        lines: 'Holy, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\nHoly, holy, holy, merciful and mighty!\nGod in three Persons, blessed Trinity!',
      },
      {
        id: 'hhh_v2',
        label: 'Verse 2',
        lines: 'Holy, holy, holy! All the saints adore Thee,\nCasting down their golden crowns around the glassy sea;\nCherubim and seraphim falling down before Thee,\nWho wert, and art, and evermore shalt be.',
      },
      {
        id: 'hhh_v3',
        label: 'Verse 3',
        lines: 'Holy, holy, holy! Though the darkness hide Thee,\nThough the eye of sinful man Thy glory may not see;\nOnly Thou art holy; there is none beside Thee,\nPerfect in power, in love, and purity.',
      },
      {
        id: 'hhh_v4',
        label: 'Verse 4',
        lines: 'Holy, holy, holy! Lord God Almighty!\nAll Thy works shall praise Thy Name, in earth, and sky, and sea;\nHoly, holy, holy, merciful and mighty!\nGod in three Persons, blessed Trinity!',
      },
    ],
  },
  {
    id: 'hymn_it_is_well',
    title: 'It Is Well With My Soul',
    artist: 'Horatio Spafford (1873)',
    key: 'C',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 3,
    sections: [
      {
        id: 'iiw_v1',
        label: 'Verse 1',
        lines: 'When peace like a river attendeth my way,\nWhen sorrows like sea billows roll;\nWhatever my lot, Thou hast taught me to say,\nIt is well, it is well with my soul.',
      },
      {
        id: 'iiw_c',
        label: 'Chorus',
        lines: 'It is well (it is well)\nWith my soul (with my soul),\nIt is well, it is well with my soul.',
      },
      {
        id: 'iiw_v2',
        label: 'Verse 2',
        lines: 'My sin, oh, the bliss of this glorious thought!\nMy sin, not in part but the whole,\nIs nailed to the cross, and I bear it no more,\nPraise the Lord, praise the Lord, O my soul!',
      },
      {
        id: 'iiw_v3',
        label: 'Verse 3',
        lines: 'And Lord, haste the day when the faith shall be sight,\nThe clouds be rolled back as a scroll;\nThe trump shall resound, and the Lord shall descend,\nEven so, it is well with my soul.',
      },
    ],
  },
  {
    id: 'hymn_blessed_assurance',
    title: 'Blessed Assurance',
    artist: 'Fanny Crosby (1873)',
    key: 'D',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 4,
    sections: [
      {
        id: 'ba_v1',
        label: 'Verse 1',
        lines: 'Blessed assurance, Jesus is mine!\nOh, what a foretaste of glory divine!\nHeir of salvation, purchase of God,\nBorn of His Spirit, washed in His blood.',
      },
      {
        id: 'ba_c',
        label: 'Chorus',
        lines: 'This is my story, this is my song,\nPraising my Savior all the day long;\nThis is my story, this is my song,\nPraising my Savior all the day long.',
      },
      {
        id: 'ba_v2',
        label: 'Verse 2',
        lines: 'Perfect submission, perfect delight,\nVisions of rapture now burst on my sight;\nAngels descending bring from above\nEchoes of mercy, whispers of love.',
      },
      {
        id: 'ba_v3',
        label: 'Verse 3',
        lines: 'Perfect submission, all is at rest,\nI in my Savior am happy and blest,\nWatching and waiting, looking above,\nFilled with His goodness, lost in His love.',
      },
    ],
  },
  {
    id: 'hymn_great_is_thy_faithfulness',
    title: 'Great Is Thy Faithfulness',
    artist: 'Thomas Chisholm (1923)',
    key: 'D',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 5,
    sections: [
      {
        id: 'gitf_v1',
        label: 'Verse 1',
        lines: 'Great is Thy faithfulness, O God my Father,\nThere is no shadow of turning with Thee;\nThou changest not, Thy compassions, they fail not;\nAs Thou hast been Thou forever wilt be.',
      },
      {
        id: 'gitf_c',
        label: 'Chorus',
        lines: 'Great is Thy faithfulness! Great is Thy faithfulness!\nMorning by morning new mercies I see;\nAll I have needed Thy hand hath provided—\nGreat is Thy faithfulness, Lord, unto me!',
      },
      {
        id: 'gitf_v2',
        label: 'Verse 2',
        lines: 'Summer and winter, and springtime and harvest,\nSun, moon and stars in their courses above,\nJoin with all nature in manifold witness\nTo Thy great faithfulness, mercy and love.',
      },
      {
        id: 'gitf_v3',
        label: 'Verse 3',
        lines: 'Pardon for sin and a peace that endureth,\nThine own dear presence to cheer and to guide;\nStrength for today and bright hope for tomorrow,\nBlessings all mine, with ten thousand beside!',
      },
    ],
  },
  {
    id: 'hymn_what_a_friend',
    title: 'What a Friend We Have in Jesus',
    artist: 'Joseph Scriven (1855)',
    key: 'F',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 6,
    sections: [
      {
        id: 'waf_v1',
        label: 'Verse 1',
        lines: 'What a friend we have in Jesus,\nAll our sins and griefs to bear!\nWhat a privilege to carry\nEverything to God in prayer!',
      },
      {
        id: 'waf_v2',
        label: 'Verse 2',
        lines: 'Oh, what peace we often forfeit,\nOh, what needless pain we bear,\nAll because we do not carry\nEverything to God in prayer!',
      },
      {
        id: 'waf_v3',
        label: 'Verse 3',
        lines: 'Have we trials and temptations?\nIs there trouble anywhere?\nWe should never be discouraged;\nTake it to the Lord in prayer.',
      },
    ],
  },
  {
    id: 'hymn_be_thou_my_vision',
    title: 'Be Thou My Vision',
    artist: 'Dallan Forgaill / Eleanor Hull (1912)',
    key: 'Eb',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 7,
    sections: [
      {
        id: 'btmv_v1',
        label: 'Verse 1',
        lines: 'Be Thou my Vision, O Lord of my heart;\nNaught be all else to me, save that Thou art—\nThou my best thought, by day or by night,\nWaking or sleeping, Thy presence my light.',
      },
      {
        id: 'btmv_v2',
        label: 'Verse 2',
        lines: 'Be Thou my Wisdom, and Thou my true Word;\nI ever with Thee and Thou with me, Lord;\nThou my great Father, and I Thy true son,\nThou in me dwelling, and I with Thee one.',
      },
      {
        id: 'btmv_v3',
        label: 'Verse 3',
        lines: 'High King of heaven, my victory won,\nMay I reach heaven’s joys, O bright heaven’s Sun!\nHeart of my own heart, whatever befall,\nStill be my Vision, O Ruler of all.',
      },
    ],
  },
  {
    id: 'hymn_come_thou_fount',
    title: 'Come, Thou Fount of Every Blessing',
    artist: 'Robert Robinson (1758)',
    key: 'D',
    language: 'English',
    source: 'Public Domain',
    isBundled: true,
    savedAt: 8,
    sections: [
      {
        id: 'ctf_v1',
        label: 'Verse 1',
        lines: 'Come, Thou Fount of every blessing,\nTune my heart to sing Thy grace;\nStreams of mercy, never ceasing,\nCall for songs of loudest praise.',
      },
      {
        id: 'ctf_v2',
        label: 'Verse 2',
        lines: 'Here I raise my Ebenezer;\nHither by Thy help I’m come;\nAnd I hope, by Thy good pleasure,\nSafely to arrive at home.',
      },
      {
        id: 'ctf_v3',
        label: 'Verse 3',
        lines: 'Oh, to grace how great a debtor\nDaily I’m constrained to be!\nLet Thy goodness, like a fetter,\nBind my wandering heart to Thee.',
      },
    ],
  },
];
