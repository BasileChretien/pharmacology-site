import { describe, expect, it } from 'vitest';
import rehypeTableScroll from '../src/lib/rehype-table-scroll.mjs';

type Node = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

const el = (tagName: string, children: Node[] = []): Node => ({
  type: 'element',
  tagName,
  properties: {},
  children,
});
const table = (): Node =>
  el('table', [el('thead', [el('tr', [el('th'), el('th')])]), el('tbody', [el('tr', [el('td')])])]);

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
});
