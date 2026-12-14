import JSZip from 'jszip';

export interface ObsLinksZipOptions {
  roomCode?: string;
  pin?: string;
  baseUrl?: string;
  allowLoopback?: boolean;
}

const DEFAULT_BASE_URL = 'https://ais-pre-nvxwdxu3wkpzwx3huc7xij-1463314359.europe-west3.run.app';

export function sanitizeRoomCode(raw?: string): string {
  const cleaned = String(raw || 'MAIN01')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return cleaned.length >= 4 ? cleaned : 'MAIN01';
}

export function sanitizePin(raw?: string): string {
  const cleaned = String(raw || '2468')
    .replace(/[^0-9]/g, '')
    .slice(0, 12);
  return cleaned.length >= 4 ? cleaned : '2468';
}

export function sanitizeBaseUrl(raw?: string, allowLoopback = false): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  const match = trimmed.match(/^(https?):\/\/([a-zA-Z0-9.-]+(?::[0-9]{1,5})?)$/);
  if (!match) return DEFAULT_BASE_URL;

  const proto = match[1].toLowerCase();
  const hostPort = match[2].toLowerCase();
  const hostOnly = hostPort.split(':')[0];
  const isLoopback = hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '0.0.0.0';

  if (isLoopback) {
    if (!allowLoopback) {
      // Never emit container-internal localhost URLs in cloud downloads
      return DEFAULT_BASE_URL;
    }
    const cleanHost = hostOnly === '0.0.0.0' ? match[2].replace(/^0\.0\.0\.0/, '127.0.0.1') : match[2];
    return `${proto}://${cleanHost}`;
  }

  // Always enforce standard HTTPS (port 443) for external browser/firewall compatibility
  return `https://${match[2]}`;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Pure declarative HTML redirect (no <script>, no executables, no local server ports).
 * Uses standard outbound HTTPS (port 443) to avoid antivirus script warnings and
 * Windows Firewall popups. Opens immediately in Chrome when Chrome is set as the
 * handler for .html files.
 */
function buildInstantBrowserLinkHtml(title: string, targetUrl: string): string {
  const safeTitle = escapeHtmlAttr(title);
  const safeAttrUrl = escapeHtmlAttr(targetUrl);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="refresh" content="0; url=${safeAttrUrl}" />
  <title>${safeTitle}</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0d11;color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;padding:24px}
    .card{max-width:560px}
    a{display:inline-block;margin-top:14px;padding:10px 20px;border-radius:8px;background:#d99b26;color:#0b0d11;font-weight:600;text-decoration:none}
    code{display:block;margin-top:14px;font-size:12px;color:#94a3b8;word-break:break-all}
  </style>
</head>
<body>
  <main class="card">
    <div>Opening <strong>${safeTitle}</strong>…</div>
    <a href="${safeAttrUrl}" rel="noopener noreferrer">Open in Browser</a>
    <code>${safeAttrUrl}</code>
  </main>
</body>
</html>
`;
}

export async function buildObsLinksZipBuffer(
  opts: ObsLinksZipOptions = {},
): Promise<{ buffer: Buffer; dockUrl: string; browserSourceUrl: string; fileCount: number }> {
  const room = sanitizeRoomCode(opts.roomCode);
  const pin = sanitizePin(opts.pin);
  const baseUrl = sanitizeBaseUrl(opts.baseUrl);

  const dockUrl = `${baseUrl}/?mode=dock&room=${room}&pin=${pin}`;
  const browserSourceUrl = `${baseUrl}/?mode=overlay&room=${room}`;

  const zip = new JSZip();
  const folder = zip.folder('SanctuaryCast-OBS-Links')!;

  // Only two script-free HTTPS HTML redirect files
  folder.file(
    'OBS-Control-Dock.html',
    buildInstantBrowserLinkHtml('SanctuaryCast — OBS Control Dock', dockUrl),
  );
  folder.file(
    'OBS-Browser-Source.html',
    buildInstantBrowserLinkHtml('SanctuaryCast — OBS Browser Source', browserSourceUrl),
  );

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'UNIX',
  });

  return { buffer, dockUrl, browserSourceUrl, fileCount: 2 };
}
