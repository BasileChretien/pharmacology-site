// The language of this site. Another language adds a file beside fr.ts and changes this line.
import { fr, type Strings } from './fr';

export const strings: Strings = fr;
export const LOCALE = strings.locale;
export type { Strings };
