const LESS_THAN = /</g;
// The JSON escape for "<": a backslash, then "u003c". Written in two parts on purpose.
const ESCAPED_LESS_THAN = '\\' + 'u003c';

/** JSON that is safe to place inside a script element: it contains no "<". */
export function toInlineJson(value: unknown): string {
  return JSON.stringify(value).replace(LESS_THAN, ESCAPED_LESS_THAN);
}
