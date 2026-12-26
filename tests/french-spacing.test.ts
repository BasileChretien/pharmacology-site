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

  it('knows the units of the lessons', () => {
    expect(shown(frenchSpacing('110 µmol/L, 75 microgrammes, 2 cm, 1 semaine, 30 secondes'))).toBe(
      '110~µmol/L, 75~microgrammes, 2~cm, 1~semaine, 30~secondes',
    );
  });

  it('knows the squared, small and spelled-out units', () => {
    expect(shown(frenchSpacing('1,73 m², 50 µL, 150 G/L, 500 ms, 5 milligrammes, 2 millilitres'))).toBe(
      '1,73~m², 50~µL, 150~G/L, 500~ms, 5~milligrammes, 2~millilitres',
    );
  });

  it('takes no word before an apostrophe for a unit, escaped or not', () => {
    const html = "<p>Le 15 s&#39;il attend</p><p>Le 15 s'il attend</p>";
    expect(spaceHtml(html)).toBe(html);
  });

  it('keeps the line breaks of a text shown in lines', () => {
    const text = "INR à 7\nL'INR se contrôle\n» suite\n5 L'INR";
    expect(frenchSpacing(text)).toBe(text);
    expect(spaceHtml(`<p class="modele" data-lines>${text}</p>`)).toBe(`<p class="modele" data-lines>${text}</p>`);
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

  it('joins a number in bold to the unit after it, and a mark or a unit on the next line of the source', () => {
    expect(shown(spaceHtml('<strong>30</strong> mL, 5\n  mg\n  : <b>oui</b> mL'))).toBe(
      '<strong>30</strong>~mL, 5~mg~: <b>oui</b> mL',
    );
  });

  it('leaves scripts, styles, data, comments and formulas alone', () => {
    const html =
      '<script type="application/json">{"a" : "b ?"}</script><style>a : b</style><!-- a : b --><math><mi>a : b</mi></math><pre>a : b</pre>';
    expect(spaceHtml(html)).toBe(html);
  });
});
