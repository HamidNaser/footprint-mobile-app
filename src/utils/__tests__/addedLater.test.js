/**
 * 046 T022: a piece's "Added later" mark. The server's verdict wins for a piece it has seen; a
 * piece not yet synced is judged by the same rule (Hub boundary cases): marked when written more
 * than 2 calendar days after the memory's LAST possible day.
 */
import { pieceIsAddedLater, anyPieceAddedLater } from '../addedLater';

const memory = (date, datePrecision = 'day') => ({ date, datePrecision });

describe('pieceIsAddedLater', () => {
  it('trusts the server flag when the piece has been synced', () => {
    expect(pieceIsAddedLater({ addedLater: true, writtenOn: '2020-01-01' }, memory('2020-01-01'))).toBe(true);
    expect(pieceIsAddedLater({ addedLater: false, writtenOn: '2021-01-01' }, memory('2020-01-01'))).toBe(false);
  });

  it('judges an unsynced piece by the rule: day +2 is not marked, +3 is', () => {
    expect(pieceIsAddedLater({ writtenOn: '2020-03-12' }, memory('2020-03-10'))).toBe(false);
    expect(pieceIsAddedLater({ writtenOn: '2020-03-13' }, memory('2020-03-10'))).toBe(true);
    expect(pieceIsAddedLater({ writtenOn: '2020-03-10' }, memory('2020-03-10'))).toBe(false);
  });

  it('compares a month-precision memory from its last day, leap February included', () => {
    expect(pieceIsAddedLater({ writtenOn: '2020-03-02' }, memory('2020-02-01', 'month'))).toBe(false); // 29 Feb + 2
    expect(pieceIsAddedLater({ writtenOn: '2020-03-03' }, memory('2020-02-01', 'month'))).toBe(true);
    expect(pieceIsAddedLater({ writtenOn: '2021-03-02' }, memory('2021-02-01', 'month'))).toBe(false); // 28 Feb + 2
  });

  it('compares a year-precision memory from 31 December', () => {
    expect(pieceIsAddedLater({ writtenOn: '2021-01-02' }, memory('2020-01-01', 'year'))).toBe(false);
    expect(pieceIsAddedLater({ writtenOn: '2021-01-03' }, memory('2020-01-01', 'year'))).toBe(true);
  });

  it('is false when nothing is known', () => {
    expect(pieceIsAddedLater({}, memory('2020-01-01'))).toBe(false);
    expect(pieceIsAddedLater({ writtenOn: null }, memory('2020-01-01'))).toBe(false);
    expect(pieceIsAddedLater({ writtenOn: '2025-01-01' }, memory(null))).toBe(false);
    expect(pieceIsAddedLater(null, memory('2020-01-01'))).toBe(false);
    expect(pieceIsAddedLater({ writtenOn: '2025-01-01' }, null)).toBe(false);
  });
});

describe('anyPieceAddedLater', () => {
  it('is true when any text or voice block is marked, and ignores photos', () => {
    const m = { ...memory('2020-03-10'), contentBlocks: [
      { type: 'text', writtenOn: '2020-03-10' },
      { type: 'audio', addedLater: true },
    ] };
    expect(anyPieceAddedLater(m)).toBe(true);
    expect(anyPieceAddedLater({ ...m, contentBlocks: [{ type: 'text', writtenOn: '2020-03-11' }, { type: 'photos', addedLater: true }] })).toBe(false);
    expect(anyPieceAddedLater({})).toBe(false);
  });
});
