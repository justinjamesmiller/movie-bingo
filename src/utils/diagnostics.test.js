import { beforeEach, describe, expect, it } from 'vitest';
import { describeDiagnostics, MAX_DETAILS_LENGTH, recordDiagnostic } from './diagnostics.js';

describe('problem report diagnostics', () => {
  beforeEach(() => sessionStorage.clear());

  it('ignores malformed saved events without breaking the preview or later recording', () => {
    sessionStorage.setItem(
      'movie-bingo-diagnostics',
      JSON.stringify([
        null,
        false,
        {},
        { at: 1, label: 'Bad' },
        { at: '2026-12-30T12:00:00.000Z', label: 'Connected' },
      ]),
    );
    expect(describeDiagnostics({})).toContain('12:00:00 Connected');
    recordDiagnostic('Disconnected');
    expect(describeDiagnostics({})).toContain('Disconnected');
  });

  it('skips immediate repeats and keeps the newest events within the report limit', () => {
    recordDiagnostic('Disconnected');
    recordDiagnostic('Disconnected');
    expect(describeDiagnostics({}).match(/Disconnected/g)).toHaveLength(1);

    for (let index = 0; index < 40; index++) recordDiagnostic(`Error ${index} ${'x'.repeat(150)}`);
    const details = describeDiagnostics({});
    expect(details.length).toBeLessThanOrEqual(MAX_DETAILS_LENGTH);
    expect(details).toContain('Error 39 ');
    expect(details).not.toContain('Disconnected');
  });
});
