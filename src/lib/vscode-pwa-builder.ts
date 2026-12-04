import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { createVSCodePwaEntries, type VSCodePwaCatalogSample } from './vscode-pwa-files.ts';

export type { VSCodePwaCatalogSample };

export async function buildVSCodePwaZip(
  appOrigin: string,
  defaultColabUrl = '',
  catalogSample: VSCodePwaCatalogSample[] = []
): Promise<Buffer> {
  const zip = new JSZip();
  const entries = createVSCodePwaEntries(appOrigin, defaultColabUrl, catalogSample);
  for (const entry of entries) {
    zip.file(entry.path, entry.content);
  }

  const publicDir = path.resolve(process.cwd(), 'public');
  const iconMap: Array<{ src: string; dest: string }> = [
    { src: path.join(publicDir, 'pwa-192x192.png'), dest: 'comer-pwa-vscode/pwa/icon-192.png' },
    { src: path.join(publicDir, 'pwa-512x512.png'), dest: 'comer-pwa-vscode/pwa/icon-512.png' },
    {
      src: path.join(publicDir, 'pwa-maskable-512x512.png'),
      dest: 'comer-pwa-vscode/pwa/icon-maskable-512.png',
    },
  ];
  for (const entry of iconMap) {
    if (fs.existsSync(entry.src)) {
      zip.file(entry.dest, fs.readFileSync(entry.src));
    }
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
