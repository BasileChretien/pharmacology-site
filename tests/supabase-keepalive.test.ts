import { describe, expect, it } from 'vitest';
import {
  assertPublicKey,
  configuredProjects,
  keepAliveRequests,
  parseProjects,
  pingProject,
  runKeepAlive,
} from '../scripts/supabase-keepalive.mjs';

const REF = 'abcdefghijklmnopqrst';
const URL_A = `https://${REF}.supabase.co`;
const PUBLISHABLE = 'sb_publishable_example123';

/** A JWT-shaped string; only the payload is read. */
function jwt(payload: object): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part(payload)}.signature`;
}

function response(status: number, body: unknown): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
}

/** A fake fetch that answers each endpoint as a healthy project does. */
function healthyFetch(calls: { url: string; init: RequestInit }[] = []) {
  return async (url: string | URL | Request, init: RequestInit = {}) => {
    const address = String(url);
    calls.push({ url: address, init });
    if (address.endsWith('/graphql/v1')) return response(200, { errors: [{ message: 'pg_graphql extension is not enabled.' }] });
    if (address.endsWith('/storage/v1/bucket')) return response(200, []);
    if (address.endsWith('/auth/v1/settings')) return response(200, { external: {} });
    return response(404, 'not found');
  };
}

const noSleep = async () => {};

describe('parseProjects', () => {
  it('reads one project per line and skips blank lines and comments', () => {
    const text = `\n ${URL_A} ${PUBLISHABLE}\n# another project later\n   \n`;
    expect(parseProjects(text)).toEqual([{ ref: REF, url: URL_A, key: PUBLISHABLE }]);
  });

  it('drops a trailing slash', () => {
    expect(parseProjects(`${URL_A}/ ${PUBLISHABLE}`)).toEqual([{ ref: REF, url: URL_A, key: PUBLISHABLE }]);
  });

  it('refuses a line without a key, with an address that is not a Supabase project, or with extra words', () => {
    expect(() => parseProjects(URL_A)).toThrow(/SUPABASE_KEEPALIVE_PROJECTS line 1/);
    expect(() => parseProjects(`https://example.com ${PUBLISHABLE}`)).toThrow(/supabase\.co/);
    expect(() => parseProjects(`# comment\n${URL_A} ${PUBLISHABLE} extra`)).toThrow(/SUPABASE_KEEPALIVE_PROJECTS line 2/);
  });

  it('never repeats the key in an error', () => {
    expect(() => parseProjects(`https://example.com ${PUBLISHABLE}`)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(PUBLISHABLE) }),
    );
  });

  it('returns nothing when nothing is configured', () => {
    expect(parseProjects('  \n \n')).toEqual([]);
  });
});

describe('configuredProjects', () => {
  const OTHER = 'zyxwvutsrqponmlkjihg';
  const URL_B = `https://${OTHER}.supabase.co`;

  it('puts the site project first, then the others, each once', () => {
    const extra = `${URL_B} ${PUBLISHABLE}\n${URL_A} ${PUBLISHABLE}`;
    expect(configuredProjects({ url: URL_A, key: PUBLISHABLE, extra }).map((item) => item.ref)).toEqual([REF, OTHER]);
  });

  it('works with the other projects alone, or with nothing', () => {
    expect(configuredProjects({ extra: `${URL_B} ${PUBLISHABLE}` }).map((item) => item.ref)).toEqual([OTHER]);
    expect(configuredProjects({ url: ' ', key: '', extra: '\n' })).toEqual([]);
  });

  it('names the site variables when only one of them is set, or when one is wrong', () => {
    expect(() => configuredProjects({ url: URL_A })).toThrow(/PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY/);
    expect(() => configuredProjects({ url: URL_A, key: 'sb_secret_x' })).toThrow(/PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY.*secret/);
  });

  it('counts the lines of the other projects from their own variable', () => {
    expect(() => configuredProjects({ url: URL_A, key: PUBLISHABLE, extra: URL_B })).toThrow(/SUPABASE_KEEPALIVE_PROJECTS line 1/);
  });
});

describe('assertPublicKey', () => {
  it('accepts a publishable key and a legacy anon key', () => {
    expect(() => assertPublicKey(PUBLISHABLE)).not.toThrow();
    expect(() => assertPublicKey(jwt({ role: 'anon', ref: REF }))).not.toThrow();
  });

  it('refuses a secret key and a service_role key', () => {
    expect(() => assertPublicKey('sb_secret_example123')).toThrow(/secret/);
    expect(() => assertPublicKey(jwt({ role: 'service_role', ref: REF }))).toThrow(/secret/);
  });

  it('refuses anything else', () => {
    expect(() => assertPublicKey('hello')).toThrow(/publishable/);
    expect(() => assertPublicKey('a.b.c')).toThrow(/publishable/);
  });
});

describe('keepAliveRequests', () => {
  it('sends only the apikey header with a publishable key', () => {
    for (const request of keepAliveRequests({ ref: REF, url: URL_A, key: PUBLISHABLE })) {
      const headers = new Headers(request.init.headers);
      expect(headers.get('apikey')).toBe(PUBLISHABLE);
      expect(headers.has('authorization')).toBe(false);
    }
  });

  it('also sends the bearer header with a legacy anon key', () => {
    const key = jwt({ role: 'anon' });
    for (const request of keepAliveRequests({ ref: REF, url: URL_A, key })) {
      expect(new Headers(request.init.headers).get('authorization')).toBe(`Bearer ${key}`);
    }
  });
});

describe('pingProject', () => {
  const project = { ref: REF, url: URL_A, key: PUBLISHABLE };

  it('makes a database, a storage and an auth call, and reports them all as answered', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const results = await pingProject(project, { fetch: healthyFetch(calls), sleep: noSleep });
    expect(calls.map((call) => call.url)).toEqual([
      `${URL_A}/graphql/v1`,
      `${URL_A}/storage/v1/bucket`,
      `${URL_A}/auth/v1/settings`,
    ]);
    expect(results.every((result) => result.ok)).toBe(true);
  });

  it('retries a transient failure, then succeeds', async () => {
    let first = true;
    const healthy = healthyFetch();
    const flaky = async (url: string | URL | Request, init?: RequestInit) => {
      if (first) {
        first = false;
        return response(526, 'error code: 526');
      }
      return healthy(url, init);
    };
    const results = await pingProject(project, { fetch: flaky, sleep: noSleep });
    expect(results.every((result) => result.ok)).toBe(true);
  });

  it('gives up after the last attempt when the project keeps failing', async () => {
    let count = 0;
    const down = async () => {
      count += 1;
      return response(540, 'project paused');
    };
    const results = await pingProject(project, { fetch: down, sleep: noSleep, attempts: 3 });
    expect(results).toHaveLength(1);
    expect(results[0].ok).toBe(false);
    expect(count).toBe(3);
    expect(results[0].detail).toMatch(/HTTP 540/);
  });

  it('does not retry a refused key', async () => {
    let count = 0;
    const refused = async () => {
      count += 1;
      return response(401, { message: 'Invalid API key' });
    };
    const results = await pingProject(project, { fetch: refused, sleep: noSleep });
    expect(count).toBe(1);
    expect(results[0]).toMatchObject({ ok: false });
    expect(results[0].detail).toMatch(/HTTP 401/);
  });

  it('counts a network error as a failure to retry', async () => {
    let count = 0;
    const healthy = healthyFetch();
    const offline = async (url: string | URL | Request, init?: RequestInit) => {
      count += 1;
      if (count === 1) throw new TypeError('fetch failed');
      return healthy(url, init);
    };
    const results = await pingProject(project, { fetch: offline, sleep: noSleep });
    expect(results.every((result) => result.ok)).toBe(true);
  });

  it('retries an answer cut off while its body is read', async () => {
    let count = 0;
    const healthy = healthyFetch();
    const cut = async (url: string | URL | Request, init?: RequestInit) => {
      count += 1;
      if (count === 1) return { status: 200, ok: true, text: () => Promise.reject(new TypeError('terminated')) } as unknown as Response;
      return healthy(url, init);
    };
    const results = await pingProject(project, { fetch: cut, sleep: noSleep });
    expect(results.every((result) => result.ok)).toBe(true);
  });

  it('reports an answer that is always cut off, without throwing', async () => {
    const cut = async () => ({ status: 200, ok: true, text: () => Promise.reject(new TypeError('terminated')) }) as unknown as Response;
    const results = await pingProject(project, { fetch: cut, sleep: noSleep });
    expect(results[0]).toMatchObject({ ok: false });
    expect(results[0].detail).toMatch(/HTTP 200, then no complete answer \(terminated\)/);
  });

  it('fails an answer of the wrong shape', async () => {
    const odd = async () => response(200, 'not json');
    const results = await pingProject(project, { fetch: odd, sleep: noSleep, attempts: 1 });
    expect(results.every((result) => !result.ok)).toBe(true);
  });
});

describe('runKeepAlive', () => {
  it('succeeds when every project answers, and names each one', async () => {
    const lines: string[] = [];
    const code = await runKeepAlive({ url: URL_A, key: PUBLISHABLE }, {
      fetch: healthyFetch(),
      sleep: noSleep,
      log: (line: string) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(lines.join('\n')).toContain(REF);
    expect(lines.join('\n')).not.toContain(PUBLISHABLE);
  });

  it('fails, and points to the dashboard, when a project does not answer', async () => {
    const lines: string[] = [];
    const code = await runKeepAlive({ url: URL_A, key: PUBLISHABLE }, {
      fetch: async () => response(540, 'project paused'),
      sleep: noSleep,
      attempts: 1,
      log: (line: string) => lines.push(line),
    });
    expect(code).toBe(1);
    expect(lines.join('\n')).toContain(`::error::`);
    expect(lines.join('\n')).toContain(`https://supabase.com/dashboard/project/${REF}`);
  });

  it('fails when no project is configured', async () => {
    const lines: string[] = [];
    const code = await runKeepAlive({ url: '', key: '', extra: ' \n' }, { fetch: healthyFetch(), sleep: noSleep, log: (line: string) => lines.push(line) });
    expect(code).toBe(1);
    expect(lines.join('\n')).toMatch(/no Supabase project/i);
  });

  it('fails on a configuration error without calling anything', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const lines: string[] = [];
    const code = await runKeepAlive({ url: URL_A, key: 'sb_secret_example123' }, {
      fetch: healthyFetch(calls),
      sleep: noSleep,
      log: (line: string) => lines.push(line),
    });
    expect(code).toBe(1);
    expect(calls).toHaveLength(0);
    expect(lines.join('\n')).toContain('no project was called');
    expect(lines.join('\n')).not.toContain('sb_secret_example123');
  });
});
