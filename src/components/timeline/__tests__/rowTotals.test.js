import { rowTotal, rowSum, totalsReady } from '../rowTotals';

const card = (count) => ({ kind: 'content', count });

describe('rowSum', () => {
  it('adds the counts of the cards', () => {
    expect(rowSum([card(9), card(4), card(1)])).toBe(14);
  });
  it('counts a card without a count, a blank column and a gap card as 0', () => {
    expect(rowSum([card(3), { kind: 'notBorn', count: null }, null, undefined, {}])).toBe(3);
  });
  it('is 0 for no cards, and ignores non-numeric counts', () => {
    expect(rowSum([])).toBe(0);
    expect(rowSum(undefined)).toBe(0);
    expect(rowSum([{ count: '5' }, { count: NaN }, { count: -2 }])).toBe(0);
  });
});

describe('totalsReady', () => {
  it('is true when every status is ready, or there are none', () => {
    expect(totalsReady(['ready', 'ready'])).toBe(true);
    expect(totalsReady([])).toBe(true);
  });
  it('is false when any chosen read is loading or failed or unknown', () => {
    expect(totalsReady(['ready', 'loading'])).toBe(false);
    expect(totalsReady(['failed', 'ready'])).toBe(false);
    expect(totalsReady(['ready', undefined])).toBe(false);
  });
  it('is false while the reader is pending', () => {
    expect(totalsReady(['ready'], true)).toBe(false);
  });
});

describe('rowTotal', () => {
  it('returns the sum when everything is ready', () => {
    expect(rowTotal([card(9), card(4), card(1)], { statuses: ['ready', 'ready', 'ready'] })).toBe(14);
  });
  it('returns the sum of the others when one person is left out (blank card, no status)', () => {
    expect(rowTotal([card(9), null, card(1)], { statuses: ['ready', 'ready'] })).toBe(10);
  });
  it('returns null for a total of 0', () => {
    expect(rowTotal([{ count: null }, null], { statuses: ['ready'] })).toBeNull();
  });
  it('returns null while a chosen person is loading or failed', () => {
    expect(rowTotal([card(9)], { statuses: ['ready', 'loading'] })).toBeNull();
    expect(rowTotal([card(9)], { statuses: ['failed'] })).toBeNull();
  });
  it('returns null while the reader is pending, and shows again after', () => {
    expect(rowTotal([card(2)], { statuses: ['ready'], readerPending: true })).toBeNull();
    expect(rowTotal([card(2)], { statuses: ['ready'], readerPending: false })).toBe(2);
  });
  it('works with no options', () => {
    expect(rowTotal([card(2)])).toBe(2);
  });
});
