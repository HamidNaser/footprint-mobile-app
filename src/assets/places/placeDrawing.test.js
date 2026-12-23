import { placeDrawing } from './index';

const KINDS = ['city', 'state', 'house', 'park', 'shop', 'building', 'generic'];

describe('placeDrawing', () => {
  it.each(KINDS)('returns an image source for %s', (kind) => {
    expect(placeDrawing(kind)).toBeTruthy();
  });

  it('gives each kind its own drawing', () => {
    expect(new Set(KINDS.map((k) => JSON.stringify(placeDrawing(k)))).size).toBe(KINDS.length);
  });

  it.each([undefined, null, '', 'castle', 'CITY'])('falls back to generic for %s', (kind) => {
    expect(placeDrawing(kind)).toBe(placeDrawing('generic'));
  });
});
