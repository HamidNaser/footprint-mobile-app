// 103 T005: the first strong letter decides the direction of a note (FR-011).
import { isRtlText } from '../isRtlText';

describe('isRtlText', () => {
  it('is true for Arabic', () => expect(isRtlText('مرحبا بالعالم')).toBe(true));
  it('is true for Hebrew', () => expect(isRtlText('שלום עולם')).toBe(true));
  it('is false for English', () => expect(isRtlText('Hello world')).toBe(false));
  it('is false for empty, null and undefined', () => {
    expect(isRtlText('')).toBe(false);
    expect(isRtlText(null)).toBe(false);
    expect(isRtlText(undefined)).toBe(false);
  });
  it('skips digits, punctuation and spaces before an Arabic letter', () => {
    expect(isRtlText('  12, - "مرحبا')).toBe(true);
  });
  it('skips digits, punctuation and spaces before a Latin letter', () => {
    expect(isRtlText('  12, - "Hello')).toBe(false);
    expect(isRtlText('123 أ')).toBe(true);
  });
  it('follows the first letter of mixed text', () => {
    expect(isRtlText('مرحبا hello')).toBe(true);
    expect(isRtlText('hello مرحبا')).toBe(false);
    expect(isRtlText('שלום hello')).toBe(true);
    expect(isRtlText('hello שלום')).toBe(false);
  });
  it('covers the presentation forms', () => {
    expect(isRtlText('\uFB1D')).toBe(true);
    expect(isRtlText('\uFE70')).toBe(true);
  });
  it('is false when there is no letter at all', () => expect(isRtlText('123 ... !?')).toBe(false));
});
