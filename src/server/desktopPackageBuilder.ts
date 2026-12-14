import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { sanitizePin, sanitizeRoomCode } from './obsPluginBuilder.ts';

export interface DesktopPackageOptions {
  projectRoot: string;
  roomCode?: string;
  pin?: string;
}

function addDirectoryToZip(zipFolder: JSZip, fsDir: string): number {
  let count = 0;
  const entries = fs.readdirSync(fsDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(fsDir, entry.name);
    if (entry.isDirectory()) {
      const sub = zipFolder.folder(entry.name)!;
      count += addDirectoryToZip(sub, fullPath);
    } else if (entry.isFile()) {
      // Skip unnecessary raw favicon duplicate or map files if any
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
      count++;
    }
  }
  return count;
}

function buildOfflineObsRedirectHtml(title: string, targetUrl: string): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="0; url=${esc(targetUrl)}" />
  <title>${esc(title)}</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0d11;color:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;padding:24px}
    a{display:inline-block;margin-top:12px;padding:10px 18px;border-radius:8px;background:#d99b26;color:#0b0d11;font-weight:600;text-decoration:none}
    code{display:block;margin-top:12px;font-size:12px;color:#94a3b8}
  </style>
</head>
<body>
  <main>
    <div>Opening <strong>${esc(title)}</strong> (Local Offline Loopback)…</div>
    <a href="${esc(targetUrl)}">Open Now</a>
    <code>${esc(targetUrl)}</code>
  </main>
</body>
</html>
`;
}

export async function buildOfflineDesktopZipBuffer(
  opts: DesktopPackageOptions,
): Promise<{ buffer: Buffer; fileCount: number }> {
  const room = sanitizeRoomCode(opts.roomCode);
  const pin = sanitizePin(opts.pin);
  const rootDir = opts.projectRoot;

  const desktopDir = path.join(rootDir, 'desktop');
  const distSource = fs.existsSync(path.join(desktopDir, 'app', 'dist', 'index.html'))
    ? path.join(desktopDir, 'app', 'dist')
    : path.join(rootDir, 'dist');
  const serverCjsPath = path.join(desktopDir, 'app', 'server.cjs');

  if (!fs.existsSync(path.join(distSource, 'index.html'))) {
    throw new Error('Offline production bundle not built yet. Run "npm run build" first.');
  }
  if (!fs.existsSync(serverCjsPath)) {
    throw new Error('Offline desktop server bundle missing. Run "npm run build:desktop" first.');
  }

  const zip = new JSZip();
  const rootFolder = zip.folder('SanctuaryCast-Offline-Desktop')!;

  // 1. Complete compiled offline app + bundled Bibles + songs + images + SQLite WASM + server.cjs
  const appFolder = rootFolder.folder('app')!;
  const distFolder = appFolder.folder('dist')!;
  let fileCount = addDirectoryToZip(distFolder, distSource);
  appFolder.file('server.cjs', fs.readFileSync(serverCjsPath));
  fileCount++;

  // 2. Electron desktop & Windows .exe builder configuration files
  for (const name of ['main.cjs', 'preload.cjs', 'package.json', 'electron-builder.json']) {
    const p = path.join(desktopDir, name);
    if (fs.existsSync(p)) {
      rootFolder.file(name, fs.readFileSync(p));
      fileCount++;
    }
  }
  const iconPng = path.join(desktopDir, 'build', 'icon.png');
  if (fs.existsSync(iconPng)) {
    rootFolder.folder('build')!.file('icon.png', fs.readFileSync(iconPng));
    fileCount++;
  }

  // 3. Offline loopback OBS Links (127.0.0.1:41935 -> zero internet & zero Windows Firewall warnings)
  const localBase = 'http://127.0.0.1:41935';
  const dockUrl = `${localBase}/?mode=dock&room=${room}&pin=${pin}`;
  const overlayUrl = `${localBase}/?mode=overlay&room=${room}`;
  const obsFolder = rootFolder.folder('OBS-Links-Offline')!;
  obsFolder.file(
    'OBS-Control-Dock-Offline.html',
    buildOfflineObsRedirectHtml('SanctuaryCast — Offline OBS Control Dock', dockUrl),
  );
  obsFolder.file(
    'OBS-Browser-Source-Offline.html',
    buildOfflineObsRedirectHtml('SanctuaryCast — Offline OBS Browser Source', overlayUrl),
  );
  fileCount += 2;

  // 4. Instant Offline Desktop Window Launcher (.bat for Windows)
  const startBat = `@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found on this PC.
  echo Install Node.js LTS from https://nodejs.org or install via Chrome/Edge PWA.
  pause
  exit /b 1
)
echo Starting SanctuaryCast Offline Server on http://127.0.0.1:41935 ...
start "SanctuaryCast Offline Server" /min node "%~dp0app\\server.cjs"
timeout /t 2 /nobreak >nul
set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://127.0.0.1:41935
  exit /b 0
)
set "EDGE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app=http://127.0.0.1:41935
  exit /b 0
)
start "" "http://127.0.0.1:41935"
`;
  rootFolder.file('Start-SanctuaryCast-Offline.bat', startBat.replace(/\n/g, '\r\n'));
  fileCount++;

  // 5. One-click Windows .EXE Compiler Script (Electron Setup.exe + Portable.exe)
  const buildExeBat = `@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20+ is required to compile SanctuaryCast-Portable.exe and Setup.exe.
  echo Download Node.js LTS from https://nodejs.org and re-run this file.
  pause
  exit /b 1
)
echo [1/2] Installing Electron desktop packager (needs internet once to fetch Electron)...
call npm install
if errorlevel 1 (
  echo npm install failed. Check internet connection and try again.
  pause
  exit /b 1
)
echo [2/2] Building Windows Setup .exe and Portable .exe...
call npx electron-builder --win nsis portable --config electron-builder.json
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)
echo.
echo Done! Your offline Windows installers are inside the "release" folder:
dir /b release\\*.exe
explorer release
pause
`;
  rootFolder.file('Build-Windows-EXE.bat', buildExeBat.replace(/\n/g, '\r\n'));
  fileCount++;

  // 6. Plain-language Offline Instructions
  const readme = `SanctuaryCast — Offline Desktop Application & Windows EXE Builder
======================================================================

WHAT IS INCLUDED IN THIS PACKAGE
- app/dist/          Complete SanctuaryCast Studio, OBS Dock, 1920x1080 Browser Source,
                     all backgrounds, hymns, Preacher L3 tools, offline SQLite Bible
                     importer (sql-wasm.wasm), and full 66-book KJV Bible (31,102 verses).
- app/server.cjs     Self-contained local HTTP & WebSocket broadcast server (no npm install needed).
- OBS-Links-Offline/ Local loopback URLs (http://127.0.0.1:41935) for OBS Studio with zero
                     internet required and no Windows Firewall popups.
- Build-Windows-EXE.bat   Compiles a standalone Windows installer (.exe) and Portable (.exe)
                          into the release/ folder using Electron.

OPTION A — RUN 100% OFFLINE IMMEDIATELY (Requires Node.js on your laptop)
1. Double-click "Start-SanctuaryCast-Offline.bat".
2. SanctuaryCast opens as a standalone desktop window at http://127.0.0.1:41935.
3. In OBS Studio:
   - Custom Browser Dock URL:   ${dockUrl}
   - Browser Source (1920x1080): ${overlayUrl}

OPTION B — COMPILE A STANDALONE WINDOWS .EXE (Setup.exe & Portable.exe)
1. Make sure Node.js 20+ is installed (https://nodejs.org).
2. Double-click "Build-Windows-EXE.bat" once (requires internet once for Electron).
3. Your standalone offline "SanctuaryCast-Portable.exe" and installer ".exe" appear in "release\\".
   Once compiled, copy "SanctuaryCast-Portable.exe" to any Windows 10/11 PC and run 100% offline.
`;
  rootFolder.file('README-OFFLINE-DESKTOP.txt', readme.replace(/\n/g, '\r\n'));
  fileCount++;

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'UNIX',
  });

  return { buffer, fileCount };
}
