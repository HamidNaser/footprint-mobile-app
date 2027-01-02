/**
 * 103 T002: `screenStyleColours(look)` returns the two fixed tables of spec FR-002 (Light and Dark),
 * mapped as data-model.md "Keys" lists. The cover colour no longer reaches it: a second argument is
 * ignored. Expected hex values are the spec's own, written out here, not computed by the module.
 */
import { screenStyleColours } from '../screenStyleColours';
import { contrastRatio, relativeLuminance } from '../journalLook';

const ROLES = {
  white: {
    page: '#f8f5ef', card: '#ffffff', accent: '#875333', text: '#302b25', secondary: '#686762',
    border: '#e5ded5', connector: '#cfc4b6', onAccent: '#ffffff',
    region: '#efe8de', tile: '#e6dacb', divider: '#ece5db',
  },
  dark: {
    page: '#111820', card: '#1d2631', accent: '#d3a477', text: '#f4efe7', secondary: '#b4bdc8',
    border: '#35404e', connector: '#4a5666', onAccent: '#111820',
    region: '#252f3b', tile: '#303b49', divider: '#2a3441',
  },
};
const lc = (o) => (typeof o === 'string' ? o.toLowerCase() : o);
const HEX = /^#[0-9a-f]{6}$/i;

describe.each(['white', 'dark'])('%s look: the fixed roles', (look) => {
  const r = ROLES[look];
  const g = screenStyleColours(look);

  it('page, script and the panel set', () => {
    expect(g.page).toBe(r.page);
    expect(g.script).toBe(r.text);
    expect(g.panel.card).toEqual([r.card, r.card]);
    expect(g.panel.openCard).toEqual([r.card, r.card]);
    expect(g.panel.line).toBe(r.border);
    expect(g.panel.tabLine).toBe(r.border);
    expect(g.panel.strong).toBe(r.accent);
    expect(g.panel.strongEdge).toBe(r.accent);
    expect(g.panel.connector).toBe(r.connector);
    expect(g.panel.text).toBe(r.text);
  });

  it('104 T002: the untold-stories panel keys', () => {
    expect(g.panel.solid).toBe(r.card);
    expect(g.panel.region).toBe(r.region);
    expect(g.panel.tile).toBe(r.tile);
    expect(g.panel.tileInk).toBe(r.accent);
    expect(g.panel.divider).toBe(r.divider);
    expect(g.panel.secondary).toBe(r.secondary);
    expect(g.panel.accent).toBe(r.accent);
  });

  it('104 FR-015: text reaches 4.5:1 on page, state row and card; initials on their tile', () => {
    for (const bg of [r.page, g.panel.region, r.card]) {
      expect(contrastRatio(g.panel.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(g.panel.secondary, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(g.panel.tileInk, g.panel.tile)).toBeGreaterThanOrEqual(4.5);
  });

  it('the Timeline and Events set', () => {
    expect(g.te.card).toEqual([r.card, r.card]);
    expect(g.te.border).toBe(r.border);
    expect(g.te.chosenEdge).toBe(r.accent);
    expect(g.te.filledPill).toBe(r.accent);
    expect(g.te.onFilledPill).toBe(r.onAccent);
    expect(g.te.text).toBe(r.text);
    expect(g.te.quiet).toBe(r.secondary);
  });

  it('the picker, calendar, tab bar and header', () => {
    expect(g.picker).toEqual({
      row: r.card, rowLine: r.border, previewFill: r.page, previewLine: r.border, onButton: r.onAccent,
    });
    expect(g.calendar).toMatchObject({
      sheet: r.card, text: r.text, quiet: r.secondary, line: r.border, accent: r.accent, onAccent: r.onAccent,
    });
    expect(g.tabBar).toMatchObject({
      background: r.card, line: r.border, icon: r.secondary, label: r.secondary,
      activeIcon: r.accent, activeLabel: r.accent,
    });
    expect(g.header.title).toBe(r.text);
  });

  it('tints are the accent mixed into the card (0.10 / 0.12 / 0.14)', () => {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const tint = (n) => rgb(r.card).map((v, i) => v + (rgb(r.accent)[i] - v) * n);
    const hex = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
    expect(g.panel.selected).toBe(hex(tint(0.1)));
    expect(g.panel.mutedPill).toBe(hex(tint(0.12)));
    expect(g.te.selected).toBe(hex(tint(0.1)));
    expect(g.te.pill).toBe(hex(tint(0.14)));
    expect(g.calendar.soft).toBe(hex(tint(0.14)));
    expect(g.tabBar.activeTint).toBe(hex(tint(0.12)));
    expect(g.tabBar.badgeFill).toBe(hex(tint(0.14)));
  });

  it('every colour is a solid #rrggbb (shadows and transparent aside)', () => {
    for (const set of [g.kinds, g.calendar, g.tabBar, g.picker]) {
      for (const v of Object.values(set)) expect(v).toMatch(HEX);
    }
  });

  it('shadow keys keep their shape', () => {
    expect(g.shadow).toEqual({
      shadowColor: '#000000', shadowOpacity: 13 / 255, shadowOffset: { width: 0, height: 1 }, shadowRadius: 3,
    });
    expect(g.te.shadow).toEqual({
      shadowColor: '#000000', shadowOpacity: look === 'dark' ? 0.3 : 0.06,
      shadowOffset: { width: 0, height: 1 }, shadowRadius: 3,
    });
    expect(g.transparent).toBe('transparent');
  });

  it('is the same for any second argument', () => {
    for (const c of ['#5a3a26', '#0066ad', '#ffd400', null, 'nonsense']) {
      expect(screenStyleColours(look, c)).toEqual(g);
    }
  });

  it('text, secondary, link and text-on-accent reach 4.5:1 on page and card', () => {
    for (const bg of [r.page, r.card]) {
      expect(contrastRatio(g.panel.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(g.te.quiet, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(g.calendar.accent, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(g.calendar.onAccent, g.calendar.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('kinds reach 3:1 on the card', () => {
    expect(Object.keys(g.kinds).sort()).toEqual(['audio', 'photo', 'text', 'video']);
    for (const v of Object.values(g.kinds)) expect(contrastRatio(v, r.card)).toBeGreaterThanOrEqual(3);
  });

  it('badgeInk reaches 4.5:1 on badgeFill', () => {
    expect(contrastRatio(g.tabBar.badgeInk, g.tabBar.badgeFill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the rest of the contract', () => {
  it('has the same top-level keys as before, plus the badge keys', () => {
    expect(Object.keys(screenStyleColours('dark')).sort()).toEqual(
      ['calendar', 'header', 'kinds', 'page', 'panel', 'picker', 'script', 'shadow', 'tabBar', 'te', 'transparent'],
    );
    expect(Object.keys(screenStyleColours('white').tabBar).sort()).toEqual(
      ['activeIcon', 'activeLabel', 'activeTint', 'background', 'badgeFill', 'badgeInk', 'icon', 'label', 'line'],
    );
  });

  it('the panel has exactly the contract keys', () => {
    expect(Object.keys(screenStyleColours('white').panel).sort()).toEqual([
      'accent', 'card', 'connector', 'divider', 'line', 'mutedPill', 'openCard', 'region', 'secondary',
      'selected', 'solid', 'strong', 'strongEdge', 'tabLine', 'text', 'tile', 'tileInk', 'warnText',
    ]);
  });

  it('an unknown look reads as Light', () => {
    expect(screenStyleColours('sepia')).toEqual(screenStyleColours('white'));
    expect(screenStyleColours(undefined)).toEqual(screenStyleColours('white'));
  });

  it('header holds only the title colour: the coloured calendar and bell roles are gone (110 T010)', () => {
    for (const look of ['white', 'dark']) {
      const { header } = screenStyleColours(look);
      expect(Object.keys(header)).toEqual(['title']);
    }
  });

  it('header icons (panel.strong) reach 3:1 against the page behind the header, in both looks', () => {
    for (const look of ['white', 'dark']) {
      const g = screenStyleColours(look);
      expect(contrastRatio(g.panel.strong, g.page)).toBeGreaterThanOrEqual(3);
    }
  });

  it('Dark kind colours are lighter than Light ones', () => {
    const w = screenStyleColours('white').kinds;
    const d = screenStyleColours('dark').kinds;
    for (const k of Object.keys(w)) expect(relativeLuminance(d[k])).toBeGreaterThan(relativeLuminance(w[k]));
  });

  it('the empty slot follows the table', () => {
    expect(HEX.test(screenStyleColours('white').te.emptySlot)).toBe(true);
    expect(lc(screenStyleColours('dark').te.emptySlot)).toBe('#171f29'); // mix(#1D2631, #111820, 0.5)
    expect(lc(screenStyleColours('white').te.emptySlot)).toBe('#f2eee7'); // mix(#F8F5EF, #E5DED5, 0.3)
  });
});
