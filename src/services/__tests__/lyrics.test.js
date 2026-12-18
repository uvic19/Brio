import { describe, expect, it } from 'vitest';
import { findActiveLyricIndex, parseLrc } from '../lyrics';

describe('parseLrc', () => {
  it('parses and sorts timestamps with centisecond and millisecond precision', () => {
    expect(parseLrc('[ar:Artist]\n[00:02.4]Second\n[00:01.25]First')).toEqual([
      { timeMs: 1250, text: 'First' },
      { timeMs: 2400, text: 'Second' },
    ]);
  });

  it('expands multiple timestamps on a line and ignores metadata and blank lines', () => {
    expect(parseLrc('[ti:Song]\n[00:05.00][00:03.00]Repeated\n[00:06.00]')).toEqual([
      { timeMs: 3000, text: 'Repeated' },
      { timeMs: 5000, text: 'Repeated' },
    ]);
  });
});

describe('findActiveLyricIndex', () => {
  const lines = [
    { timeMs: 1000, text: 'One' },
    { timeMs: 3000, text: 'Two' },
    { timeMs: 5000, text: 'Three' },
  ];

  it('returns the last line at or before the requested playback time', () => {
    expect(findActiveLyricIndex(lines, 2999)).toBe(0);
    expect(findActiveLyricIndex(lines, 3000)).toBe(1);
    expect(findActiveLyricIndex(lines, 9000)).toBe(2);
  });

  it('returns -1 before the first timestamp and for empty lyrics', () => {
    expect(findActiveLyricIndex(lines, 0)).toBe(-1);
    expect(findActiveLyricIndex([], 500)).toBe(-1);
  });
});
