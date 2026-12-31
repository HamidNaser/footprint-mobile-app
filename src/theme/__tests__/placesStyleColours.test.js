import { placesStyleColours, TREE_SHADE, CARDS_SHADE, TREE_SURFACES, CARDS_SURFACES } from '../placesStyleColours';
import { white, dark } from '../palettes';
import { contrastRatio } from '../journalLook';

const THEMES = { white, dark };
const SHADES = [undefined, 150];

const pairs = (c, textKeys, surfaceKeys) => {
  const out = [];
  for (const t of textKeys) for (const s of surfaceKeys) out.push([t, s, c[t], c[s]]);
  return out;
};

describe('placesStyleColours (082)', () => {
  it('exports one shade constant per style, starting at 100', () => {
    expect(TREE_SHADE).toBe(100);
    expect(CARDS_SHADE).toBe(100);
  });

  it('returns every named surface as a colour string, on both themes and both styles', () => {
    for (const [name, p] of Object.entries(THEMES)) {
      for (const [style, keys] of [['tree', TREE_SURFACES], ['cards', CARDS_SURFACES]]) {
        const c = placesStyleColours(p, style);
        for (const k of keys) expect([name, style, k, typeof c[k]]).toEqual([name, style, k, 'string']);
      }
    }
  });

  it('accepts a theme name as well as a palette', () => {
    expect(placesStyleColours('dark', 'tree')).toEqual(placesStyleColours(dark, 'tree'));
    expect(() => placesStyleColours(white, 'classic')).toThrow();
  });

  it('mixes the primary tint into the surface: the stronger the shade the nearer the primary', () => {
    const a = placesStyleColours(white, 'tree', { shade: 50 });
    const b = placesStyleColours(white, 'tree', { shade: 100 });
    const d = (x) => contrastRatio(x, white.primary);
    expect(d(b.groupRow)).toBeLessThan(d(a.groupRow));
  });

  it('caps a multiplied percentage at 100 per cent (the primary itself)', () => {
    const c = placesStyleColours(white, 'cards', { shade: 100000 });
    expect(c.viewAllTo).toBe(white.primary);
  });

  it('Dark mixes into the dark surface, so the panel is dark', () => {
    const c = placesStyleColours(dark, 'tree');
    expect(contrastRatio(c.panel, '#000000')).toBeLessThan(contrastRatio(c.panel, '#ffffff'));
  });

  it('leaves the palettes alone (no new roles)', () => {
    expect(Object.keys(white)).not.toContain('treePanel');
  });

  for (const [name, p] of Object.entries(THEMES)) {
    for (const shade of SHADES) {
      for (const style of ['tree', 'cards']) {
        it(`${style} writing reaches 4.5:1 on every surface, ${name}, shade ${shade ?? 'default'}`, () => {
          const c = placesStyleColours(p, style, shade === undefined ? {} : { shade });
          const bad = [];
          const textMap = style === 'tree' ? TREE_TEXT_ON : CARDS_TEXT_ON;
          for (const [textKey, surfaceKeys] of Object.entries(textMap)) {
            for (const sk of surfaceKeys) {
              const r = contrastRatio(c[textKey], c[sk]);
              if (r < 4.5) bad.push(`${textKey} on ${sk}: ${r.toFixed(2)}`);
            }
          }
          expect(bad).toEqual([]);
        });
      }
    }
  }
});

const TREE_TEXT_ON = {
  text: ['panel', 'groupRow', 'addressRow', 'cardFrom', 'cardTo', 'yearsBox', 'calendarCircle'],
  textSecondary: ['panel', 'groupRow', 'addressRow', 'cardFrom', 'cardTo', 'yearsBox', 'calendarCircle'],
};
const CARDS_TEXT_ON = {
  text: ['panel', 'rowTop', 'rowBottom', 'cardTop', 'cardBottom', 'yearsBox', 'chevronCircle', 'yearChip'],
  textSecondary: ['panel', 'rowTop', 'rowBottom', 'cardTop', 'cardBottom', 'yearsBox', 'chevronCircle', 'yearChip'],
  onViewAll: ['viewAllFrom', 'viewAllTo'],
  onMemoriesChip: ['memoriesChipTo', 'cardBottom'],
};
