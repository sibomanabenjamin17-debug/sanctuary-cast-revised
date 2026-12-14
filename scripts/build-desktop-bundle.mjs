import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const desktopAppDir = path.join(rootDir, 'desktop', 'app');
const desktopAppDistDir = path.join(desktopAppDir, 'dist');
const desktopBuildDir = path.join(rootDir, 'desktop', 'build');

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before building the desktop bundle.');
  }

  fs.mkdirSync(desktopAppDir, { recursive: true });
  fs.mkdirSync(desktopBuildDir, { recursive: true });

  // Copy compiled Vite frontend + offline assets + offline-bibles + sql-wasm.wasm
  fs.rmSync(desktopAppDistDir, { recursive: true, force: true });
  fs.cpSync(distDir, desktopAppDistDir, { recursive: true, force: true });

  // Copy 512x512 app icon for Electron / electron-builder
  const iconSrc = path.join(rootDir, 'public', 'pwa-512x512.png');
  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(desktopBuildDir, 'icon.png'));
  }

  // Bundle self-contained offline Express + WebSocket relay server into desktop/app/server.cjs
  await esbuild.build({
    entryPoints: [path.join(rootDir, 'desktop', 'offline-server.ts')],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: path.join(desktopAppDir, 'server.cjs'),
    minify: true,
    sourcemap: false,
  });

  const serverSizeKb = Math.round(fs.statSync(path.join(desktopAppDir, 'server.cjs')).size / 1024);
  console.log(`Built desktop/app/server.cjs (${serverSizeKb} KB) and copied dist/ -> desktop/app/dist/`);
}

main().catch((err) => {
  console.error('Desktop bundle build failed:', err);
  process.exit(1);
});
