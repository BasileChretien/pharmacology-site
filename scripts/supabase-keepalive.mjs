// Keeps free Supabase projects from being paused. Supabase pauses a Free-plan project that
// shows low activity over a week, and its documentation lists "making API calls to your
// project" as a way to prevent it. For each project this makes three such calls, two of
// which run a query in the database: the GraphQL endpoint (a SQL function, which answers
// even when pg_graphql is off) and the storage bucket list. Only the public (publishable or
// anon) key is used. Run by .github/workflows/supabase-keepalive.yml.
//
// Input, from the repository variables of the same names:
// - PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY: the site's own project;
// - SUPABASE_KEEPALIVE_PROJECTS: other projects, one per line, "<project URL> <public key>";
//   blank lines and lines starting with # are skipped.
import { fileURLToPath } from 'node:url';

const PROJECT_URL = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/;
const SITE_SOURCE = 'PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY';
const EXTRA_SOURCE = 'SUPABASE_KEEPALIVE_PROJECTS';
// Worst case for a project that does not answer: 3 attempts of 15 s with 15 s between them,
// once, since a project stops at its first failed call. The workflow's timeout allows for it.
const DEFAULT_ATTEMPTS = 3;
const DEFAULT_DELAY_MS = 15_000;
const REQUEST_TIMEOUT_MS = 15_000;
const DETAIL_LENGTH = 200;

/**
 * @typedef {{ ref: string, url: string, key: string }} Project
 * @typedef {{ url?: string, key?: string, extra?: string }} Config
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
 * @param {string} address
 * @param {string} key
 * @param {string} where names the variable (and line) in error messages
 * @returns {Project}
 */
function project(address, key, where) {
  const match = PROJECT_URL.exec(address);
  if (!match) throw new Error(`${where}: the address must be https://<project ref>.supabase.co`);
  try {
    assertPublicKey(key);
  } catch (error) {
    throw new Error(`${where} (${match[1]}): ${/** @type {Error} */ (error).message}`);
  }
  return { ref: match[1], url: `https://${match[1]}.supabase.co`, key };
}

/**
 * @param {string} text a SUPABASE_KEEPALIVE_PROJECTS value
 * @returns {Project[]} in the order given
 */
export function parseProjects(text) {
  /** @type {Project[]} */
  const projects = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) return;
    const where = `${EXTRA_SOURCE} line ${index + 1}`;
    const words = line.split(/\s+/);
    if (words.length !== 2) {
      throw new Error(`${where}: expected "<project URL> <public key>", got ${words.length} word(s)`);
    }
    projects.push(project(words[0], words[1], where));
  });
  return projects;
}

/**
 * @param {Config} config
 * @returns {Project[]} the site's project, then the others, each once
 */
export function configuredProjects({ url = '', key = '', extra = '' }) {
  /** @type {Project[]} */
  const projects = [];
  const siteUrl = url.trim();
  const siteKey = key.trim();
  if (siteUrl || siteKey) {
    if (!siteUrl || !siteKey) throw new Error(`set both ${SITE_SOURCE}, or neither`);
    projects.push(project(siteUrl, siteKey, SITE_SOURCE));
  }
  projects.push(...parseProjects(extra));
  return projects.filter((item, index) => projects.findIndex((other) => other.ref === item.ref) === index);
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

/** @param {string} text */
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * @param {KeepAliveRequest} request
 * @param {Required<Pick<Options, 'fetch' | 'sleep' | 'attempts' | 'delayMs'>>} options
 * @returns {Promise<Result>}
 */
async function send(request, { fetch, sleep, attempts, delayMs }) {
  let detail = '';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1) await sleep(delayMs);
    let status;
    let text;
    try {
      const response = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      status = response.status;
      text = await response.text();
    } catch (error) {
      // No answer, or one cut off while its body was read: both are worth another attempt.
      detail = `${status ? `HTTP ${status}, then ` : ''}no complete answer (${/** @type {Error} */ (error).message})`;
      continue;
    }
    if (status >= 200 && status < 300) {
      if (request.accepts(parseJson(text))) return { name: request.name, ok: true, detail: `HTTP ${status}` };
      detail = `HTTP ${status} with an unexpected answer: ${shorten(text)}`;
      continue;
    }
    detail = `HTTP ${status}: ${shorten(text)}`;
    if (!isTransient(status)) break;
  }
  return { name: request.name, ok: false, detail };
}

/**
 * @param {Project} project
 * @param {Options} [options]
 * @returns {Promise<Result[]>} one result per call made, in order; the calls stop at the first failure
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
  for (const request of keepAliveRequests(project)) {
    const result = await send(request, settings);
    results.push(result);
    if (!result.ok) break;
  }
  return results;
}

/**
 * @param {Config} config
 * @param {Options} [options]
 * @returns {Promise<number>} the exit code: 0 when every call of every project was answered
 */
export async function runKeepAlive(config, options = {}) {
  const log = options.log ?? console.log;
  let projects;
  try {
    projects = configuredProjects(config);
  } catch (error) {
    log(`::error::Configuration error, no project was called. ${/** @type {Error} */ (error).message}`);
    return 1;
  }
  if (projects.length === 0) {
    log(`::error::No Supabase project to keep awake: set the repository variables ${SITE_SOURCE}.`);
    return 1;
  }
  let failed = false;
  for (const item of projects) {
    const results = await pingProject(item, options);
    for (const result of results) log(`${item.ref}  ${result.ok ? 'ok    ' : 'FAILED'}  ${result.name}: ${result.detail}`);
    const failure = results.find((result) => !result.ok);
    if (failure) {
      failed = true;
      log(
        `::error::Supabase project ${item.ref} did not answer the ${failure.name} call. ` +
          `If it is paused, restore it at https://supabase.com/dashboard/project/${item.ref}; ` +
          'if its key changed, update the repository variable.',
      );
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await runKeepAlive({
    url: process.env.PUBLIC_SUPABASE_URL,
    key: process.env.PUBLIC_SUPABASE_KEY,
    extra: process.env.SUPABASE_KEEPALIVE_PROJECTS,
  });
}
