// Standard 5x5 bingo lines: 5 rows, 5 columns, 2 diagonals.
const LINES = [];
for (let r = 0; r < 5; r++) LINES.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
for (let c = 0; c < 5; c++) LINES.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
LINES.push([0, 6, 12, 18, 24]);
LINES.push([4, 8, 12, 16, 20]);

const PATTERN_SHAPES = {
  lines: LINES,
  corners: [[0, 4, 20, 24]],
  x: [[0, 4, 6, 8, 12, 16, 18, 20, 24]],
  blackout: [Array.from({ length: 25 }, (_, index) => index)],
};

export const WIN_PATTERN_OPTIONS = [
  { id: 'lines', label: 'Lines (rows, columns, diagonals)', short: 'Lines' },
  { id: 'corners', label: 'Four corners', short: 'Four corners' },
  { id: 'x', label: 'X (both diagonals)', short: 'X' },
  { id: 'blackout', label: 'Blackout (every space)', short: 'Blackout' },
];

export function sanitizeWinPatterns(patterns) {
  const selected = WIN_PATTERN_OPTIONS.map((option) => option.id).filter(
    (id) => Array.isArray(patterns) && patterns.includes(id),
  );
  return selected.length ? selected : ['lines'];
}

function shapesFor(patterns) {
  return sanitizeWinPatterns(patterns).flatMap((id) => PATTERN_SHAPES[id]);
}

export function getCompletedLines(marked, patterns) {
  const markedSet = new Set(marked);
  return shapesFor(patterns).filter((line) => line.every((i) => markedSet.has(i)));
}

export function getCompletedLineCells(marked, patterns) {
  const cells = new Set();
  for (const line of getCompletedLines(marked, patterns)) {
    for (const i of line) cells.add(i);
  }
  return cells;
}

export function getAlmostCompletedLines(marked, patterns) {
  const markedSet = new Set(marked);
  return shapesFor(patterns).filter((line) => line.filter((i) => markedSet.has(i)).length === line.length - 1);
}
