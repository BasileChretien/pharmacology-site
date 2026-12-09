// Makes each table of a lesson usable on a narrow screen and by a screen reader:
// - the table sits in a box that scrolls sideways; the box takes keyboard focus and has a
//   name, so the hidden columns can be reached without a mouse (WCAG 2.1.1);
// - each header cell of the first row says that it heads a column (RGAA 5.7).

/** @typedef {{ type: string, tagName?: string, name?: string, properties?: Record<string, unknown>, children?: Node[] }} Node */

/** @param {Node} node @param {(cell: Node) => void} visit */
function eachHeaderCell(node, visit) {
  for (const child of node.children ?? []) {
    if (child.type === 'element' && child.tagName === 'th') visit(child);
    else eachHeaderCell(child, visit);
  }
}

/** @returns {(tree: Node) => void} */
export default function rehypeTableScroll() {
  return (tree) => {
    let count = 0;
    /** @param {Node} node */
    const walk = (node) => {
      if (!node.children) return;
      // Lesson parts written as components (<Bloc>) are other node types: go through them too.
      node.children = node.children.map((child) => {
        if (child.type !== 'element' || child.tagName !== 'table') {
          walk(child);
          return child;
        }
        for (const part of child.children ?? []) {
          if (part.type === 'element' && part.tagName === 'thead') {
            eachHeaderCell(part, (cell) => {
              cell.properties = { scope: 'col', ...cell.properties };
            });
          }
        }
        count += 1;
        return {
          type: 'element',
          tagName: 'div',
          properties: {
            className: ['table-scroll'],
            role: 'group',
            tabIndex: 0,
            ariaLabel: `Tableau ${count}`,
          },
          children: [child],
        };
      });
    };
    walk(tree);
  };
}
