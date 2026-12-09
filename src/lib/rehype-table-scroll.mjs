// Makes the wide parts of a lesson (tables, displayed formulas) usable on a narrow screen
// and by a screen reader:
// - a table sits in a box that scrolls sideways; the box takes keyboard focus and has a
//   name, so the hidden columns can be reached without a mouse (WCAG 2.1.1);
// - each header cell of the first row says that it heads a column (RGAA 5.7), and an empty
//   one (the corner of a table that also has row labels) becomes a plain cell;
// - a displayed formula, which scrolls sideways when it is wider than the screen, takes
//   focus and has a name in the same way.
// Runs after rehype-katex.

/** @typedef {{ type: string, tagName?: string, value?: string, properties?: Record<string, unknown>, children?: Node[] }} Node */

/** @param {Node} node @returns {string} */
function textOf(node) {
  return node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('');
}

/** A cell with no text and no element in it, such as an image, heads nothing. @param {Node} cell */
function isEmpty(cell) {
  return textOf(cell).trim() === '' && !(cell.children ?? []).some((c) => c.type === 'element');
}

/** @param {Node} node @param {(cell: Node) => void} visit */
function eachHeaderCell(node, visit) {
  for (const child of node.children ?? []) {
    if (child.type === 'element' && child.tagName === 'th') visit(child);
    else eachHeaderCell(child, visit);
  }
}

/** @param {Node} node */
function isDisplayedFormula(node) {
  const classes = node.properties?.className;
  return Array.isArray(classes) && classes.includes('katex-display');
}

/** @returns {(tree: Node) => void} */
export default function rehypeTableScroll() {
  return (tree) => {
    let tables = 0;
    let formulas = 0;
    /** @param {Node} node */
    const walk = (node) => {
      if (!node.children) return;
      // Lesson parts written as components (<Bloc>) are other node types: go through them too.
      node.children = node.children.map((child) => {
        if (child.type === 'element' && isDisplayedFormula(child)) {
          formulas += 1;
          child.properties = {
            ...child.properties,
            role: 'group',
            tabIndex: 0,
            ariaLabel: `Formule ${formulas}`,
          };
          return child;
        }
        if (child.type !== 'element' || child.tagName !== 'table') {
          walk(child);
          return child;
        }
        for (const part of child.children ?? []) {
          if (part.type === 'element' && part.tagName === 'thead') {
            eachHeaderCell(part, (cell) => {
              if (isEmpty(cell)) cell.tagName = 'td';
              else cell.properties = { scope: 'col', ...cell.properties };
            });
          }
        }
        tables += 1;
        // A formula or a table inside a cell gets the same treatment.
        walk(child);
        return {
          type: 'element',
          tagName: 'div',
          properties: {
            className: ['table-scroll'],
            role: 'group',
            tabIndex: 0,
            ariaLabel: `Tableau ${tables}`,
          },
          children: [child],
        };
      });
    };
    walk(tree);
  };
}
