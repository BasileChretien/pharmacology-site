// Draws the app icons in public/icons/ from the capsule of public/favicon.svg.
// Run by hand after changing the mark: node scripts/make-icons.mjs
// Uses sharp, which Astro installs for its image service.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const GREEN = '#0b6b57';
const CAPSULE = `<g transform="rotate(-40 16 16)">
  <path d="M16 10.5h6.5a5.5 5.5 0 0 1 0 11H16z" fill="#f27059"/>
  <path d="M16 10.5H9.5a5.5 5.5 0 0 0 0 11H16z" fill="#fff3dc"/>
</g>`;

/** @param {{ rounded: boolean, scale: number }} shape scale shrinks the capsule around the centre. */
function icon({ rounded, scale }) {
  const background = rounded
    ? `<rect width="32" height="32" rx="9" fill="${GREEN}"/>`
    : `<rect width="32" height="32" fill="${GREEN}"/>`;
  const offset = 16 * (1 - scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${background}
<g transform="translate(${offset} ${offset}) scale(${scale})">${CAPSULE}</g></svg>`;
}

const out = join(process.cwd(), 'public', 'icons');
mkdirSync(out, { recursive: true });

// A maskable icon may be cropped to a circle: full-bleed background, mark inside the safe zone.
// iOS rounds the corners of the home-screen icon itself, and shows transparency as black.
const files = [
  { name: 'icon-192.png', size: 192, rounded: true, scale: 1 },
  { name: 'icon-512.png', size: 512, rounded: true, scale: 1 },
  { name: 'icon-maskable-512.png', size: 512, rounded: false, scale: 0.8 },
  { name: 'apple-touch-icon.png', size: 180, rounded: false, scale: 0.9 },
];

for (const { name, size, ...shape } of files) {
  await sharp(Buffer.from(icon(shape)), { density: 72 * (size / 32) })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(join(out, name));
}
