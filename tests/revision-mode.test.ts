// @vitest-environment happy-dom
// The mode of the review page when it opens: the saved one, unless a link asks for one lesson.
import { beforeEach, describe, expect, it } from 'vitest';
import { mountRevision } from '../src/lib/revision-dom';

const PAGE = `<div id="revision" data-base="/">
  <script type="application/json" id="deck">[]</script>
  <select name="lecon"><option value="">Toutes les leçons</option><option value="l1">Leçon 1</option></select>
  <select name="mode"><option value="guided">Guidé</option><option value="free">Libre</option><option value="exam">Partiel</option></select>
</div>`;

function open(search: string, chosen = ''): { mode: string; lesson: string } {
  window.history.replaceState(null, '', `/revision/${search}`);
  document.body.innerHTML = PAGE.replace(`value="${chosen}"`, `value="${chosen}" selected`);
  const root = document.querySelector<HTMLElement>('#revision')!;
  mountRevision(root);
  const value = (name: string): string => root.querySelector<HTMLSelectElement>(`[name="${name}"]`)!.value;
  return { mode: value('mode'), lesson: value('lecon') };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('mode-revision', 'exam');
});

describe('the mode of the review page when it opens', () => {
  it('stays on the exam from one visit to the next', () => {
    expect(open('')).toEqual({ mode: 'exam', lesson: '' });
    expect(open('?lecon=')).toEqual({ mode: 'exam', lesson: '' });
    expect(open('?lecon=inconnue')).toEqual({ mode: 'exam', lesson: '' });
  });

  it('opens on every lesson, even where the browser puts back the last choice', () => {
    localStorage.setItem('mode-revision', 'guided');
    expect(open('', 'l1')).toEqual({ mode: 'guided', lesson: '' });
  });

  it('gives way to the lesson a link asks for, and stays saved', () => {
    expect(open('?lecon=l1')).toEqual({ mode: 'guided', lesson: 'l1' });
    expect(localStorage.getItem('mode-revision')).toBe('exam');
  });
});
