// The installable app: its manifest, what is kept for offline use, and the install advice.
import { existsSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SITE_NAME } from '../src/config';
import {
  appManifest,
  installAdvice,
  OFFLINE_GLOBS,
  OFFLINE_IGNORES,
  PREVIEW_SUFFIX,
} from '../src/lib/pwa';
import { missingOfflinePages, refusedOfflineAddresses } from '../src/lib/offline-pages';

const root = process.cwd();

describe('app manifest', () => {
  it('starts and stays inside the base path of the deployment', () => {
    const m = appManifest({ base: '/Pharmacology_site/', preview: false });
    expect(m.start_url).toBe('/Pharmacology_site/');
    expect(m.scope).toBe('/Pharmacology_site/');
    expect(m.id).toBe('/Pharmacology_site/');
  });

  it('works from the root when no base path is set', () => {
    const m = appManifest({ base: '/', preview: false });
    expect([m.start_url, m.scope]).toEqual(['/', '/']);
  });

  it('opens as a French standalone app with the site name', () => {
    const m = appManifest({ base: '/', preview: false });
    expect(m.name).toBe(SITE_NAME);
    expect(m.lang).toBe('fr');
    expect(m.display).toBe('standalone');
    expect(m.short_name.length).toBeLessThanOrEqual(12);
  });

  it('never lets a review build pass for the finished app', () => {
    const m = appManifest({ base: '/', preview: true });
    expect(m.name).toBe(`${SITE_NAME} ${PREVIEW_SUFFIX}`);
    expect(m.short_name).not.toBe(appManifest({ base: '/', preview: false }).short_name);
    expect(m.description).toMatch(/brouillons non relus/);
  });

  it('names icons that exist, relative to the manifest, with a maskable one', () => {
    const { icons } = appManifest({ base: '/sub/', preview: false });
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of icons) {
      expect(icon.src.startsWith('/'), icon.src).toBe(false);
      expect(existsSync(join(root, 'public', icon.src)), icon.src).toBe(true);
    }
  });

  it('uses the light theme colours of the stylesheet', () => {
    const css = readFileSync(join(root, 'src', 'styles', 'global.css'), 'utf8');
    const token = (name: string) => css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`))?.[1];
    const m = appManifest({ base: '/', preview: false });
    expect(m.theme_color).toBe(token('--accent'));
    expect(m.background_color).toBe(token('--bg'));
  });
});

describe('built list of offline pages', () => {
  // The shape the build writes in dist/sw.js; scripts/check-offline.mjs reads the real file.
  const worker =
    'precacheAndRoute([{url:`index.html`,revision:`a`},{url:`/`,revision:`a`},' +
    '{url:`lecons/`,revision:`b`},{url:"lecons/distribution/",revision:"c"},' +
    '{url:`revision`,revision:`d`}])';

  it('finds every page stored under the address its links use', () => {
    expect(
      missingOfflinePages(worker, [
        'index.html',
        'lecons/index.html',
        'lecons/distribution/index.html',
      ]),
    ).toEqual([]);
  });

  it('names a page stored without its closing slash, which no link would find offline', () => {
    expect(missingOfflinePages(worker, ['revision/index.html'])).toEqual(['revision/']);
  });

  it('names a page that is not stored at all', () => {
    expect(missingOfflinePages(worker, ['installer/index.html'])).toEqual(['installer/']);
  });

  it('expects nothing of pages the offline copy leaves out', () => {
    expect(missingOfflinePages(worker, ['scorm/clairance-demi-vie/index.html'])).toEqual([]);
  });

  it('expects the home page under the base path of the deployment', () => {
    const underBase = 'precacheAndRoute([{url:`/pharmacology-site/`,revision:`a`}])';
    expect(missingOfflinePages(underBase, ['index.html'], '/pharmacology-site/')).toEqual([]);
    expect(missingOfflinePages(worker, ['index.html'], '/pharmacology-site/')).toEqual([
      '/pharmacology-site/',
    ]);
  });

  it('accepts Windows separators in the built paths', () => {
    expect(missingOfflinePages(worker, ['lecons\\distribution\\index.html'])).toEqual([]);
    expect(missingOfflinePages(worker, ['installer\\index.html'])).toEqual(['installer/']);
  });
});

describe('addresses the server would refuse', () => {
  // One refused address and the browser drops the whole offline copy: 404.html was listed as
  // "404/", which GitHub Pages answers with an error, so no reader could go offline.
  const list = 'precacheAndRoute([{url:`/`,revision:`a`},{url:`lecons/`,revision:`b`},{url:`_astro/a.js`,revision:null}])';
  const built = ['index.html', 'lecons\\index.html', '_astro/a.js', '404.html'];

  it('finds none when each address leads to a built file', () => {
    expect(refusedOfflineAddresses(list, built)).toEqual([]);
    expect(refusedOfflineAddresses(list.replace('`/`', '`/site/`'), built, '/site/')).toEqual([]);
  });

  it('names a page address without its folder, and a file that was not built', () => {
    const wrong = list.replace('_astro/a.js', '_astro/gone.js').replace('lecons/', '404/');
    expect(refusedOfflineAddresses(wrong, built)).toEqual(['404/', '_astro/gone.js']);
  });

  it('is checked at the end of every build', () => {
    expect(readFileSync(join(root, 'scripts', 'check-offline.mjs'), 'utf8')).toContain('refusedOfflineAddresses(');
  });
});

describe('offline copy', () => {
  const kept = (path: string): boolean =>
    OFFLINE_GLOBS.some((g) => matchesGlob(path, g)) &&
    !OFFLINE_IGNORES.some((g) => matchesGlob(path, g));

  it('keeps lessons, the review queue, styles, scripts and text fonts', () => {
    for (const path of [
      'index.html',
      'lecons/clairance-demi-vie/index.html',
      'revision/index.html',
      'installer/index.html',
      '_astro/global.abc123.css',
      '_astro/revision-dom.abc123.js',
      '_astro/atkinson.abc123.woff2',
      'favicon.svg',
    ]) {
      expect(kept(path), path).toBe(true);
    }
  });

  it('checks the built list of pages at the end of every build', () => {
    // Found by hand: without the closing slash every page is stored and none is served offline.
    const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts;
    expect(scripts.build).toContain('scripts/check-offline.mjs');
    const config = readFileSync(join(root, 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/trailingSlash:\s*'always'/);
    // The review page passed the default limit of 2 MiB and stopped the build.
    expect(config).toContain('maximumFileSizeToCacheInBytes: OFFLINE_MAX_BYTES');
  });

  it('leaves out teacher downloads, SCORM pages, legacy font formats and the error page', () => {
    for (const path of [
      'scorm/clairance-demi-vie/index.html',
      'scorm/clairance-demi-vie.zip',
      'telechargements/clairance-demi-vie.xml',
      '_astro/KaTeX_Main-Regular.abc123.ttf',
      '_astro/KaTeX_Main-Regular.abc123.woff',
      '404.html',
    ]) {
      expect(kept(path), path).toBe(false);
    }
  });
});

describe('install advice', () => {
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const android =
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  const ipadAsMac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
  const off = { standalone: false, canPrompt: false, touchPoints: 0 };

  it('says so when the page already runs as the installed app', () => {
    expect(installAdvice({ ...off, userAgent: iphone, standalone: true })).toBe('installed');
  });

  it('offers the button when the browser can prompt', () => {
    expect(installAdvice({ ...off, userAgent: android, canPrompt: true })).toBe('prompt');
  });

  it('points an iPhone, and an iPad that claims to be a Mac, to the share menu', () => {
    expect(installAdvice({ ...off, userAgent: iphone })).toBe('ios');
    expect(installAdvice({ ...off, userAgent: ipadAsMac, touchPoints: 5 })).toBe('ios');
  });

  it('points Android to the browser menu and anything else to the general steps', () => {
    expect(installAdvice({ ...off, userAgent: android })).toBe('android');
    expect(installAdvice({ ...off, userAgent: ipadAsMac })).toBe('other');
  });
});
