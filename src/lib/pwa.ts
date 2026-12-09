// The installable app: its manifest, what the service worker keeps for offline use, and
// which install steps to show. No browser API here: astro.config.mjs and the tests read it.
import { SITE_NAME, SITE_TAGLINE } from '../config';

/** Added to the app name in a review build, so the preview never passes for the finished app. */
export const PREVIEW_SUFFIX = '(aperçu)';

// The light theme's --accent and --bg in src/styles/global.css; tests/pwa.test.ts holds them equal.
const THEME_COLOR = '#0b6b57';
const BACKGROUND_COLOR = '#f4f7f4';

export interface ManifestIcon {
  src: string;
  sizes: string;
  type: 'image/png';
  purpose: 'any' | 'maskable';
}

export interface AppManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: 'fr';
  dir: 'ltr';
  start_url: string;
  scope: string;
  display: 'standalone';
  theme_color: string;
  background_color: string;
  categories: string[];
  icons: ManifestIcon[];
}

export interface ManifestInput {
  /** The base path of the deployment, with its closing slash: "/" or "/repository/". */
  base: string;
  /** True for a review build, which shows draft lessons. */
  preview: boolean;
}

export function appManifest({ base, preview }: ManifestInput): AppManifest {
  return {
    id: base,
    name: preview ? `${SITE_NAME} ${PREVIEW_SUFFIX}` : SITE_NAME,
    short_name: preview ? 'Pharma aperçu' : 'Pharmaco',
    description: preview
      ? 'Version de relecture : contient des brouillons non relus. Ne pas utiliser pour réviser ni pour le soin.'
      : SITE_TAGLINE,
    lang: 'fr',
    dir: 'ltr',
    start_url: base,
    scope: base,
    display: 'standalone',
    theme_color: THEME_COLOR,
    background_color: BACKGROUND_COLOR,
    categories: ['education'],
    // Relative to the manifest, which sits at the base path.
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

/**
 * Files of the build kept on the device: every page, with its styles, scripts and fonts.
 * The plugin adds the manifest and its icons itself.
 */
export const OFFLINE_GLOBS: readonly string[] = ['**/*.{html,css,js,woff2,svg}'];

/** Teacher downloads and SCORM pages are fetched when asked for, never stored ahead. */
export const OFFLINE_IGNORES: readonly string[] = ['scorm/**', 'telechargements/**'];

export type InstallAdvice = 'installed' | 'prompt' | 'ios' | 'android' | 'other';

export interface InstallContext {
  userAgent: string;
  /** The page runs as an installed app (display-mode: standalone). */
  standalone: boolean;
  /** The browser sent beforeinstallprompt: a button can open its install dialog. */
  canPrompt: boolean;
  /** navigator.maxTouchPoints: an iPad announces itself as a Mac, but has a touch screen. */
  touchPoints: number;
}

export function installAdvice(context: InstallContext): InstallAdvice {
  const { userAgent, standalone, canPrompt, touchPoints } = context;
  if (standalone) return 'installed';
  if (canPrompt) return 'prompt';
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  return 'other';
}
