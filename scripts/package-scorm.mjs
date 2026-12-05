// Turns each built lesson page under dist/scorm/ into a SCORM 1.2 package:
// dist/telechargements/<slug>-scorm.zip. Runs after "astro build".
// The package pages are then removed from the site: they only make sense inside a zip.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strToU8, zipSync } from 'fflate';

const ASSET_DIR = '_astro';
// Same rule as astro.config.mjs: the site may live under /<repository>/.
const SITE_BASE = process.env.SITE_BASE ? `${process.env.SITE_BASE.replace(/\/+$/, '')}/` : '/';
const ASSET_URL = `${SITE_BASE}${ASSET_DIR}/`;
const TEXT_ASSET = /\.(css|js|mjs|html|svg)$/;

/** @param {string} text */
function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * A package is opened from wherever the platform unpacks it, so nothing may start at "/".
 * @param {string} text file content
 * @param {string} prefix what replaces the asset address: "_astro/" from the page, "./" between assets
 * @param {string} [assetUrl] the absolute asset address used by the build
 * @returns {string}
 */
export function relativeAssetPaths(text, prefix, assetUrl = ASSET_URL) {
  return text.split(assetUrl).join(prefix);
}

/**
 * @param {{ identifier: string, title: string, files: string[] }} options
 * @returns {string} imsmanifest.xml for a single-unit SCORM 1.2 package
 */
export function manifestXml({ identifier, title, files }) {
  const id = escapeXml(identifier);
  const name = escapeXml(title);
  const fileLines = files.map((file) => `      <file href="${escapeXml(file)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="org-${id}">
    <organization identifier="org-${id}">
      <title>${name}</title>
      <item identifier="item-${id}" identifierref="res-${id}">
        <title>${name}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res-${id}" type="webcontent" adlcp:scormtype="sco" href="index.html">
${fileLines}
    </resource>
  </resources>
</manifest>
`;
}

/** @param {string} html */
function titleOf(html) {
  const match = /<title>([^<]*)<\/title>/.exec(html);
  return match?.[1]
    ? match[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    : 'Leçon';
}

/**
 * @param {string} dir
 * @param {string} [prefix]
 * @returns {string[]} file paths relative to dir, with forward slashes
 */
function listFiles(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

/**
 * @param {string} dist the built site
 * @returns {string[]} the packages written, relative to dist
 */
export function packageLessons(dist) {
  const pagesDir = join(dist, 'scorm');
  if (!existsSync(pagesDir)) return [];
  const assetsDir = join(dist, ASSET_DIR);
  const assets = existsSync(assetsDir) ? listFiles(assetsDir) : [];
  const outDir = join(dist, 'telechargements');
  mkdirSync(outDir, { recursive: true });

  const slugs = readdirSync(pagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(pagesDir, entry.name, 'index.html')))
    .map((entry) => entry.name);

  const written = slugs.map((slug) => {
    const html = readFileSync(join(pagesDir, slug, 'index.html'), 'utf8');
    /** @type {Record<string, Uint8Array>} */
    const files = { 'index.html': strToU8(relativeAssetPaths(html, `${ASSET_DIR}/`)) };
    for (const asset of assets) {
      const bytes = readFileSync(join(assetsDir, asset));
      files[`${ASSET_DIR}/${asset}`] = TEXT_ASSET.test(asset)
        ? strToU8(relativeAssetPaths(bytes.toString('utf8'), './'))
        : new Uint8Array(bytes);
    }
    const manifest = manifestXml({ identifier: slug, title: titleOf(html), files: Object.keys(files) });
    const zip = zipSync({ 'imsmanifest.xml': strToU8(manifest), ...files });
    writeFileSync(join(outDir, `${slug}-scorm.zip`), zip);
    return `telechargements/${slug}-scorm.zip`;
  });

  rmSync(pagesDir, { recursive: true, force: true });
  return written;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  const written = packageLessons(dist);
  process.stdout.write(`SCORM packages written: ${written.length}\n${written.map((w) => `  ${w}\n`).join('')}`);
}
