import { describe, expect, it } from 'vitest';
import { manifestXml, relativeAssetPaths } from '../scripts/package-scorm.mjs';
import {
  findApi,
  formatSessionTime,
  outcome,
  report,
  type ApiHolder,
  type ScormApi,
} from '../src/lib/scorm';

function fakeApi(): ScormApi & { calls: string[]; values: Record<string, string> } {
  const calls: string[] = [];
  const values: Record<string, string> = {};
  return {
    calls,
    values,
    LMSInitialize: () => (calls.push('init'), 'true'),
    LMSSetValue: (key, value) => {
      values[key] = value;
      calls.push(`set ${key}`);
      return 'true';
    },
    LMSGetValue: (key) => values[key] ?? '',
    LMSCommit: () => (calls.push('commit'), 'true'),
    LMSFinish: () => (calls.push('finish'), 'true'),
  };
}

describe('findApi', () => {
  it('finds the API on the window itself', () => {
    const api = fakeApi();
    expect(findApi({ API: api })).toBe(api);
  });

  it('climbs through parent frames', () => {
    const api = fakeApi();
    const top: ApiHolder = { API: api };
    top.parent = top;
    const middle: ApiHolder = { parent: top };
    expect(findApi({ parent: middle })).toBe(api);
  });

  it('looks at the opener window when no parent has it', () => {
    const api = fakeApi();
    const self: ApiHolder = { opener: { API: api } };
    self.parent = self;
    expect(findApi(self)).toBe(api);
  });

  it('returns null outside a learning platform, without looping for ever', () => {
    const self: ApiHolder = {};
    self.parent = self;
    expect(findApi(self)).toBeNull();
  });

  it('survives a parent that cannot be read', () => {
    const self = {
      get parent(): ApiHolder {
        throw new Error('cross-origin');
      },
    };
    expect(findApi(self)).toBeNull();
  });
});

describe('outcome', () => {
  it('is incomplete with no score before any check is answered', () => {
    expect(outcome(4, [])).toEqual({ status: 'incomplete', score: null });
  });

  it('stays incomplete, with a running score, until every check is answered', () => {
    expect(outcome(4, [true, false])).toEqual({ status: 'incomplete', score: 25 });
  });

  it('is completed with the share of correct answers once all are answered', () => {
    expect(outcome(4, [true, false, true, true])).toEqual({ status: 'completed', score: 75 });
  });

  it('is completed at once for a lesson without checks', () => {
    expect(outcome(0, [])).toEqual({ status: 'completed', score: null });
  });
});

describe('report', () => {
  it('writes status and score, then commits', () => {
    const api = fakeApi();
    report(api, { status: 'completed', score: 75 });
    expect(api.values['cmi.core.lesson_status']).toBe('completed');
    expect(api.values['cmi.core.score.raw']).toBe('75');
    expect(api.values['cmi.core.score.min']).toBe('0');
    expect(api.values['cmi.core.score.max']).toBe('100');
    expect(api.calls.at(-1)).toBe('commit');
  });

  it('writes no score when there is none', () => {
    const api = fakeApi();
    report(api, { status: 'incomplete', score: null });
    expect(api.values['cmi.core.score.raw']).toBeUndefined();
    expect(api.values['cmi.core.lesson_status']).toBe('incomplete');
  });
});

describe('formatSessionTime', () => {
  it('uses the SCORM 1.2 form HHHH:MM:SS.SS', () => {
    expect(formatSessionTime(0)).toBe('0000:00:00.00');
    expect(formatSessionTime(3_725_500)).toBe('0001:02:05.50');
  });
});

describe('manifestXml', () => {
  const xml = manifestXml({
    identifier: 'clairance-demi-vie',
    title: 'Clairance & demi-vie',
    files: ['index.html', '_astro/a.css'],
  });

  it('declares a SCORM 1.2 package with one launchable unit', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<schema>ADL SCORM</schema>');
    expect(xml).toContain('<schemaversion>1.2</schemaversion>');
    expect(xml).toContain('adlcp:scormtype="sco"');
    expect(xml).toContain('href="index.html"');
  });

  it('lists every file and escapes the title', () => {
    expect(xml).toContain('<file href="_astro/a.css"/>');
    expect(xml).toContain('<title>Clairance &amp; demi-vie</title>');
  });
});

describe('relativeAssetPaths', () => {
  it('makes asset links relative to the page', () => {
    const html = '<link href="/_astro/a.css"><script src="/_astro/b.js"></script>';
    expect(relativeAssetPaths(html, '_astro/')).toBe(
      '<link href="_astro/a.css"><script src="_astro/b.js"></script>',
    );
  });

  it('handles a site served under a sub-path', () => {
    const html = '<link href="/depot/_astro/a.css">';
    expect(relativeAssetPaths(html, '_astro/', '/depot/_astro/')).toBe('<link href="_astro/a.css">');
  });

  it('makes links between assets relative to the asset folder', () => {
    expect(relativeAssetPaths('url(/_astro/font.woff2)', './')).toBe('url(./font.woff2)');
  });
});
