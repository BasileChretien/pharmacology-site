import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import { AstroPWAIntegration } from '@vite-pwa/astro';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { appManifest, OFFLINE_GLOBS, OFFLINE_IGNORES, OFFLINE_MAX_BYTES } from './src/lib/pwa.ts';
import rehypeTableScroll from './src/lib/rehype-table-scroll.mjs';

// On GitHub Pages the site lives under /<repository>/: the deployment sets SITE_BASE
// and SITE_URL. Locally both are unset and the site is served from "/".
const base = process.env.SITE_BASE ? `${process.env.SITE_BASE.replace(/\/+$/, '')}/` : '/';

// Astro 7's default Markdown processor (Sätteri) parses math but has no KaTeX
// renderer, so lessons use the unified processor with remark-math and rehype-katex.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base,
  // Every link of the site ends with a slash. The service worker stores pages under the form
  // named here: without it, pages are kept as "lecons/x" and never found offline.
  trailingSlash: 'always',
  integrations: [
    mdx(),
    // The installable app: a manifest and a service worker that keeps every page for offline
    // use. A new version waits for the reader's "Mettre à jour" (see src/lib/pwa-dom.ts), so
    // a page never reloads in the middle of a quiz. A review build names itself as a preview.
    AstroPWAIntegration({
      registerType: 'prompt',
      base,
      scope: base,
      manifest: appManifest({ base, preview: process.env.SHOW_DRAFTS === '1' }),
      maximumFileSizeToCacheInBytes: OFFLINE_MAX_BYTES,
      generateSW: {
        globPatterns: [...OFFLINE_GLOBS],
        globIgnores: [...OFFLINE_IGNORES],
        // No single-page fallback: a download or a page left out is fetched from the network.
        navigateFallback: null,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex, rehypeTableScroll],
    }),
  },
});
