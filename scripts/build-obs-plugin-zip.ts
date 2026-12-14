import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildObsLinksZipBuffer } from '../src/server/obsPluginBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function main() {
  const outPath = path.join(projectRoot, 'SanctuaryCast-OBS-Links.zip');
  const { buffer, dockUrl, browserSourceUrl, fileCount } = await buildObsLinksZipBuffer({
    roomCode: 'MAIN01',
    pin: '2468',
    baseUrl: 'https://ais-pre-nvxwdxu3wkpzwx3huc7xij-1463314359.europe-west3.run.app',
  });

  fs.writeFileSync(outPath, buffer);
  console.log(`Built ${outPath} (${buffer.length} bytes, ${fileCount} files)`);
  console.log(`  Dock:           ${dockUrl}`);
  console.log(`  Browser Source: ${browserSourceUrl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
