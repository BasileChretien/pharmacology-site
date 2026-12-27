// Writes a lesson's practice questions as a Moodle XML question bank.
// Format: https://docs.moodle.org/500/en/Moodle_XML_format. The sub-category path, the
// grade steps and the tolerance element are not described there; they follow Moodle's
// own exports and have not been tested against a live Moodle yet.
import type { LessonCredit } from './about';
import type { Question } from './schemas';
import { writtenForms } from './short-answer';

export interface ExportSource {
  id: string;
  title: string;
  url?: string;
}

export interface ExportLesson {
  slug: string;
  title: string;
  /** True while the lesson has not passed the publish gate. */
  draft: boolean;
  sources: ExportSource[];
  credit: LessonCredit;
}

const ROOT_CATEGORY = '$course$/top/Pharmacologie';
const DEFAULT_PENALTY = '0.3333333';
/** Grade steps Moodle accepts for a share of full credit: index n is 100 / n. */
const GRADE_STEPS = [
  '',
  '100',
  '50',
  '33.33333',
  '25',
  '20',
  '16.66667',
  '14.28571',
  '12.5',
  '11.11111',
  '10',
];

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** HTML wrapped in CDATA. The HTML is already escaped, so it holds no "]]>". */
function cdata(html: string): string {
  return `<![CDATA[${html}]]>`;
}

function paragraph(text: string): string {
  return `<p>${escapeXml(text)}</p>`;
}

function link(url: string | null | undefined, text: string): string {
  return url ? `<a href="${escapeXml(url).replace(/"/g, '&quot;')}">${escapeXml(text)}</a>` : escapeXml(text);
}

/** Repeated in every question: a teacher may pick, move or pass on a single one. */
function creditHtml({ title, credit }: ExportLesson): string {
  const licence = credit.licence ? `, sous licence ${link(credit.licence.url, credit.licence.name)}` : '';
  return `<p>Question tirée de la leçon « ${link(credit.url, title)} », de ${escapeXml(credit.author)}${licence}.</p>`;
}

function feedbackHtml(question: Question, lesson: ExportLesson): string {
  const cited = lesson.sources.filter((s) => question.sources.includes(s.id));
  const items = cited.map((s) => `<li>${link(s.url, s.title)}</li>`);
  const draft = lesson.draft ? paragraph('Brouillon non relu : ne pas utiliser en évaluation.') : '';
  const sources = items.length > 0 ? `<p>Sources :</p><ul>${items.join('')}</ul>` : '';
  return `${draft}${paragraph(question.explanation)}${sources}${creditHtml(lesson)}`;
}

function answer(fraction: string, text: string, extra = ''): string {
  return `    <answer fraction="${fraction}" format="plain_text">
      <text>${escapeXml(text)}</text>${extra}
    </answer>`;
}

function choiceAnswers(question: Question): string {
  const options = question.options ?? [];
  const correct = options.filter((o) => o.correct).length;
  const share = GRADE_STEPS[correct];
  if (!share) {
    throw new Error(`${question.id}: Moodle has no grade step for ${correct} correct options.`);
  }
  const wrong = question.type === 'qrm' ? `-${share}` : '0';
  return options.map((o) => answer(o.correct ? share : wrong, o.text)).join('\n');
}

function numericalAnswer(question: Question): string {
  const raw = (question.answer ?? '').trim().replace(',', '.');
  if (raw === '' || !Number.isFinite(Number(raw))) {
    throw new Error(`${question.id}: the answer "${question.answer}" is not a number.`);
  }
  const decimals = raw.includes('.') ? raw.length - raw.indexOf('.') - 1 : 0;
  const tolerance = decimals === 0 ? '0' : (0.5 * 10 ** -decimals).toFixed(decimals + 1);
  return answer('100', raw, `\n      <tolerance>${tolerance}</tolerance>`);
}

const MOODLE_TYPE: Record<Question['type'], string> = {
  qru: 'multichoice',
  qrm: 'multichoice',
  calcul: 'numerical',
  qroc: 'shortanswer',
};

function body(question: Question): string {
  switch (question.type) {
    case 'qru':
    case 'qrm':
      return `    <single>${question.type === 'qru'}</single>
    <shuffleanswers>1</shuffleanswers>
    <answernumbering>abc</answernumbering>
${choiceAnswers(question)}`;
    case 'calcul':
      return numericalAnswer(question);
    case 'qroc':
      return `    <usecase>0</usecase>
${writtenForms(question.answer ?? '').map((text) => answer('100', text)).join('\n')}`;
  }
}

function questionXml(question: Question, lesson: ExportLesson): string {
  const tags = [...question.tracks, ...(lesson.draft ? ['brouillon'] : [])]
    .map((tag) => `<tag><text>${escapeXml(tag)}</text></tag>`)
    .join('');
  return `  <question type="${MOODLE_TYPE[question.type]}">
    <name>
      <text>${escapeXml(`${lesson.slug} · ${question.id}`)}</text>
    </name>
    <questiontext format="html">
      <text>${cdata(paragraph(question.stem))}</text>
    </questiontext>
    <generalfeedback format="html">
      <text>${cdata(feedbackHtml(question, lesson))}</text>
    </generalfeedback>
    <defaultgrade>1</defaultgrade>
    <penalty>${DEFAULT_PENALTY}</penalty>
    <hidden>0</hidden>
${body(question)}
    <tags>${tags}</tags>
  </question>`;
}

export function toMoodleXml(lesson: ExportLesson, questions: readonly Question[]): string {
  // Moodle reads "/" as a level separator; "//" stands for a literal slash.
  const title = `${lesson.draft ? 'BROUILLON - ' : ''}${lesson.title}`.replace(/\//g, '//');
  const category = `  <question type="category">
    <category>
      <text>${escapeXml(`${ROOT_CATEGORY}/${title}`)}</text>
    </category>
  </question>`;
  const parts = [category, ...questions.map((q) => questionXml(q, lesson))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n${parts.join('\n')}\n</quiz>\n`;
}
