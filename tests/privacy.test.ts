// The privacy page must describe what the code really stores, and be linked where an e-mail
// address is asked for.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONTACT_MESSAGES,
  contactText,
  DEVICE_ITEMS,
  mailText,
  openPoints,
  PRIVACY,
  retentionText,
  SERVER_ITEMS,
  type PrivacyFacts,
  type StoredItem,
} from '../src/lib/privacy';

const root = process.cwd();
const read = (...path: string[]): string => readFileSync(join(root, ...path), 'utf8');
const names = (items: readonly StoredItem[]): string[] => items.flatMap((item) => item.names);

// Read once, before the tests: on a busy computer, each test reading every file passed its time limit.
const SOURCES: readonly string[] = readdirSync(join(root, 'src'), { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && /\.(ts|astro)$/.test(entry.name))
  .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'));

const SETTLED: PrivacyFacts = {
  ...PRIVACY,
  contact: 'contact@example.org',
  mailProvider: { name: 'Exemple Mail', place: 'à Lyon', keeps: 'Exemple Mail garde votre adresse.', policy: 'https://example.org' },
  autoDeletion: true,
  processingAgreement: true,
};

describe('what the page says is stored', () => {
  it('covers every storage key of the code', () => {
    const keys = SOURCES.flatMap((text) => [
      ...[...text.matchAll(/\b[A-Z_]*KEY = '([^']+)'/g)].map((match) => match[1]!),
      ...[...text.matchAll(/(?:getItem|setItem|readSetting|writeSetting)\(\s*'([^']+)'/g)].map((match) => match[1]!),
    ]);
    expect(keys).toContain('progression-v1');
    expect(keys).toContain('theme');
    expect([...new Set(keys)].filter((key) => !names(DEVICE_ITEMS).includes(key))).toEqual([]);
  });

  it('covers every table of the database', () => {
    const tables = readdirSync(join(root, 'supabase', 'migrations')).flatMap((file) =>
      [...read('supabase', 'migrations', file).matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map(
        (match) => match[1]!,
      ),
    );
    expect(tables).toContain('duels');
    expect(tables.filter((table) => !names(SERVER_ITEMS).includes(table))).toEqual([]);
  });

  it('is right that the site sets no cookie', () => {
    expect(SOURCES.filter((text) => text.includes('document.cookie'))).toEqual([]);
  });
});

describe('what is not settled', () => {
  it('is listed, and never presented as done', () => {
    const none = { ...SETTLED, contact: null, mailProvider: null, autoDeletion: false, processingAgreement: false };
    expect(openPoints(none)).toHaveLength(4);
    expect(contactText(none)).toContain("n'est pas encore fixée");
    expect(mailText(none)).toContain("n'est pas encore choisi");
    expect(retentionText(none)).toContain("n'est pas encore en service");
  });

  it('gives way to the facts once they are known', () => {
    expect(openPoints(SETTLED)).toEqual([]);
    expect(contactText(SETTLED)).toMatch(/écrivez à $/);
    expect(mailText(SETTLED)).toContain('Exemple Mail');
    expect(retentionText(SETTLED)).toContain('est supprimé automatiquement');
  });

  it('names Scaleway, and what it keeps after the account is gone', () => {
    expect(mailText(PRIVACY)).toMatch(/^Scaleway .*en France/);
    expect(PRIVACY.mailProvider?.keeps).toMatch(/adresse e-mail.*même après la suppression du compte/);
    expect(read('src', 'pages', 'confidentialite', 'index.astro')).toContain('PRIVACY.mailProvider.keeps');
  });

  it('does not hide that deleted data can stay in the backups, for a time nobody publishes', () => {
    const page = read('src', 'pages', 'confidentialite', 'index.astro').replace(/\s+/g, ' ');
    expect(page).toContain('immédiat et définitif. Une copie peut rester dans les sauvegardes de Supabase');
    const durations = page.split('<h2>Combien de temps</h2>')[1]!.split('<h2>')[0];
    expect(durations).toMatch(/Les sauvegardes de Supabase<\/strong> peuvent garder une copie de ce qui a été supprimé ou remplacé/);
    for (const part of ['compte', 'duel', 'progression', "quelle que soit l'origine de la suppression"]) {
      expect(durations.split('Les sauvegardes de Supabase')[1]!.split('</li>')[0]).toContain(part);
    }
    expect(durations).toContain('ne publie pas de durée');
    expect(page).not.toContain('quelque temps');
  });

  it('announces the delay the database applies', () => {
    expect(read('supabase', 'migrations', '20261225000000_unused_accounts.sql')).toContain("interval '2 years'");
    expect(retentionText(SETTLED)).toContain('deux ans');
  });

  it('says that opening a page counts only when signed in', () => {
    expect(retentionText(SETTLED)).toMatch(/en étant connecté, d'ouvrir la page Défis ou\b.*la page Révision/);
  });
});

describe('the contact address', () => {
  it('comes with what becomes of the messages, and the right to object to it', () => {
    for (const part of ['Name.com', 'Gmail', 'intérêt légitime', 'corriger le site', 'cadre de protection des données', 'un an']) expect(CONTACT_MESSAGES).toContain(part);
    const page = read('src', 'pages', 'confidentialite', 'index.astro').replace(/\s+/g, ' ');
    expect(page).toMatch(/PRIVACY\.contact && \( <p> \{CONTACT_MESSAGES\}/);
    expect(page).toContain("Il s'applique en revanche aux messages envoyés à l'adresse de contact.");
  });

  it('is a link on both pages that give it', () => {
    expect(read('src', 'pages', 'confidentialite', 'index.astro')).toContain('`mailto:${PRIVACY.contact}`');
    expect(read('src', 'pages', 'a-propos', 'index.astro')).toContain('`mailto:${ABOUT.contact}`');
  });
});

describe('the text of the page', () => {
  it('keeps a space before a link that starts a line', () => {
    // Astro drops a line break before a tag: "son" and "accord" would be glued.
    const page = read('src', 'pages', 'confidentialite', 'index.astro');
    expect(page).not.toMatch(/[^\s>}]\r?\n\s*<a\b/);
  });
});

describe('the list on the duels page', () => {
  it('names the sign-in and sign-out dates and what is kept for each device', () => {
    const page = read('src', 'pages', 'defis', 'index.astro').replace(/\s+/g, ' ');
    expect(page).toContain('de vos connexions et de votre dernière déconnexion');
    expect(page).toContain("l'adresse IP et le type de navigateur");
  });
});

describe('what deleting the account does not erase', () => {
  it('is said wherever the deletion is described', () => {
    const texts = [
      read('src', 'pages', 'confidentialite', 'index.astro'),
      read('src', 'pages', 'defis', 'index.astro'),
      read('src', 'lib', 'account-dom.ts'),
      read('src', 'lib', 'defis-dom.ts'),
    ];
    for (const text of texts) {
      expect(text.replace(/\s+/g, ' ')).toMatch(
        /(?:journal des connexions de Supabase(?:, lui,)?|celui des connexions) peut garder votre adresse e-mail/,
      );
    }
    for (const text of texts) {
      expect(text.replace(/\s+/g, ' ')).toMatch(/copie (?:de vos données )?peut rester dans les sauvegardes de Supabase/);
    }
    for (const text of texts.slice(1)) expect(text.replace(/\s+/g, ' ')).toMatch(/Scaleway.{0,80} garde aussi votre adresse/);
    // The notice speaks of several logs: the duels page must not present one as the only exception.
    expect(texts[1]).toContain('journaux techniques de Supabase');
  });
});

describe('the sign-in forms', () => {
  it('ask for the code in an open field, and announce no link', () => {
    const forms = SOURCES.filter((text) => text.includes('type="email"'));
    expect(forms).toHaveLength(2);
    for (const page of forms) {
      const code = /<form class="code"[\s\S]*?<\/form>/.exec(page)![0];
      expect(code).toContain('name="code"');
      expect(code).not.toContain('<details>');
      expect(page).not.toMatch(/lien de connexion|lien du message/);
    }
  });
});

describe('the links to the page', () => {
  it('are in the footer and in the note beside a form', () => {
    const link = '`${base}confidentialite/`';
    expect(read('src', 'layouts', 'Base.astro').split('<footer')[1]).toContain(link);
    expect(read('src', 'components', 'PrivacyNote.astro')).toContain(link);
  });

  it('come right after every form that asks for an e-mail address', () => {
    const forms = SOURCES.filter((text) => text.includes('type="email"'));
    expect(forms).toHaveLength(2);
    for (const page of forms) {
      expect(page).toMatch(/type="email"(?:(?!<\/form>)[\s\S])*<\/form>\s*<PrivacyNote \/>/);
    }
  });
});

describe('what the pages say about progress', () => {
  const pages = readdirSync(join(root, 'src', 'pages'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.astro'))
    .map((file) => ({ file, text: read('src', 'pages', file).replace(/\s+/g, ' ') }));

  it('has none of the sentences that an account makes untrue', () => {
    const untrue = /rien n'est envoyé|ne quitte (jamais|pas) (l'|cet |votre )appareil|navigateur uniquement/i;
    expect(pages.length).toBeGreaterThan(10);
    expect(pages.filter(({ text }) => untrue.test(text)).map(({ file }) => file)).toEqual([]);
  });

  it('names the account where it says that progress stays on the device', () => {
    const page = (folder: string): string => pages.find(({ file }) => file.startsWith(folder))!.text;
    expect(page('revision')).toContain('Sans compte, votre progression reste sur cet appareil.');
    expect(page('installer')).toContain("reste sur l'appareil, sauf si vous la synchronisez.");
  });
});
