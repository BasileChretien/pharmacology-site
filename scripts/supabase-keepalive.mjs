// Keeps free Supabase projects from being paused. Supabase pauses a Free-plan project that
// shows low activity over a week, and its documentation lists "making API calls to your
// project" as a way to prevent it. For each project this makes three such calls, two of
// which run a query in the database: the GraphQL endpoint (a SQL function, which answers
// even when pg_graphql is off) and the storage bucket list. Only the public (publishable or
// anon) key is used. Run by .github/workflows/supabase-keepalive.yml.
//
// Input: SUPABASE_PROJECTS, one project per line, "<project URL> <public key>"; blank lines
// and lines starting with # are skipped.
import { fileURLToPath } from 'node:url';

const PROJECT_URL = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/;
const DEFAULT_ATTEMPTS = 4;
const DEFAULT_DELAY_MS = 20_000;
const REQUEST_TIMEOUT_MS = 20_000;
const DETAIL_LENGTH = 200;

/**
 * @typedef {{ ref: string, url: string, key: string }} Project
 * @typedef {{ name: string, url: string, init: RequestInit, accepts: (body: unknown) => boolean }} KeepAliveRequest
 * @typedef {{ name: string, ok: boolean, detail: string }} Result
 * @typedef {{
 *   fetch?: (url: string, init?: RequestInit) => Promise<Response>,
 *   sleep?: (ms: number) => Promise<void>,
 *   attempts?: number,
 *   delayMs?: number,
 *   log?: (line: string) => void,
 * }} Options
 */

/**
 * @param {string} key
 * @returns {Record<string, unknown> | undefined} the payload of a JWT, if the key is one
 */
function jwtPayload(key) {
  const parts = key.split('.');
  if (parts.length !== 3) return undefined;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload && typeof payload === 'object' ? payload : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Refuses any key but a public one: a secret key must never sit in a repository variable.
 * @param {string} key
 */
export function assertPublicKey(key) {
  if (key.startsWith('sb_secret_')) throw new Error('this is a secret key; use the publishable key');
  if (key.startsWith('sb_publishable_')) return;
  const payload = jwtPayload(key);
  if (payload?.role === 'anon') return;
  if (payload?.role === 'service_role') throw new Error('this is a secret (service_role) key; use the anon key');
  throw new Error('the key is neither a publishable key nor a legacy anon key');
}

/**
 * @param {string} text the SUPABASE_PROJECTS value
 * @returns {Project[]} each project once, in the order given
 */
export function parseProjects(text) {
  /** @type {Map<string, Project>} */
  const projects = new Map();
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    const words = line.split(/\s+/);
    if (words.length !== 2) {
      throw new Error(`line ${index + 1}: expected "<project URL> <public key>", got ${words.length} word(s)`);
    }
    const [address, key] = words;
    const match = PROJECT_URL.exec(address);
    if (!match) throw new Error(`line ${index + 1}: the address must be https://<project ref>.supabase.co`);
    try {
      assertPublicKey(key);
    } catch (error) {
      throw new Error(`line ${index + 1} (${match[1]}): ${/** @type {Error} */ (error).message}`);
    }
    const ref = match[1];
    if (!projects.has(ref)) projects.set(ref, { ref, url: `https://${ref}.supabase.co`, key });
  });
  return [...projects.values()];
}

/** @param {unknown} body */
const isObject = (body) => body !== null && typeof body === 'object' && !Array.isArray(body);

/**
 * @param {Project} project
 * @returns {KeepAliveRequest[]}
 */
export function keepAliveRequests({ url, key }) {
  /** @type {Record<string, string>} */
  const headers = { apikey: key };
  // A legacy anon key is a JWT and also goes in the bearer header; a publishable key does not.
  if (jwtPayload(key)) headers.authorization = `Bearer ${key}`;
  return [
    {
      name: 'database (GraphQL endpoint)',
      url: `${url}/graphql/v1`,
      init: {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ __typename }' }),
      },
      accepts: (body) => isObject(body) && ('data' in body || 'errors' in body),
    },
    {
      name: 'database (storage bucket list)',
      url: `${url}/storage/v1/bucket`,
      init: { method: 'GET', headers },
      accepts: (body) => Array.isArray(body),
    },
    {
      name: 'auth (settings)',
      url: `${url}/auth/v1/settings`,
      init: { method: 'GET', headers },
      accepts: isObject,
    },
  ];
}

/** @param {number} status */
const isTransient = (status) => status === 408 || status === 429 || status >= 500;

/** @param {string} text */
const shorten = (text) => text.replace(/\s+/g, ' ').trim().slice(0, DETAIL_LENGTH);

/**
 * @param {KeepAliveRequest} request
 * @param {Required<Pick<Options, 'fetch' | 'sleep' | 'attempts' | 'delayMs'>>} options
 * @returns {Promise<Result>}
 */
async function send(request, { fetch, sleep, attempts, delayMs }) {
  let detail = '';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1) await sleep(delayMs);
    let response;
    try {
      response = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (error) {
      detail = `no answer (${/** @type {Error} */ (error).message})`;
      continue;
    }
    const text = await response.text();
    if (response.ok) {
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = undefined;
      }
      if (request.accepts(body)) return { name: request.name, ok: true, detail: `HTTP ${response.status}` };
      detail = `HTTP ${response.status} with an unexpected answer: ${shorten(text)}`;
      continue;
    }
    detail = `HTTP ${response.status}: ${shorten(text)}`;
    if (!isTransient(response.status)) break;
  }
  return { name: request.name, ok: false, detail };
}

/**
 * @param {Project} project
 * @param {Options} [options]
 * @returns {Promise<Result[]>} one result per call, in order
 */
export async function pingProject(project, options = {}) {
  const settings = {
    fetch: options.fetch ?? globalThis.fetch,
    sleep: options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
    attempts: options.attempts ?? DEFAULT_ATTEMPTS,
    delayMs: options.delayMs ?? DEFAULT_DELAY_MS,
  };
  /** @type {Result[]} */
  const results = [];
  for (const request of keepAliveRequests(project)) results.push(await send(request, settings));
  return results;
}

/**
 * @param {string} text the SUPABASE_PROJECTS value
 * @param {Options} [options]
 * @returns {Promise<number>} the exit code: 0 when every call of every project was answered
 */
export async function runKeepAlive(text, options = {}) {
  const log = options.log ?? console.log;
  let projects;
  try {
    projects = parseProjects(text);
  } catch (error) {
    log(`::error::SUPABASE_PROJECTS: ${/** @type {Error} */ (error).message}`);
    return 1;
  }
  if (projects.length === 0) {
    log('::error::No Supabase project to keep awake: set the repository variables PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY.');
    return 1;
  }
  let failed = false;
  for (const project of projects) {
    const results = await pingProject(project, options);
    for (const result of results) log(`${project.ref}  ${result.ok ? 'ok    ' : 'FAILED'}  ${result.name}: ${result.detail}`);
    const failures = results.filter((result) => !result.ok);
    if (failures.length > 0) {
      failed = true;
      log(
        `::error::Supabase project ${project.ref} did not answer ${failures.map((result) => result.name).join(', ')}. ` +
          `If it is paused, restore it at https://supabase.com/dashboard/project/${project.ref}; ` +
          'if its key changed, update the repository variable.',
      );
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await runKeepAlive(process.env.SUPABASE_PROJECTS ?? '');
}
