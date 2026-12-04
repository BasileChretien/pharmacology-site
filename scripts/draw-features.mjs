// Draws docs/features.svg from docs/features.yaml: one column per stage,
// one box per feature, coloured by status. Run with: npm run features
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const COLUMN_WIDTH = 210;
const BOX_HEIGHT = 44;
const GAP = 12;
const MARGIN = 20;
const HEADER = 70;
const LEGEND = 40;
const STATUS = {
  works: { fill: '#e3f1ef', stroke: '#0b6e69', label: 'works' },
  partial: { fill: '#fbefd9', stroke: '#8a4b00', label: 'partial' },
  planned: { fill: '#ffffff', stroke: '#9aa3a8', label: 'planned' },
};

/** @param {string} text */
function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * @param {Array<{ id: string, stage: string, status: keyof typeof STATUS }>} features
 * @returns {string} the SVG document
 */
export function drawFeatures(features) {
  const stages = [...new Set(features.map((f) => f.stage))];
  const rows = Math.max(...stages.map((s) => features.filter((f) => f.stage === s).length));
  const width = MARGIN * 2 + stages.length * COLUMN_WIDTH;
  const height = HEADER + rows * (BOX_HEIGHT + GAP) + LEGEND + MARGIN;
  const font = 'font-family="system-ui, sans-serif"';

  const columns = stages.flatMap((stage, col) => {
    const x = MARGIN + col * COLUMN_WIDTH;
    const title = `<text x="${x + 4}" y="${HEADER - 14}" ${font} font-size="14" font-weight="700" fill="#1d2327">${escapeXml(stage)}</text>`;
    const boxes = features
      .filter((f) => f.stage === stage)
      .map((f, row) => {
        const y = HEADER + row * (BOX_HEIGHT + GAP);
        const style = STATUS[f.status];
        return [
          `<rect x="${x}" y="${y}" width="${COLUMN_WIDTH - GAP}" height="${BOX_HEIGHT}" rx="6" fill="${style.fill}" stroke="${style.stroke}"/>`,
          `<text x="${x + 10}" y="${y + 27}" ${font} font-size="13" fill="#1d2327">${escapeXml(f.id)}</text>`,
        ].join('\n');
      });
    return [title, ...boxes];
  });

  const legendY = height - MARGIN - 16;
  const legend = Object.values(STATUS).flatMap((style, i) => {
    const x = MARGIN + i * 110;
    return [
      `<rect x="${x}" y="${legendY}" width="16" height="16" rx="3" fill="${style.fill}" stroke="${style.stroke}"/>`,
      `<text x="${x + 22}" y="${legendY + 13}" ${font} font-size="12" fill="#5d676d">${style.label}</text>`,
    ];
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Feature map">`,
    `<rect width="${width}" height="${height}" fill="#fbfaf7"/>`,
    `<text x="${MARGIN}" y="28" ${font} font-size="16" font-weight="700" fill="#1d2327">Feature map</text>`,
    ...columns,
    ...legend,
    '</svg>',
    '',
  ].join('\n');
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const docs = join(here, '..', 'docs');
  const { features } = parse(readFileSync(join(docs, 'features.yaml'), 'utf8'));
  writeFileSync(join(docs, 'features.svg'), drawFeatures(features), 'utf8');
}
