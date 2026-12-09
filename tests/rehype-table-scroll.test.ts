import { describe, expect, it } from 'vitest';
import rehypeTableScroll from '../src/lib/rehype-table-scroll.mjs';

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

const text = (value: string): Node => ({ type: 'text', value });
const el = (tagName: string, children: Node[] = []): Node => ({
  type: 'element',
  tagName,
  properties: {},
  children,
});
const table = (): Node =>
  el('table', [el('thead', [el('tr', [el('th', [text('A')]), el('th', [text('B')])])]), el('tbody', [el('tr', [el('td')])])]);

describe('rehypeTableScroll', () => {
  it('puts a table in a named box that takes keyboard focus', () => {
    const tree: Node = { type: 'root', children: [el('p'), table()] };
    rehypeTableScroll()(tree);
    const box = tree.children![1]!;
    expect(box.tagName).toBe('div');
    expect(box.properties).toMatchObject({ role: 'group', tabIndex: 0, ariaLabel: 'Tableau 1' });
    expect(box.children![0]!.tagName).toBe('table');
  });

  it('marks the header cells as column headers', () => {
    const tree: Node = { type: 'root', children: [table()] };
    rehypeTableScroll()(tree);
    const cells = tree.children![0]!.children![0]!.children![0]!.children![0]!.children!;
    expect(cells.map((c) => c.properties?.scope)).toEqual(['col', 'col']);
  });

  it('reaches a table inside a lesson component and numbers the tables', () => {
    const tree: Node = {
      type: 'root',
      children: [table(), { type: 'mdxJsxFlowElement', children: [table()] }],
    };
    rehypeTableScroll()(tree);
    const inner = tree.children![1]!.children![0]!;
    expect(inner.properties?.ariaLabel).toBe('Tableau 2');
  });

  it('turns an empty corner header into a plain cell', () => {
    const tree: Node = {
      type: 'root',
      children: [el('table', [el('thead', [el('tr', [el('th'), el('th', [text('B')])])])])],
    };
    rehypeTableScroll()(tree);
    const cells = tree.children![0]!.children![0]!.children![0]!.children![0]!.children!;
    expect(cells.map((c) => c.tagName)).toEqual(['td', 'th']);
  });

  it('names a displayed formula and lets it take focus', () => {
    const formula: Node = { ...el('span'), properties: { className: ['katex-display'] } };
    const tree: Node = { type: 'root', children: [el('p', [formula])] };
    rehypeTableScroll()(tree);
    expect(formula.properties).toMatchObject({ role: 'group', tabIndex: 0, ariaLabel: 'Formule 1' });
  });

  it('keeps a header cell that holds only an image', () => {
    const tree: Node = {
      type: 'root',
      children: [el('table', [el('thead', [el('tr', [el('th', [el('img')]), el('th', [text('B')])])])])],
    };
    rehypeTableScroll()(tree);
    const cells = tree.children![0]!.children![0]!.children![0]!.children![0]!.children!;
    expect(cells.map((c) => c.tagName)).toEqual(['th', 'th']);
    expect(cells[0]!.properties?.scope).toBe('col');
  });

  it('names a displayed formula that sits in a table cell', () => {
    const formula: Node = { ...el('span'), properties: { className: ['katex-display'] } };
    const tree: Node = {
      type: 'root',
      children: [el('table', [el('tbody', [el('tr', [el('td', [formula])])])])],
    };
    rehypeTableScroll()(tree);
    expect(formula.properties).toMatchObject({ role: 'group', tabIndex: 0, ariaLabel: 'Formule 1' });
  });

  it('still takes a header cell holding only a comment as empty', () => {
    const tree: Node = {
      type: 'root',
      children: [
        el('table', [el('thead', [el('tr', [el('th', [{ type: 'comment', value: 'coin' }])])])]),
      ],
    };
    rehypeTableScroll()(tree);
    const cell = tree.children![0]!.children![0]!.children![0]!.children![0]!.children![0]!;
    expect(cell.tagName).toBe('td');
  });
});
