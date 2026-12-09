import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import rehypeTableScroll from './src/lib/rehype-table-scroll.mjs';

// On GitHub Pages the site lives under /<repository>/: the deployment sets SITE_BASE
// and SITE_URL. Locally both are unset and the site is served from "/".
const base = process.env.SITE_BASE ? `${process.env.SITE_BASE.replace(/\/+$/, '')}/` : '/';

// Astro 7's default Markdown processor (Sätteri) parses math but has no KaTeX
// renderer, so lessons use the unified processor with remark-math and rehype-katex.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base,
  integrations: [mdx()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex, rehypeTableScroll],
    }),
  },
});
