import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRecapData, shareRecap } from './recapImage.js';

const players = [
  { id: 'a', name: 'Ann', marked: [0] },
  { id: 'b', name: 'Bo', marked: [0, 1] },
];

describe('recap image', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete navigator.share;
    delete navigator.canShare;
  });

  it('ranks players by bingos, then marks', () => {
    const data = buildRecapData({ players, bingoCounts: { a: 1, b: 0 } });
    expect(data.standings.map((entry) => entry.name)).toEqual(['👤 Ann', '👤 Bo']);
    expect(buildRecapData({ players }).standings[0].name).toBe('👤 Bo');
  });

  it('shares the image where files can be shared and downloads it otherwise', async () => {
    const context = { fillRect: vi.fn(), fillText: vi.fn(), measureText: (text) => ({ width: text.length * 10 }) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    HTMLCanvasElement.prototype.toBlob = function toBlob(resolve) {
      resolve(new Blob(['png']));
    };
    URL.createObjectURL = vi.fn(() => 'blob:recap');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const data = buildRecapData({ players, movie: { title: 'Scream' } });
    const board = { board: Array.from({ length: 25 }, () => 'A very long trope description here'), marked: [0] };

    expect(await shareRecap(data, board)).toBe('downloaded');
    expect(click).toHaveBeenCalled();
    expect(context.fillText).toHaveBeenCalledWith('Scream', expect.any(Number), expect.any(Number));

    navigator.canShare = () => true;
    navigator.share = vi.fn(async () => {});
    expect(await shareRecap(data, board)).toBe('shared');
    expect(click).toHaveBeenCalledTimes(1);
  });
});
