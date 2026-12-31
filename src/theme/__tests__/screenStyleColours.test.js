/**
 * 084 T009: `screenStyleColours(look, c)` against both of the brief's colour tables ("Exact look")
 * and common.md sections 6 and 13, for a brown cover (#5a3a26) and a blue one (#0066ad), White
 * and Dark.
 *
 * EXPECTED values were NOT produced by the implementation. They come from a short independent
 * Python script (colorsys for the hue/saturation/lightness step; plain float sRGB mixing
 * `base + (x - base) * n`, rounded half up once at the end), applying the brief's table row by
 * row: "X N%" = N% of X mixed with the base; panel set already multiplied by k = 0.7 (a 22% x k
 * is 15.4%, line 44% x k is 30.8%, ...); te set at full strength with Dark base #141a26.
 * Dark panel card and open card are one solid colour, so both are [x, x] (open card "as card").
 */
import { screenStyleColours } from '../screenStyleColours';

const EXPECTED = 
{
  '#5a3a26': {
    white: {
      panel: {
        page: '#f9ebe2',
        card: [
          '#fbf2ec',
          '#f7e3d7'
        ],
        openCard: [
          '#fcf6f2',
          '#f9ede4'
        ],
        selected: '#f2d5c3',
        line: '#f3d6c5',
        mutedPill: '#f2d5c3',
        strong: '#523422',
        strongEdge: '#8c7567',
        connector: '#a49388',
        text: '#333333'
      },
      te: {
        card: [
          '#f9ede4',
          '#f3d7c6'
        ],
        selected: '#edc4aa',
        border: '#f1cfbb',
        chosenEdge: '#836b5c',
        pill: '#edc4aa',
        filledPill: '#503321',
        emptySlot: '#faeee6',
        text: '#301b10',
        quiet: '#543d2e'
      }
    },
    dark: {
      panel: {
        page: '#181b26',
        card: [
          '#32292a',
          '#32292a'
        ],
        selected: '#634437',
        line: '#563e36',
        mutedPill: '#503b35',
        strong: '#a15c31',
        strongEdge: '#473329',
        connector: '#a49388',
        text: '#e8eef7',
        openCard: [
          '#32292a',
          '#32292a'
        ]
      },
      te: {
        card: [
          '#2f282a',
          '#4e372e'
        ],
        selected: '#6c4632',
        border: '#5a3d30',
        chosenEdge: '#493226',
        pill: '#6c4632',
        filledPill: '#503321',
        emptySlot: '#2d272a',
        text: '#e8eef7',
        quiet: '#9fb0c8'
      }
    }
  },
  '#0066ad': {
    white: {
      panel: {
        page: '#e2eff9',
        card: [
          '#ecf5fb',
          '#d7eaf7'
        ],
        openCard: [
          '#f2f8fc',
          '#e4f1f9'
        ],
        selected: '#c3dff2',
        line: '#c5e0f3',
        mutedPill: '#c3dff2',
        strong: '#035b99',
        strongEdge: '#4d94c6',
        connector: '#73abd2',
        text: '#333333'
      },
      te: {
        card: [
          '#e4f1f9',
          '#c6e1f3'
        ],
        selected: '#aad1ed',
        border: '#bbdbf1',
        chosenEdge: '#408cc2',
        pill: '#aad1ed',
        filledPill: '#045894',
        emptySlot: '#e6f2fa',
        text: '#112a3f',
        quiet: '#235578'
      }
    },
    dark: {
      panel: {
        page: '#0e1d31',
        card: [
          '#1b2e41',
          '#1b2e41'
        ],
        selected: '#2a5070',
        line: '#274865',
        mutedPill: '#26435f',
        strong: '#3173a1',
        strongEdge: '#085288',
        connector: '#73abd2',
        text: '#e8eef7',
        openCard: [
          '#1b2e41',
          '#1b2e41'
        ]
      },
      te: {
        card: [
          '#1a2c3f',
          '#22405b'
        ],
        selected: '#295376',
        border: '#244866',
        chosenEdge: '#05538b',
        pill: '#295376',
        filledPill: '#045894',
        emptySlot: '#1a2b3d',
        text: '#e8eef7',
        quiet: '#9fb0c8'
      }
    }
  }
};

describe.each(Object.keys(EXPECTED))('cover %s', (cover) => {
  describe.each(['white', 'dark'])('%s', (look) => {
    const got = screenStyleColours(look, cover);
    const want = EXPECTED[cover][look];

    it('panel set (Home, Journal, Family, Friends) matches the brief', () => {
      const { page, ...panel } = want.panel; // `page` is shared and sits at the top level
      const { tabLine, ...gotPanel } = got.panel; // 096 T015: tabLine has its own test below
      expect(typeof tabLine).toBe('string');
      expect(gotPanel).toEqual(panel);
      expect(got.page).toBe(page);
    });

    it('Timeline and Events set matches the brief', () => {
      expect(got.te).toMatchObject(want.te);
    });
  });
});

describe('the rest of the contract', () => {
  const C = '#5a3a26';

  it('has exactly the contract keys for both sets', () => {
    const g = screenStyleColours('white', C);
    expect(Object.keys(g.panel).sort()).toEqual(
      ['card', 'openCard', 'selected', 'line', 'tabLine', 'mutedPill', 'strong', 'strongEdge', 'connector', 'text'].sort(),
    );
    expect(Object.keys(g.te).sort()).toEqual(
      ['card', 'selected', 'border', 'chosenEdge', 'pill', 'filledPill', 'onFilledPill', 'emptySlot', 'text', 'quiet', 'shadow'].sort(),
    );
  });

  it('page is the tinted page of each look (shared by both sets)', () => {
    expect(screenStyleColours('white', C).page).toBe('#f9ebe2');
    expect(screenStyleColours('dark', C).page).toBe('#181b26');
  });

  it('title (script) colour is the fixed blue whatever the cover', () => {
    for (const cover of [C, '#0066ad']) {
      expect(screenStyleColours('white', cover).script).toBe('#4361ee');
      expect(screenStyleColours('dark', cover).script).toBe('#8da2f7');
      expect(screenStyleColours('white', cover).header.title).toBe('#4361ee');
      expect(screenStyleColours('dark', cover).header.title).toBe('#8da2f7');
    }
  });

  it("the calendar and bell icon colours are the brief's, on both looks", () => {
    for (const look of ['white', 'dark']) {
      const { header } = screenStyleColours(look, C);
      expect(header.calendar).toEqual({
        body: '#ffffff', edge: '#d9d9de', top: '#ff4d5e', rings: '#5b3b8c', star: '#ffb300',
      });
      expect(header.bell).toEqual({ body: '#ffb300', clapper: '#e8890c' });
    }
  });

  it('Timeline and Events: white text on the filled pill', () => {
    expect(screenStyleColours('white', C).te.onFilledPill).toBe('#ffffff');
    expect(screenStyleColours('dark', C).te.onFilledPill).toBe('#ffffff');
  });

  it('shadows: the frame shadow is 0 1px 3px #0000000d, the te shadow is the cover at 18%', () => {
    const g = screenStyleColours('white', C);
    expect(g.shadow).toEqual({
      shadowColor: '#000000', shadowOpacity: 13 / 255, shadowOffset: { width: 0, height: 1 }, shadowRadius: 3,
    });
    expect(g.te.shadow).toEqual({
      shadowColor: C, shadowOpacity: 0.18, shadowOffset: { width: 0, height: 1 }, shadowRadius: 3,
    });
  });

  it('transparent is the string "transparent"', () => {
    expect(screenStyleColours('white', C).transparent).toBe('transparent');
  });

  it('Dark never uses a light card (US3 acceptance 2)', () => {
    const lum = (hex) => {
      const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return (0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) / 255;
    };
    for (const cover of [C, '#0066ad', '#ffd400']) {
      const g = screenStyleColours('dark', cover);
      [...g.panel.card, ...g.panel.openCard, ...g.te.card, g.page].forEach((hex) => {
        expect(lum(hex)).toBeLessThan(0.4);
      });
    }
  });

  it('connecting lines on Dark are the cover mixed with WHITE, as on White (common.md 13)', () => {
    expect(screenStyleColours('dark', C).panel.connector).toBe(screenStyleColours('white', C).panel.connector);
  });

  it("an unknown look reads as White; an unusable cover reads as the website's default blue", () => {
    expect(screenStyleColours('sepia', C)).toEqual(screenStyleColours('white', C));
    expect(screenStyleColours('white', null)).toEqual(screenStyleColours('white', '#2B7DE9'));
    expect(screenStyleColours('white', 'nonsense')).toEqual(screenStyleColours('white', '#2B7DE9'));
  });
});

// 096 T015: panel.tabLine = `a` 25.2% into white (White) / `a` 31.5% into #1b2230 (Dark), with `a`
// computed here independently (hsl -> rgb), not by the module's own helper.
function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}
function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx === mn) return 0;
  const d = mx - mn;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
}
function expectedTabLine(cover, baseHex, amount) {
  const a = hslToHex(hueOf(cover), 0.65, 0.55).map((v) => v * 255);
  const base = [1, 3, 5].map((i) => parseInt(baseHex.slice(i, i + 2), 16));
  return `#${base.map((v, i) => Math.round(v + (a[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}

describe('panel.tabLine (096 T015)', () => {
  it.each(['#0066ad', '#5a3a26', '#c0392b'])('is a 25.2% / 31.5% mix of the accent for cover %s', (cover) => {
    expect(screenStyleColours('white', cover).panel.tabLine).toBe(expectedTabLine(cover, '#ffffff', 0.252));
    expect(screenStyleColours('dark', cover).panel.tabLine).toBe(expectedTabLine(cover, '#1b2230', 0.315));
  });

  it('is a fixed value for a known cover and differs from the frame line on White', () => {
    const w = screenStyleColours('white', '#0066ad').panel;
    expect(w.tabLine).toMatch(/^#[0-9a-f]{6}$/);
    expect(w.tabLine).not.toBe(w.line);
  });

  it('leaves the Dark line as it was (the same mix, so tabLine equals it)', () => {
    const d = screenStyleColours('dark', '#0066ad').panel;
    expect(d.tabLine).toBe(d.line);
  });
});

// 102 T002: New-only premium colour keys (kinds, calendar, tabBar), White and Dark, from the cover.
describe('premium look colours (102 T002)', () => {
  const { contrastRatio } = require('../journalLook');
  const COVERS = ['#5a3a26', '#0066ad', '#ffffff', '#fffde7', '#000000', '#0a0a1a', '#ffd400', '#00ff00', 'not a colour'];
  const HEX = /^#[0-9a-f]{6}$/;
  const cards = (g) => g.panel.card;

  it('has exactly the contract keys', () => {
    const g = screenStyleColours('white', '#5a3a26');
    expect(Object.keys(g.kinds).sort()).toEqual(['audio', 'photo', 'text', 'video']);
    expect(Object.keys(g.calendar).sort()).toEqual(['accent', 'line', 'onAccent', 'quiet', 'sheet', 'soft', 'text']);
    expect(Object.keys(g.tabBar).sort()).toEqual(
      ['activeIcon', 'activeLabel', 'activeTint', 'background', 'icon', 'label', 'line'],
    );
  });

  it('leaves the existing keys alone (same set as before)', () => {
    expect(Object.keys(screenStyleColours('dark', '#0066ad')).sort()).toEqual(
      ['calendar', 'header', 'kinds', 'page', 'panel', 'picker', 'script', 'shadow', 'tabBar', 'te', 'transparent'],
    );
  });

  describe.each(['white', 'dark'])('%s', (look) => {
    describe.each(COVERS)('cover %s', (cover) => {
      const g = screenStyleColours(look, cover);

      it('every value is a solid #rrggbb', () => {
        for (const set of [g.kinds, g.calendar, g.tabBar]) {
          for (const v of Object.values(set)) expect(v).toMatch(HEX);
        }
      });

      it('kind colours reach 3:1 on the card (both ends)', () => {
        for (const v of Object.values(g.kinds)) {
          for (const card of cards(g)) expect(contrastRatio(v, card)).toBeGreaterThanOrEqual(3);
        }
      });

      it('kind colours do not depend on the cover', () => {
        expect(g.kinds).toEqual(screenStyleColours(look, '#123456').kinds);
      });

      it('calendar: accent 3:1, text and quiet 4.5:1 on the sheet; onAccent 4.5:1 on the accent', () => {
        const c = g.calendar;
        expect(contrastRatio(c.accent, c.sheet)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(c.text, c.sheet)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.quiet, c.sheet)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      });

      it('tab bar: labels 4.5:1, icons 3:1, chosen tab readable on its highlight', () => {
        const t = g.tabBar;
        expect(contrastRatio(t.label, t.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.icon, t.background)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(t.activeLabel, t.activeTint)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.activeLabel, t.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.activeIcon, t.activeTint)).toBeGreaterThanOrEqual(3);
      });
    });
  });

  it('the accent follows the cover (different covers, different accents)', () => {
    for (const look of ['white', 'dark']) {
      expect(screenStyleColours(look, '#0066ad').calendar.accent)
        .not.toBe(screenStyleColours(look, '#5a3a26').calendar.accent);
    }
  });

  it('Dark kind colours are lighter than White ones', () => {
    const w = screenStyleColours('white', '#5a3a26').kinds;
    const d = screenStyleColours('dark', '#5a3a26').kinds;
    const { relativeLuminance } = require('../journalLook');
    for (const k of Object.keys(w)) expect(relativeLuminance(d[k])).toBeGreaterThan(relativeLuminance(w[k]));
  });
});
