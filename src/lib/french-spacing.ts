// French typography at build time: a space that must not break a line becomes a no-break space.
// Authors type ordinary spaces; without this a narrow screen can start a line with ":" or "?".
const NBSP = '\u00a0';

const UNITS =
  'mg|g|kg|µg|ng|mL|L|dL|mmol|mol|UI|h|min|s|ans|an|mois|jours|jour|semaines|heures|heure|minutes|%|€|°C|mmHg';
const BEFORE_MARK = /[ \n\r\t]+(?=[:;?!»%](?![\p{L}\p{N}]))/gu;
const AFTER_OPENING = /«[ \n\r\t]+/g;
const BEFORE_UNIT = new RegExp(`(?<=\\d)[ \\n\\r\\t]+(?=(?:${UNITS})(?![\\p{L}\\p{N}]))`, 'gu');
const IN_NUMBER = /(?<=\d) (?=\d{3}(?!\d))/g;

/** The same text, with its lines kept from breaking before a mark or a unit. */
export function frenchSpacing(text: string): string {
  return text
    .replace(BEFORE_MARK, NBSP)
    .replace(AFTER_OPENING, `«${NBSP}`)
    .replace(BEFORE_UNIT, NBSP)
    .replace(IN_NUMBER, NBSP);
}

// What is not running text goes through untouched: code, data, formulas and the tags themselves.
const UNTOUCHED = ['script', 'style', 'textarea', 'pre', 'code', 'math', 'svg'];
const PIECES = new RegExp(
  `<!--[\\s\\S]*?-->|<(${UNTOUCHED.join('|')})\\b[\\s\\S]*?</\\1>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+`,
  'gi',
);

/** A whole page, with the spacing of its text corrected and its markup unchanged. */
export function spaceHtml(html: string): string {
  return html.replace(PIECES, (piece) => (piece.startsWith('<') ? piece : frenchSpacing(piece)));
}
