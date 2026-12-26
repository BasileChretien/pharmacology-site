import { describe, expect, it } from 'vitest';
import { frenchSpacing, spaceHtml } from '../src/lib/french-spacing';

/** Shows no-break spaces, which look like ordinary ones in a failed comparison. */
const shown = (text: string): string => text.replaceAll('\u00a0', '~');

describe('frenchSpacing', () => {
  it('keeps a mark on the line of its word', () => {
    expect(shown(frenchSpacing('Un cas : pourquoi ? « Oui », dit-il ; non !'))).toBe(
      'Un cas~: pourquoi~? «~Oui~», dit-il~; non~!',
    );
  });

  it('keeps a number with its unit, and a long number whole', () => {
    expect(shown(frenchSpacing('10 000 UI, 5 mg par jour, 50 % des cas, 3 h'))).toBe(
      '10~000~UI, 5~mg par jour, 50~% des cas, 3~h',
    );
  });

  it('leaves the rest alone', () => {
    const text = 'De 2 à 4 comprimés; voir 12:30, 3 grossesses, 3 hommes et a :b';
    expect(frenchSpacing(text)).toBe(text);
  });

  it('gives the same result twice', () => {
    const once = frenchSpacing('Un cas : 5 mg ?');
    expect(frenchSpacing(once)).toBe(once);
  });
});

describe('spaceHtml', () => {
  it('changes the text and neither the tags nor their attributes', () => {
    expect(shown(spaceHtml('<a title="a : b > c" href="?x=1">Oui</a> : <b>non ?</b>'))).toBe(
      '<a title="a : b > c" href="?x=1">Oui</a>~: <b>non~?</b>',
    );
  });

  it('leaves scripts, styles, data, comments and formulas alone', () => {
    const html =
      '<script type="application/json">{"a" : "b ?"}</script><style>a : b</style><!-- a : b --><math><mi>a : b</mi></math><pre>a : b</pre>';
    expect(spaceHtml(html)).toBe(html);
  });
});
