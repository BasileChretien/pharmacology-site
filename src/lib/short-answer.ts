// The forms one short answer may take: with or without its article, and with a number written
// in Roman or Arabic numerals. The site compares answers without them; the Moodle export,
// where an answer is an exact text, lists them.

/** The apostrophes a keyboard may give: straight, curly both ways, letter, accents, prime. */
const APOSTROPHE = `[${String.fromCharCode(0x27, 0x2019, 0x2018, 0x2bc, 0xb4, 0x60, 0x2032)}]`;
const LEADING_ARTICLE = new RegExp(
  `^\\s*(?:(?:(?:de\\s+)?l|d)\\s*${APOSTROPHE}\\s*|(?:de\\s+la|le|la|les|un|une|des|du|de)\\s+)`,
  'i',
);

/** "l'antithrombine", "de l'antithrombine" and "antithrombine" are one answer. */
export function dropArticle(text: string): string {
  return text.replace(LEADING_ARTICLE, '');
}

/** A whole word that is a number from I to XXXIX. C, D, L and M are left out: "vitamine C". */
const ROMAN_WORD = /(?<![\p{L}\p{N}])(?=[IVX])(X{0,3})(IX|IV|V?I{0,3})(?![\p{L}\p{N}])/giu;
const UNITS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

/** "facteur VII" becomes "facteur 7". */
export function arabicNumerals(text: string): string {
  return text.replace(ROMAN_WORD, (_word, tens: string, units: string) =>
    String(10 * tens.length + UNITS.indexOf(units.toUpperCase())),
  );
}

const CURLY = String.fromCharCode(0x2019);
const BEFORE_VOWEL = ["l'", `l${CURLY}`, "d'", `d${CURLY}`, "de l'", `de l${CURLY}`, 'les ', 'un ', 'une ', 'des '];
const BEFORE_CONSONANT = ['le ', 'la ', 'les ', 'un ', 'une ', 'des ', 'du ', 'de la ', 'de '];

/** Every usual way to write the expected answer, itself first. */
export function writtenForms(expected: string): string[] {
  const first = expected.normalize('NFD').charAt(0).toLowerCase();
  const articles = [
    // An "h" may be silent or not, so both lists apply.
    ...(/[aeiouyhœæ]/.test(first) ? BEFORE_VOWEL : []),
    ...(/[aeiouœæ]/.test(first) ? [] : BEFORE_CONSONANT),
  ];
  const bare = [expected, arabicNumerals(expected)];
  return [...new Set([...bare, ...bare.flatMap((text) => articles.map((article) => article + text))])];
}
