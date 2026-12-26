// French typography at build time: a space that must not break a line becomes a no-break space.
// Authors type ordinary spaces; without this a narrow screen can start a line with ":" or "?".
const NBSP = '\u00a0';

const UNITS = [
  'mg|g|kg|µg|ng|(?:micro|milli|kilo)?grammes?|mL|ml|L|dL|µL|(?:milli)?litres?|gouttes',
  'mmol|µmol|nmol|mol|mEq|UI|unités|G|cm|mm|µm|nm|m|km|°C|degrés?|mmHg|kPa|kcal|kJ|kDa|Hz|SA',
  'h|min|s|ms|heures?|minutes?|secondes?|ans?|mois|jours?|semaines?',
].join('|');

interface Rules {
  beforeMark: RegExp;
  afterOpening: RegExp;
  beforeUnit: RegExp;
}

/** `space` is what counts as a space: in the text of a page a line break is one, elsewhere it is a line break. */
function rules(space: string): Rules {
  return {
    beforeMark: new RegExp(`${space}+(?=[:;?!»%](?![\\p{L}\\p{N}]))`, 'gu'),
    afterOpening: new RegExp(`«${space}+`, 'gu'),
    // m² and cm³ too. Not before an apostrophe, written or escaped: "7 L'INR" holds no litre.
    beforeUnit: new RegExp(`(?<=\\d)${space}+(?=(?:${UNITS})[²³]?(?![\\p{L}\\p{N}'’]|&#39;|&#x27;))`, 'gu'),
  };
}
const IN_LINES = rules('[ \\t]');
const IN_PAGE = rules('[ \\t\\r\\n]');
const IN_NUMBER = /(?<=\d) (?=\d{3}(?!\d))/g;

function apply(text: string, { beforeMark, afterOpening, beforeUnit }: Rules): string {
  return text
    .replace(beforeMark, NBSP)
    .replace(afterOpening, `«${NBSP}`)
    .replace(beforeUnit, NBSP)
    .replace(IN_NUMBER, NBSP);
}

/** The same text, with its lines kept from breaking before a mark or a unit. Its own line breaks stay. */
export function frenchSpacing(text: string): string {
  return apply(text, IN_LINES);
}

// What is not running text goes through untouched: code, data, formulas and the tags themselves.
const UNTOUCHED = ['script', 'style', 'textarea', 'pre', 'code', 'math', 'svg'];
const PIECES = new RegExp(
  `<!--[\\s\\S]*?-->|<(${UNTOUCHED.join('|')})\\b[\\s\\S]*?</\\1>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+`,
  'gi',
);
/** On an element whose style shows the line breaks of its text. */
const KEEPS_LINES = /\sdata-lines(?=[\s=>])/;

/** A whole page, with the spacing of its text corrected and its markup unchanged. */
export function spaceHtml(html: string): string {
  let tag = '';
  // A number in bold and its unit after it are two pieces of text: the second needs the digit.
  let last = '';
  return html.replace(PIECES, (piece) => {
    if (piece.startsWith('<')) {
      tag = piece;
      return piece;
    }
    const spaced = apply(last + piece, KEEPS_LINES.test(tag) ? IN_LINES : IN_PAGE).slice(last.length);
    last = /\d$/.test(piece) ? piece.slice(-1) : '';
    return spaced;
  });
}
