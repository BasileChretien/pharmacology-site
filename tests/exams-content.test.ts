// Integrity of the exam simulators on disk: shape, curriculum, lessons, sources, ids.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { collectIds, loadCurriculum, unknownRefs } from '../src/lib/curriculum';
import { FORMATS, paperRules } from '../src/lib/exam-formats';
import { examScore, type ExamItem } from '../src/lib/mock-exam';
import { EXAM_FORMATS, examItemSchema, examSchema } from '../src/lib/mock-exam-schema';
import type { Response } from '../src/lib/quiz';

const EXAMS_DIR = join(process.cwd(), 'content', 'exams');
const LESSONS_DIR = join(process.cwd(), 'content', 'lessons');
const curriculum = loadCurriculum();
const ids = collectIds(curriculum);
const tracks = new Set(curriculum.tracks.map((t) => t.id));

function lessonSources(slug: string): Set<string> {
  const file = join(LESSONS_DIR, slug, 'index.mdx');
  if (!existsSync(file)) return new Set();
  const data = parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))![1]!) as {
    sources: { id: string }[];
  };
  return new Set(data.sources.map((s) => s.id));
}

const files = readdirSync(EXAMS_DIR).filter((f) => f.endsWith('.yaml'));

/** The answer the correction itself gives. */
function bestAnswer(item: ExamItem): Response {
  if (item.type === 'redaction') return { selected: item.criteria!.map((_, i) => i) };
  if (item.options) return { selected: item.options.flatMap((o, i) => (o.correct ? [i] : [])) };
  return { text: item.answer };
}

describe('exam files', () => {
  it('has a label and rules for every format', () => {
    for (const format of EXAM_FORMATS) expect(FORMATS[format].rules.length).toBeGreaterThan(0);
  });

  it('says so when a validated answer is locked', () => {
    for (const format of EXAM_FORMATS) {
      const rules = FORMATS[format].rules.join(' ');
      expect(/ne se change plus/.test(rules), format).toBe(FORMATS[format].progressive);
    }
  });

  it('counts incomplete answers for short answers only', () => {
    const calcul = { type: 'calcul' as const, partial: ['14'] };
    const rules = paperRules('lecture-critique', [{ type: 'qroc' }, calcul]).join(' ');
    expect(rules).toMatch(/Réponse courte : tout ou rien/);
    expect(rules).not.toMatch(/peut valoir la moitié/);

    const written = { id: 'q', stem: 'Question ?', explanation: 'Parce que.', answer: '15' };
    expect(examItemSchema.safeParse({ ...written, ...calcul }).error?.message).toMatch(/only a short answer/);
    expect(examItemSchema.safeParse({ ...written, type: 'calcul' }).success).toBe(true);
    expect(examItemSchema.safeParse({ ...written, type: 'qroc', answer: 'placebo', partial: ['leurre'] }).success).toBe(
      true,
    );
  });

  it('keeps what only the player knows out of the closed role sheet', () => {
    const source = readFileSync(join(process.cwd(), 'src', 'components', 'MockExam.astro'), 'utf8');
    const [, opening, summary, body] =
      /<details class="role"([^>]*)>\s*<summary>([^<]*)<\/summary>([\s\S]*?)<\/details>/.exec(source)!;
    expect(opening, 'the sheet starts closed').toBe('');
    expect(summary).not.toContain('{');
    expect(body).toContain('exam.role.who');
    // Outside the sheet, the page may only ask whether there is a role, and never use the exam or its bundle whole.
    const page = readFileSync(join(process.cwd(), 'src', 'pages', 'examens', '[slug].astro'), 'utf8');
    for (const text of [source.replace(/<details class="role"[\s\S]*?<\/details>/, ''), page]) {
      const rest = text
        .replace(/^\s*\/\/.*$/gm, '')
        .replace('const { exam, sources, lessons } = Astro.props.bundle;', '')
        .replace('const { exam, problems } = bundle;', '')
        .replace('exam.role && (', '')
        .replace('<MockExam bundle={bundle} />', '')
        .replace('const { bundle } = Astro.props;', '')
        .replace(/^export async function getStaticPaths[\s\S]*?^}/m, '')
        .replace('bundle: ExamBundle;', '')
        .replace(/\brole="[^"]*"/g, '');
      expect(rest).not.toMatch(/\brole\b/);
      expect(rest).not.toMatch(/(?<![-\w])exam\b(?![.-])/);
      expect(rest).not.toMatch(/\bbundle\b|Astro\.props/);
    }
  });

  describe.each(files)('%s', (file) => {
    const exam = examSchema.parse(parse(readFileSync(join(EXAMS_DIR, file), 'utf8')));
    const items = exam.steps.flatMap((s) => s.items);

    it('explains the marking of the questions it holds, and of no other', () => {
      const rules = paperRules(exam.format, items).join(' ');
      const has = (...types: string[]): boolean => items.some((item) => types.includes(item.type));
      expect(/Une seule réponse possible/.test(rules)).toBe(has('qru'));
      expect(/Plusieurs réponses/.test(rules)).toBe(has('qrm'));
      expect(/Nombre de réponses annoncé/.test(rules)).toBe(has('qrp', 'qrp-longue', 'zone'));
      expect(/Réponse numérique/.test(rules)).toBe(has('calcul'));
      expect(/Réponse courte/.test(rules)).toBe(has('qroc'));
      expect(/peut valoir la moitié/.test(rules)).toBe(items.some((item) => (item.partial ?? []).length > 0));
      expect(/indispensables ou inacceptables/.test(rules)).toBe(
        items.some((item) => item.options?.some((option) => option.mark)),
      );
      expect(/otation (des|qu'aux) EDN\./.test(rules)).toBe(
        items.some((item) => item.options !== undefined || (item.partial ?? []).length > 0),
      );
      const half = items.some((item) => (item.partial ?? []).length > 0);
      expect(/Réponse courte : tout ou rien/.test(rules)).toBe(has('qroc') && !half);
      // These two rules are not the EDN's: never in the paragraph that quotes them.
      const own = /numérique|Réponse courte : tout ou rien/;
      expect(paperRules(exam.format, items).filter((rule) => own.test(rule) && /EDN/.test(rule))).toEqual([]);
    });

    it('points to known tracks, programme entries and lessons', () => {
      expect(exam.tracks.filter((t) => t !== 'all' && !tracks.has(t))).toEqual([]);
      expect(unknownRefs(exam.curriculum, ids)).toEqual([]);
      expect(exam.lessons.filter((slug) => !existsSync(join(LESSONS_DIR, slug)))).toEqual([]);
    });

    it('cites, for every question, a source of a lesson the reader is sent back to', () => {
      for (const item of items) {
        expect(item.sources.length, item.id).toBeGreaterThan(0);
        for (const ref of item.sources) {
          const [slug, id] = ref.split('#') as [string, string];
          expect(lessonSources(slug).has(id), `${item.id} cites ${ref}`).toBe(true);
          expect(exam.lessons, `${item.id} cites ${slug}`).toContain(slug);
        }
      }
    });

    it('has unique question ids and gives full marks to its own correction', () => {
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
      const responses = new Map(items.map((i) => [i.id, bestAnswer(i as ExamItem)]));
      expect(examScore(items as ExamItem[], responses).outOf20).toBe(20);
    });

    it('holds no Markdown emphasis, which the page would show as signs', () => {
      expect(JSON.stringify(exam)).not.toMatch(/\*\*|__|\]\(/);
    });
  });
});
