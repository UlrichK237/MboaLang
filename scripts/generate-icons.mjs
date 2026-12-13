import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ICON_SVG_PATH = path.join(PUBLIC_DIR, 'icon.svg');

async function buildMaskableSvgBuffer() {
  // 512x512 canvas with #1b4332 background and 20% safety margin on every side
  // Inner safe zone = 60% of 512 = 307.2px -> scale 96x96 symbol by 3.2, centered at (102.4, 102.4)
  const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1b4332"/>
  <g transform="translate(102.4 102.4) scale(3.2)">
    <rect x="8" y="8" width="80" height="64" rx="24" fill="#fbf9f5"/>
    <path d="M24 62h24L24 88z" fill="#fbf9f5"/>
    <rect x="26" y="32" width="8" height="16" rx="4" fill="#1b4332"/>
    <rect x="38" y="24" width="8" height="32" rx="4" fill="#1b4332"/>
    <rect x="50" y="28" width="8" height="24" rx="4" fill="#e3a83b"/>
    <rect x="62" y="34" width="8" height="12" rx="4" fill="#1b4332"/>
  </g>
</svg>`;
  return Buffer.from(maskableSvg, 'utf8');
}

async function generateIcons() {
  const svgBuffer = await fs.readFile(ICON_SVG_PATH);

  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(PUBLIC_DIR, 'pwa-192x192.png'));

  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(PUBLIC_DIR, 'pwa-512x512.png'));

  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(PUBLIC_DIR, 'apple-touch-icon.png'));

  const maskableBuffer = await buildMaskableSvgBuffer();
  await sharp(maskableBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'));

  console.log(
    'Generated pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png, and apple-touch-icon.png in public/.',
  );
}

generateIcons().catch((error) => {
  console.error('Icon generation failed:', error);
  process.exit(1);
});
