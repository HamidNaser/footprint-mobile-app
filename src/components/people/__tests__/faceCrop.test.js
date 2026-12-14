import { faceCrop } from '../faceCrop';

const pct = (s) => parseFloat(s);

describe('faceCrop', () => {
  it('matches the website numbers for a 1600x1000 photo', () => {
    const c = faceCrop({ x: 0.25, y: 0.5, w: 0.1, h: 0.2 }, { W: 1600, H: 1000 });
    expect(pct(c.width)).toBeCloseTo(571.43, 2);
    expect(pct(c.height)).toBeCloseTo(357.14, 2);
    expect(pct(c.left)).toBeCloseTo(-121.43, 2);
    expect(pct(c.top)).toBeCloseTo(-164.29, 2);
    expect(c.width.endsWith('%')).toBe(true);
  });

  it('keeps a face in the top-left corner inside the photo (no offset past the edge)', () => {
    const c = faceCrop({ x: 0, y: 0, w: 0.1, h: 0.1 }, { W: 1000, H: 1000 });
    expect(pct(c.left)).toBeCloseTo(0, 5);
    expect(pct(c.top)).toBeCloseTo(0, 5);
    expect(pct(c.width)).toBeCloseTo(714.29, 2);
  });

  it('keeps a face in the bottom-right corner inside the photo', () => {
    const c = faceCrop({ x: 0.9, y: 0.9, w: 0.1, h: 0.1 }, { W: 1000, H: 1000 });
    // side 140: left = 860 -> -614.29%, and image right edge meets tile right edge
    expect(pct(c.left)).toBeCloseTo(-614.29, 2);
    expect(pct(c.left) + pct(c.width)).toBeCloseTo(100, 2);
    expect(pct(c.top) + pct(c.height)).toBeCloseTo(100, 2);
  });

  it('a face filling the photo shows the whole photo, scaled to the short side', () => {
    const c = faceCrop({ x: 0, y: 0, w: 1, h: 1 }, { W: 1600, H: 1000 });
    expect(pct(c.width)).toBeCloseTo(160, 5);
    expect(pct(c.height)).toBeCloseTo(100, 5);
    expect(pct(c.left)).toBeCloseTo(-30, 5); // side 1000, centred at 800, clamped to 300
    expect(pct(c.top)).toBeCloseTo(0, 5);
  });

  it('a tall photo is never stretched (width/height ratio equals W/H)', () => {
    const c = faceCrop({ x: 0.4, y: 0.3, w: 0.2, h: 0.1 }, { W: 1000, H: 2000 });
    expect(pct(c.height) / pct(c.width)).toBeCloseTo(2, 5);
    // side = min(1.4*max(200,200),1000,2000)=280; left=500-140=360; top=700-140=560
    expect(pct(c.width)).toBeCloseTo((1000 / 280) * 100, 4);
    expect(pct(c.left)).toBeCloseTo((-360 / 280) * 100, 4);
    expect(pct(c.top)).toBeCloseTo((-560 / 280) * 100, 4);
  });

  it('returns null while the size or box is unknown or unusable', () => {
    const box = { x: 0.1, y: 0.1, w: 0.1, h: 0.1 };
    expect(faceCrop(box, null)).toBeNull();
    expect(faceCrop(box, { W: 0, H: 100 })).toBeNull();
    expect(faceCrop(null, { W: 100, H: 100 })).toBeNull();
    expect(faceCrop({ x: 0, y: 0, w: 0, h: 0 }, { W: 100, H: 100 })).toBeNull();
  });
});
