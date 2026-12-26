// What the installed app keeps for offline use, and the check that the built service worker
// really stores each page where its links look for it. No imports: scripts/check-offline.mjs
// loads this file with plain Node after the build.

/**
 * Files stored on the device. Icons and the manifest are added by the plugin itself. Fonts
 * only as woff2: every browser that can install the app reads it.
 */
export const OFFLINE_GLOBS: readonly string[] = [
  '**/*.{html,css,js,woff2,svg}',
  // The words the lesson search looks through.
  'lecons/mots.json',
];

/**
 * Teacher downloads and SCORM pages are fetched when asked for, never stored ahead. The error
 * page would be listed as "404/", an address the server refuses: the browser would then drop
 * the whole offline copy.
 */
export const OFFLINE_IGNORES: readonly string[] = ['scorm/**', 'telechargements/**', '404.html'];

const PAGE_FILE = 'index.html';
const STORED_URL = /url:\s*(["'`])(.*?)\1/g;

const storedAddresses = (workerSource: string): string[] =>
  [...workerSource.matchAll(STORED_URL)].map((match) => match[2]!);

/**
 * The built pages that the service worker would not serve offline: each page must be stored
 * under the address its links use, with the closing slash (the home page under the base path).
 * `workerSource` is the text of the built worker, `builtFiles` the files of the build,
 * relative to its folder. Returns the missing addresses; empty when all is well.
 */
export function missingOfflinePages(workerSource: string, builtFiles: readonly string[], base = '/'): string[] {
  const stored = new Set(storedAddresses(workerSource));
  const leftOut = OFFLINE_IGNORES.map((glob) => glob.replace(/\*+$/, ''));
  return builtFiles
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file === PAGE_FILE || file.endsWith(`/${PAGE_FILE}`))
    .filter((file) => !leftOut.some((prefix) => file.startsWith(prefix)))
    .map((file) => file.slice(0, -PAGE_FILE.length) || base)
    .filter((address) => !stored.has(address));
}

/**
 * The stored addresses that lead to no built file. The server would answer them with an error,
 * and one error is enough for the browser to give up the offline copy as a whole.
 */
export function refusedOfflineAddresses(workerSource: string, builtFiles: readonly string[], base = '/'): string[] {
  const built = new Set(builtFiles.map((file) => file.replaceAll('\\', '/')));
  const fileOf = (address: string): string => {
    if (address === base) return PAGE_FILE;
    return address.endsWith('/') ? `${address}${PAGE_FILE}` : address;
  };
  return storedAddresses(workerSource).filter((address) => !built.has(fileOf(address)));
}

/**
 * Largest file kept for offline use. The review page holds every card of the site: over 2 MiB,
 * the default limit, but about a sixth of that once compressed. The build fails above this size.
 */
export const OFFLINE_MAX_BYTES = 4 * 1024 * 1024;
