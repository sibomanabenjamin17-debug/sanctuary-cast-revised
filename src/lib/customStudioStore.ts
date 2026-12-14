import type {
  BackgroundTemplate,
  CustomBackground,
  CustomBgPattern,
  LiveLayerKey,
  SectionTemplate,
  SectionThemeMap,
  SlidePayload,
} from '../types';
import { BACKGROUND_TEMPLATES, PRESET_THEMES } from './templates';

export const CUSTOM_BG_STORAGE_KEY = 'sc_custom_backgrounds';
export const SECTION_TEMPLATES_STORAGE_KEY = 'sc_section_templates';
export const SECTION_THEMES_STORAGE_KEY = 'sc_section_themes';

export function buildPatternCss(pattern: CustomBgPattern, opacity: number): string {
  const op = Math.max(0, Math.min(0.75, opacity));
  if (pattern === 'none' || op <= 0.005) return '';
  switch (pattern) {
    case 'rays':
      return `conic-gradient(from 195deg at 50% -12%, transparent 0deg, rgba(255,232,175,${(op * 0.9).toFixed(2)}) 16deg, transparent 34deg, rgba(255,244,214,${(op * 0.55).toFixed(2)}) 50deg, transparent 74deg, rgba(255,232,175,${(op * 0.8).toFixed(2)}) 92deg, transparent 118deg)`;
    case 'bokeh':
      return [
        `radial-gradient(circle 220px at 14% 26%, rgba(255,220,145,${(op * 0.55).toFixed(2)}), transparent 70%)`,
        `radial-gradient(circle 160px at 84% 22%, rgba(255,240,200,${(op * 0.45).toFixed(2)}), transparent 70%)`,
        `radial-gradient(circle 260px at 78% 82%, rgba(228,179,82,${(op * 0.42).toFixed(2)}), transparent 72%)`,
        `radial-gradient(circle 140px at 22% 78%, rgba(255,255,255,${(op * 0.3).toFixed(2)}), transparent 70%)`,
        `radial-gradient(circle 110px at 56% 14%, rgba(255,232,175,${(op * 0.35).toFixed(2)}), transparent 70%)`,
      ].join(', ');
    case 'grid':
      return `linear-gradient(rgba(255,255,255,${(op * 0.28).toFixed(3)}) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,${(op * 0.28).toFixed(3)}) 1px, transparent 1px)`;
    case 'arch':
      return [
        `radial-gradient(ellipse 46% 92% at 50% 100%, transparent 66%, rgba(228,179,82,${(op * 0.72).toFixed(2)}) 67%, transparent 68.5%)`,
        `radial-gradient(ellipse 58% 104% at 50% 100%, transparent 72%, rgba(255,255,255,${(op * 0.25).toFixed(2)}) 72.7%, transparent 73.6%)`,
      ].join(', ');
    case 'bars':
      return `repeating-linear-gradient(90deg, rgba(255,255,255,${(op * 0.22).toFixed(3)}) 0px, rgba(255,255,255,${(op * 0.22).toFixed(3)}) 2px, transparent 2px, transparent 64px)`;
    default:
      return '';
  }
}

export function buildCustomBackgroundCss(bg: CustomBackground): string {
  if (bg.mode === 'solid') {
    return bg.colorA || '#0B0D11';
  }
  const stops = bg.useThirdColor
    ? `${bg.colorA} 0%, ${bg.colorB} 52%, ${bg.colorC} 100%`
    : `${bg.colorA} 0%, ${bg.colorB} 100%`;

  if (bg.gradientType === 'radial') {
    return `radial-gradient(ellipse 90% 80% at 50% 35%, ${stops})`;
  }
  if (bg.gradientType === 'conic') {
    return `conic-gradient(from ${Math.round(bg.angle)}deg at 50% 50%, ${bg.colorA}, ${bg.colorB}, ${
      bg.useThirdColor ? `${bg.colorC}, ` : ''
    }${bg.colorA})`;
  }
  return `linear-gradient(${Math.round(bg.angle)}deg, ${stops})`;
}

export function toBackgroundTemplate(bg: CustomBackground): BackgroundTemplate {
  const gradientCss = buildCustomBackgroundCss(bg);
  const patternCss = buildPatternCss(bg.pattern, bg.patternOpacity);
  return {
    id: bg.id,
    name: bg.name || 'Custom Background',
    category: 'custom',
    imageUrl: bg.mode === 'image' && bg.imageUrl ? bg.imageUrl : undefined,
    gradientCss,
    patternCss: patternCss || undefined,
    vignetteOpacity: bg.vignette,
    imageBlur: bg.mode === 'image' ? bg.imageBlur : 0,
    imageBrightness: bg.mode === 'image' ? bg.imageBrightness : 1,
    motionClass: bg.animated && bg.mode !== 'image' ? 'animate-sanctuary-aurora' : undefined,
    description:
      bg.mode === 'image'
        ? 'Custom uploaded photo background'
        : bg.mode === 'solid'
          ? `Solid ${bg.colorA}`
          : `Custom ${bg.gradientType} gradient`,
    isCustom: true,
  };
}

export function getAllBackgroundTemplates(customs: BackgroundTemplate[] = []): BackgroundTemplate[] {
  const seen = new Set<string>();
  const out: BackgroundTemplate[] = [];
  for (const c of customs) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  }
  for (const b of BACKGROUND_TEMPLATES) {
    if (!seen.has(b.id)) {
      seen.add(b.id);
      out.push(b);
    }
  }
  return out;
}

export const STARTER_SECTION_TEMPLATES: SectionTemplate[] = [
  {
    id: 'st_scripture_cathedral',
    name: 'Cathedral Scripture Full',
    target: 'scripture',
    isStarter: true,
    createdAt: 1,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_scripture_cathedral',
      name: 'Cathedral Scripture Full',
      layout: 'fullscreen',
      backgroundId: 'obsidian-gold-arch',
      transparentBg: false,
      fontFamily: 'serif',
      fontSize: 44,
      textAlign: 'center',
      accentColor: '#E4B352',
      textColor: '#F8F7F4',
      panelColor: '#0E1116',
      panelOpacity: 0.42,
      backdropBlur: 12,
      scrimOpacity: 0.28,
      borderRadius: 14,
      transition: 'rise',
      transitionMs: 360,
    },
  },
  {
    id: 'st_scripture_dual',
    name: 'Clean Dual-Bible Split',
    target: 'scripture',
    isStarter: true,
    createdAt: 2,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_scripture_dual',
      name: 'Clean Dual-Bible Split',
      layout: 'dual-split',
      backgroundId: 'frosted-broadcast-navy',
      transparentBg: false,
      fontFamily: 'serif',
      fontSize: 38,
      textAlign: 'left',
      accentColor: '#F2C567',
      textColor: '#F8FAFC',
      panelColor: '#0B1220',
      panelOpacity: 0.72,
      backdropBlur: 16,
      scrimOpacity: 0.34,
      borderRadius: 14,
      transition: 'crossfade',
      transitionMs: 300,
    },
  },
  {
    id: 'st_songs_cinema',
    name: 'Worship Lyrics Cinema',
    target: 'songs',
    isStarter: true,
    createdAt: 3,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_songs_cinema',
      name: 'Worship Lyrics Cinema',
      layout: 'fullscreen',
      backgroundId: 'starlit-vigil',
      transparentBg: false,
      fontFamily: 'sans',
      fontSize: 48,
      lineHeight: 1.32,
      textAlign: 'center',
      accentColor: '#E4B352',
      textColor: '#FFFFFF',
      panelColor: '#070A12',
      panelOpacity: 0.16,
      backdropBlur: 6,
      scrimOpacity: 0.25,
      shadowStrength: 0.9,
      borderRadius: 12,
      showVerseNumbers: false,
      showTranslation: true,
      transition: 'blur',
      transitionMs: 380,
    },
  },
  {
    id: 'st_songs_ribbon',
    name: 'Worship Upper Ribbon',
    target: 'songs',
    isStarter: true,
    createdAt: 4,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_songs_ribbon',
      name: 'Worship Upper Ribbon',
      layout: 'upper-ribbon',
      backgroundId: 'alpha-transparent',
      transparentBg: true,
      fontFamily: 'sans',
      fontSize: 36,
      lineHeight: 1.28,
      textAlign: 'center',
      accentColor: '#F5CB70',
      textColor: '#FFFFFF',
      panelColor: '#0B0F17',
      panelOpacity: 0.78,
      backdropBlur: 14,
      scrimOpacity: 0,
      shadowStrength: 0.85,
      borderRadius: 10,
      showVerseNumbers: false,
      showTranslation: true,
      transition: 'rise',
      transitionMs: 300,
    },
  },
  {
    id: 'st_preacher_gold',
    name: 'Broadcast Gold Preacher L3',
    target: 'preacher',
    isStarter: true,
    createdAt: 5,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_preacher_gold',
      name: 'Broadcast Gold Preacher L3',
      layout: 'lower-third',
      lowerThirdStyle: 'broadcast-bar',
      backgroundId: 'alpha-transparent',
      transparentBg: true,
      fontFamily: 'sans',
      fontSize: 34,
      textAlign: 'left',
      accentColor: '#D99B26',
      textColor: '#FFFFFF',
      panelColor: '#0D1017',
      panelOpacity: 0.9,
      backdropBlur: 16,
      scrimOpacity: 0,
      shadowStrength: 0.75,
      borderRadius: 12,
      lowerThirdMargin: 48,
      transition: 'slide',
      transitionMs: 340,
    },
  },
  {
    id: 'st_preacher_glass',
    name: 'Frosted Glass Lower Third',
    target: 'preacher',
    isStarter: true,
    createdAt: 6,
    theme: {
      ...PRESET_THEMES[0],
      id: 'st_preacher_glass',
      name: 'Frosted Glass Lower Third',
      layout: 'lower-third',
      lowerThirdStyle: 'floating-glass',
      backgroundId: 'alpha-transparent',
      transparentBg: true,
      fontFamily: 'serif',
      fontSize: 36,
      textAlign: 'left',
      accentColor: '#F2C977',
      textColor: '#F8FAFC',
      panelColor: '#131926',
      panelOpacity: 0.74,
      backdropBlur: 20,
      scrimOpacity: 0,
      shadowStrength: 0.7,
      borderRadius: 16,
      lowerThirdMargin: 52,
      transition: 'rise',
      transitionMs: 340,
    },
  },
];

export const WORSHIP_PALETTE_PRESETS: Array<{
  name: string;
  colorA: string;
  colorB: string;
  colorC: string;
  useThirdColor: boolean;
  angle: number;
  gradientType: 'linear' | 'radial' | 'conic';
}> = [
  { name: 'Cathedral Gold', colorA: '#231a0e', colorB: '#0c0d12', colorC: '#06070a', useThirdColor: true, angle: 160, gradientType: 'linear' },
  { name: 'Midnight Royal', colorA: '#1d1238', colorB: '#0c162b', colorC: '#060811', useThirdColor: true, angle: 140, gradientType: 'linear' },
  { name: 'Communion Wine', colorA: '#3d101a', colorB: '#16060b', colorC: '#080305', useThirdColor: true, angle: 150, gradientType: 'radial' },
  { name: 'Emerald Peace', colorA: '#0b2f24', colorB: '#071713', colorC: '#040908', useThirdColor: true, angle: 165, gradientType: 'linear' },
  { name: 'Cobalt Studio', colorA: '#0e2845', colorB: '#091321', colorC: '#05080f', useThirdColor: true, angle: 135, gradientType: 'linear' },
  { name: 'Amber Glow', colorA: '#4a2b0d', colorB: '#18110b', colorC: '#080707', useThirdColor: true, angle: 180, gradientType: 'radial' },
  { name: 'Graphite Slate', colorA: '#242934', colorB: '#101319', colorC: '#07080b', useThirdColor: false, angle: 180, gradientType: 'linear' },
  { name: 'Aurora Teal', colorA: '#0d2e3a', colorB: '#16112c', colorC: '#060810', useThirdColor: true, angle: 125, gradientType: 'linear' },
];

export function loadCustomBackgrounds(): CustomBackground[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomBackgrounds(items: CustomBackground[]): void {
  try {
    localStorage.setItem(CUSTOM_BG_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota
  }
}

export function loadSectionTemplates(): SectionTemplate[] {
  try {
    const raw = localStorage.getItem(SECTION_TEMPLATES_STORAGE_KEY);
    if (!raw) return STARTER_SECTION_TEMPLATES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return STARTER_SECTION_TEMPLATES;
    // Keep user saved templates + ensure starters remain if not explicitly deleted
    return parsed;
  } catch {
    return STARTER_SECTION_TEMPLATES;
  }
}

export function saveSectionTemplates(items: SectionTemplate[]): void {
  try {
    localStorage.setItem(SECTION_TEMPLATES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota
  }
}

export function loadSectionThemes(): SectionThemeMap {
  try {
    const raw = localStorage.getItem(SECTION_THEMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSectionThemes(map: SectionThemeMap): void {
  try {
    localStorage.setItem(SECTION_THEMES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota
  }
}

export function inferLiveLayer(slide: SlidePayload, explicit?: LiveLayerKey): LiveLayerKey {
  if (explicit) return explicit;
  if (slide.kind === 'verse') return 'scripture';
  if (
    slide.id.startsWith('song_') ||
    slide.id.startsWith('lyric_') ||
    slide.subtitle.toLowerCase().includes('verse ') ||
    slide.subtitle.toLowerCase().includes('chorus') ||
    slide.subtitle.toLowerCase().includes('bridge')
  ) {
    return 'songs';
  }
  if (
    slide.kind === 'lower-third' ||
    slide.id.startsWith('preacher_') ||
    slide.id.startsWith('pr_') ||
    Boolean(slide.preacherStyle) ||
    Boolean(slide.avatarUrl)
  ) {
    return 'preacher';
  }
  return 'other';
}
