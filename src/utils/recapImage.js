import { formatPlayerName } from './playerName.js';

const WIDTH = 1080;
const MARGIN = 60;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function buildRecapData({ movie, players, bingoCounts = {}, teamStandings = [], latestAwards = {} }) {
  const standings = players
    .map((player) => ({
      name: formatPlayerName(player),
      bingos: bingoCounts[player.id] || 0,
      marked: player.marked.length,
    }))
    .sort((left, right) => right.bingos - left.bingos || right.marked - left.marked);
  const awards = players.flatMap((player) =>
    [latestAwards[player.id]?.superlative, latestAwards[player.id]?.badge]
      .filter(Boolean)
      .map((award) => `${award.kind === 'badge' ? '🏅' : '✦'} ${award.name} — ${formatPlayerName(player)}`),
  );
  return {
    title: movie?.title || 'Movie/TV Trope Bingo',
    teams: [...teamStandings]
      .sort((left, right) => right.bingos - left.bingos)
      .map((entry) => ({ name: `${entry.emoji} ${entry.name}`, bingos: entry.bingos })),
    standings: standings.slice(0, 10),
    awards: awards.slice(0, 8),
  };
}

function fit(context, text, width) {
  if (context.measureText(text).width <= width) return text;
  let trimmed = text;
  while (trimmed.length > 1 && context.measureText(`${trimmed}…`).width > width) trimmed = trimmed.slice(0, -1);
  return `${trimmed}…`;
}

function wrap(context, text, width, maxLines) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(' '));
  return lines.map((entry) => fit(context, entry, width));
}

function drawBoard(context, { board, marked }, top) {
  const gap = 8;
  const size = (WIDTH - MARGIN * 2 - gap * 4) / 5;
  context.textAlign = 'center';
  context.font = `22px ${FONT}`;
  board.forEach((text, index) => {
    const x = MARGIN + (index % 5) * (size + gap);
    const y = top + Math.floor(index / 5) * (size + gap);
    const isMarked = marked.includes(index);
    context.fillStyle = isMarked ? '#c0394a' : '#2a2220';
    context.fillRect(x, y, size, size);
    context.fillStyle = '#ffffff';
    const lines = wrap(context, text, size - 16, 5);
    lines.forEach((line, position) => {
      context.fillText(line, x + size / 2, y + size / 2 + (position - (lines.length - 1) / 2) * 26);
    });
  });
  return top + 5 * size + 4 * gap;
}

function drawRecap(canvas, data, myBoard) {
  const rows = data.teams.length + data.standings.length + data.awards.length;
  canvas.width = WIDTH;
  canvas.height = 290 + rows * 52 + (myBoard ? 1060 : 0);
  const context = canvas.getContext('2d');
  context.fillStyle = '#14100f';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  let y = 80;

  function write(text, font, color, spacing = 52) {
    context.font = font;
    context.fillStyle = color;
    context.fillText(fit(context, text, WIDTH - MARGIN * 2), MARGIN, y);
    y += spacing;
  }

  write('🎬 Trope Bingo — Recap', `bold 40px ${FONT}`, '#d94d5f', 64);
  write(data.title, `bold 52px ${FONT}`, '#eee6e2', 80);
  const bingos = (count) => `${count} bingo${count === 1 ? '' : 's'}`;
  for (const team of data.teams) write(`${team.name} — ${bingos(team.bingos)}`, `bold 34px ${FONT}`, '#eee6e2');
  data.standings.forEach((player, index) => {
    write(
      `${index + 1}. ${player.name} — ${bingos(player.bingos)}, ${player.marked} marked`,
      `32px ${FONT}`,
      '#eee6e2',
    );
  });
  if (data.awards.length) {
    y += 20;
    for (const award of data.awards) write(award, `28px ${FONT}`, '#c9bdb8');
  }
  if (myBoard) {
    y += 30;
    write('My board', `bold 34px ${FONT}`, '#d94d5f');
    drawBoard(context, myBoard, y);
  }
  return canvas;
}

export async function shareRecap(data, myBoard) {
  const canvas = drawRecap(document.createElement('canvas'), data, myBoard);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the recap image.');
  const file = new File([blob], 'trope-bingo-recap.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${data.title} — Trope Bingo` });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
