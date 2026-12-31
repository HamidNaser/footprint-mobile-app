/**
 * 103 T015 (FR-017, SC-005, US5-1): the contrast audit of the fixed Light and Dark tables. Every pair
 * FR-017 names is measured with the app's own `contrastRatio`: normal text, secondary text, dates and
 * links 4.5:1 on their surface; number badges, kind marks and icons 3:1. Also the checks T002's rewrite of screenStyleColours.test.js
 * dropped: chosen tab, tab icon, calendar quiet text on its soft fill, and Dark being dark.
 */
import { screenStyleColours } from '../screenStyleColours';
import { contrastRatio, relativeLuminance } from '../journalLook';

const TEXT = 4.5;
const MARK = 3;

/** Every named pair as [label, foreground, background, minimum]. */
function pairs(look) {
  const g = screenStyleColours(look);
  const card = g.panel.card[0];
  const list = [];
  for (const [name, surface] of [['page', g.page], ['card', card]]) {
    list.push([`text on ${name}`, g.panel.text, surface, TEXT]);
    list.push([`secondary on ${name}`, g.te.quiet, surface, TEXT]);
    list.push([`link (accent) on ${name}`, g.calendar.accent, surface, TEXT]);
    list.push([`strong (accent) on ${name}`, g.panel.strong, surface, TEXT]);
  }
  // Dates: the memory date draws in panel.text; the calendar's date text and quiet text on the sheet.
  list.push(['date (panel.text) on card', g.panel.text, card, TEXT]);
  list.push(['calendar text on sheet', g.calendar.text, g.calendar.sheet, TEXT]);
  list.push(['calendar quiet on card', g.calendar.quiet, card, TEXT]);
  list.push(['warnText (Not shared line) on card', g.panel.warnText, card, TEXT]);
  list.push(['calendar quiet on sheet', g.calendar.quiet, g.calendar.sheet, TEXT]);
  list.push(['calendar quiet on soft', g.calendar.quiet, g.calendar.soft, TEXT]);
  list.push(['calendar accent on sheet', g.calendar.accent, g.calendar.sheet, TEXT]);
  // Number badges: the number is drawn in the card colour on the kind colour.
  for (const [kind, fill] of Object.entries(g.kinds)) {
    list.push([`badge number (card) on ${kind} fill`, card, fill, MARK]);
    list.push([`${kind} mark on card`, fill, card, MARK]);
  }
  // The Untold pill and the tab bar.
  list.push(['pill number (badgeInk) on badgeFill', g.tabBar.badgeInk, g.tabBar.badgeFill, TEXT]);
  list.push(['tab label on bar', g.tabBar.label, g.tabBar.background, TEXT]);
  list.push(['tab activeLabel on bar', g.tabBar.activeLabel, g.tabBar.background, TEXT]);
  list.push(['tab activeLabel on activeTint', g.tabBar.activeLabel, g.tabBar.activeTint, TEXT]);
  list.push(['tab icon on bar', g.tabBar.icon, g.tabBar.background, MARK]);
  list.push(['tab activeIcon on activeTint', g.tabBar.activeIcon, g.tabBar.activeTint, MARK]);
  // Words on the accent.
  list.push(['onAccent on accent', g.calendar.onAccent, g.calendar.accent, TEXT]);
  list.push(['te.onFilledPill on filledPill', g.te.onFilledPill, g.te.filledPill, TEXT]);
  list.push(['picker onButton on accent', g.picker.onButton, g.panel.strong, TEXT]);
  return list;
}

describe.each(['white', 'dark'])('%s look: every FR-017 pair', (look) => {
  it.each(pairs(look))('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('the tab bar active label reads on its highlight (>= 4.5)', () => {
    const t = screenStyleColours(look).tabBar;
    expect(contrastRatio(t.activeLabel, t.activeTint)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe('Dark is dark', () => {
  it('page and card are dark; Light page and card are light', () => {
    const d = screenStyleColours('dark');
    const w = screenStyleColours('white');
    expect(relativeLuminance(d.page)).toBeLessThan(0.05);
    expect(relativeLuminance(d.panel.card[0])).toBeLessThan(0.05);
    expect(relativeLuminance(w.page)).toBeGreaterThan(0.8);
    expect(relativeLuminance(w.panel.card[0])).toBeGreaterThan(0.8);
  });
});

describe('the audit can fail (sanity: it is not vacuous)', () => {
  it('a pair below its minimum is caught by the same comparison', () => {
    // Today's White secondary on a mid-grey would fail 4.5; light grey on white fails even 3.
    expect(contrastRatio('#bbbbbb', '#ffffff')).toBeLessThan(MARK);
    expect(contrastRatio('#686762', '#8a8a8a')).toBeLessThan(TEXT);
  });
});
