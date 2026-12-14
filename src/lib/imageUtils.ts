const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageUrl(raw: string | undefined | null): boolean {
  const val = (raw || '').trim();
  if (!val) return false;
  if (SAFE_DATA_IMAGE_RE.test(val)) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = src;
  });
}

/**
 * Resizes and compresses a preacher portrait to a crisp square-friendly JPEG/WebP
 * data URL so it stays ultra-fast over the OBS WebSocket relay and localStorage.
 */
export async function processPortraitImage(file: File, maxDim = 360): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select an image file (PNG, JPG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is larger than 15 MB. Please choose a smaller photo.');
  }

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('Image has invalid dimensions.');
  }

  const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * ratio));
  const outH = Math.max(1, Math.round(srcH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0E1116';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, 0, 0, outW, outH);

  // Use WebP if supported and compact, else JPEG
  let out = canvas.toDataURL('image/jpeg', 0.86);
  if (out.length > 140_000) {
    out = canvas.toDataURL('image/jpeg', 0.72);
  }
  return out;
}

/**
 * Resizes an uploaded church logo while preserving full alpha transparency (PNG/WebP).
 * Rasterizes SVGs onto a crisp high-DPI transparent PNG so SVG scripts can never execute.
 */
export async function processLogoImage(file: File, maxDim = 480): Promise<string> {
  if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg')) {
    throw new Error('Please choose a logo image (PNG, WebP, JPG, or SVG).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Logo file is larger than 15 MB. Please choose a smaller image.');
  }

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  const srcW = img.naturalWidth || img.width || maxDim;
  const srcH = img.naturalHeight || img.height || maxDim;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.clearRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, outW, outH);

  // Preserve transparency cleanly
  let out = canvas.toDataURL('image/png');
  if (out.length > 220_000) {
    const webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp') && webp.length < out.length) {
      out = webp;
    }
  }
  if (out.length > 260_000) {
    // Retry at smaller dimension so live WebSocket sync stays snappy
    const smallScale = Math.min(1, 280 / Math.max(srcW, srcH));
    canvas.width = Math.max(1, Math.round(srcW * smallScale));
    canvas.height = Math.max(1, Math.round(srcH * smallScale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webpSmall = canvas.toDataURL('image/webp', 0.85);
    out = webpSmall.startsWith('data:image/webp') ? webpSmall : canvas.toDataURL('image/png');
  }
  return out;
}

export function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(ps\.?|pastor|rev\.?|reverend|dr\.?|apostle|bishop|ev\.?|evangelist|elder|deacon|min\.?|minister|pr\.?|bro\.?|sis\.?)\s+/i, '')
    .trim();
  const parts = (cleaned || name).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Compresses an uploaded 16:9 sanctuary background photo cleanly so it fits comfortably
 * inside localStorage and stays ultra-responsive over the live OBS WebSocket relay.
 */
export async function processBackgroundImage(file: File, maxWidth = 1280): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Image is larger than 20 MB. Please choose a smaller file.');
  }

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('Image has invalid dimensions.');
  }

  const ratio = Math.min(1, maxWidth / srcW);
  const outW = Math.max(1, Math.round(srcW * ratio));
  const outH = Math.max(1, Math.round(srcH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, 0, 0, outW, outH);

  let out = canvas.toDataURL('image/webp', 0.8);
  if (!out.startsWith('data:image/webp')) {
    out = canvas.toDataURL('image/jpeg', 0.8);
  }
  if (out.length > 210_000) {
    out = canvas.toDataURL('image/jpeg', 0.66);
  }
  if (out.length > 260_000) {
    const smallRatio = Math.min(1, 854 / srcW);
    canvas.width = Math.max(1, Math.round(srcW * smallRatio));
    canvas.height = Math.max(1, Math.round(srcH * smallRatio));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    out = canvas.toDataURL('image/jpeg', 0.68);
  }
  return out;
}

