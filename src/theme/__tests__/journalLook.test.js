/**
 * 073 T008: the look -> text style on the phone (FR-002, FR-007, FR-011; SC-003).
 *
 * The contrast arithmetic in this file is deliberately written out again from WCAG 2.x rather
 * than imported from the module under test: checking `journalLook`'s output with
 * `journalLook`'s own contrast function would only prove it is self-consistent, not that it is
 * right. The two implementations were written from the published formula independently, and the
 * known-value tests below (black/white = 21:1, #777777 on white = 4.48:1, #595959 on white =
 * 7.0:1) pin both to figures anyone can look up.
 */
import { palettes } from '../palettes';
import {
  getJournalTextStyle,
  TEXT_SIZE_SCALE,
  FONT_SCALE,
  CONTRAST_TARGET,
  parseColour,
  relativeLuminance,
  contrastRatio,
  lightenForContrast,
} from '../journalLook';

// ---------------------------------------------------------------------------
// Independent re-derivation of WCAG 2.x contrast, for checking the module's answers.
// ---------------------------------------------------------------------------

/** '#rrggbb' -> [r, g, b] as 0-255 integers. Test helper: the input is always well formed here. */
function rgbOf(hex) {
  const h = String(hex).replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** WCAG 2.x relative luminance of an '#rrggbb' string, written out from the published formula. */
function luminanceOf(hex) {
  const [r, g, b] = rgbOf(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two '#rrggbb' strings: (lighter + 0.05) / (darker + 0.05). */
function ratioOf(a, b) {
  const la = luminanceOf(a);
  const lb = luminanceOf(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** HSL hue in degrees, 0-360, or null for a grey (where hue is undefined). Test helper. */
function hueOf(hex) {
  const [r, g, b] = rgbOf(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma === 0) return null;
  let h;
  if (max === r) h = ((g - b) / chroma) % 6;
  else if (max === g) h = (b - r) / chroma + 2;
  else h = (r - g) / chroma + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** The smaller of the two ways round a 360 degree circle. */
function hueGap(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** HSL chroma in 0-255 units: max channel minus min channel. */
function chromaOf(hex) {
  const channels = rgbOf(hex);
  return Math.max(...channels) - Math.min(...channels);
}

/**
 * How far the hue may legitimately move, in degrees.
 *
 * Mixing toward white is hue-exact in arithmetic; the only thing that moves it is having to land
 * on whole bytes. Hue is `60 x (difference of two channels) / chroma`, and rounding can move
 * each of those by up to a whole unit, so the error is bounded by about `2 x 60 / chroma`. A
 * colour that comes out nearly grey -- which a near-black colour must, since mixing keeps its
 * chroma in proportion to its channels -- therefore has a looser bound, and it is the "line to
 * white" test below, not this one, that pins the path exactly.
 */
function hueTolerance(hex) {
  return 120 / chromaOf(hex);
}

/** '#rrggbb' from whole channels. */
function hexOf([r, g, b]) {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** The point `t` of the way from a colour to white, rounded to whole bytes. */
function mixOf(colour, t) {
  return rgbOf(colour).map((c) => Math.round(c + t * (255 - c)));
}

/**
 * Every distinct colour on the straight line from `colour` to white, darkest first.
 *
 * Enumerated exactly, from the `t` values at which some channel crosses a rounding boundary,
 * rather than by sampling the line at even steps: two channels' boundaries can fall within a
 * hair of each other, so even 4096 even samples step straight over some colours (brown's answer,
 * for one, lives in a window 1/20000th of the line wide).
 */
function lineToWhite(colour) {
  const boundaries = new Set([0]);
  for (const channel of rgbOf(colour)) {
    for (let value = channel; value < 255; value += 1) {
      boundaries.add((value + 0.5 - channel) / (255 - channel));
    }
  }
  const out = [];
  let previous = null;
  for (const t of [...boundaries].sort((a, b) => a - b)) {
    const candidate = hexOf(mixOf(colour, t));
    if (candidate !== previous) {
      out.push(candidate);
      previous = candidate;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The fixed palette of colours every assertion runs over.
// ---------------------------------------------------------------------------

/**
 * The six swatches the web offers (`colorPresets` in `JournalCustomizationSidebar.jsx`), which
 * are the six the phone offers too. `black` (#333333) is the web's "automatic" and is stored as
 * null, so it is tested separately as automatic rather than as a colour.
 */
const SWATCHES = {
  navy: '#1a365d',
  brown: '#5d4037',
  maroon: '#800020',
  forest: '#2d5a27',
  purple: '#4a148c',
};

/** Colours somebody could type themselves. Deliberately dark: the hard cases on Dark. */
const CUSTOM = {
  'dark navy': '#0b1b3a',
  'near-black red': '#1a0003',
  'saturated dark green': '#013220',
  'deep indigo': '#1b0040',
  'dark teal': '#02444a',
};

const EVERY_COLOUR = { ...SWATCHES, ...CUSTOM };

const dark = palettes.dark;
const white = palettes.white;

/** The surface the entry card draws itself on, which is what the entry's text sits on. */
const DARK_BACKGROUND = dark.surface;

const look = (over = {}) => ({ font: null, textSize: null, textColour: null, ...over });

// ---------------------------------------------------------------------------

describe('073 T008 journalLook: the contrast arithmetic', () => {
  it('relativeLuminance matches the WCAG formula at the ends of the range', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 10);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
  });

  it('is unaffected by which of the two sRGB breakpoints is used', () => {
    // WCAG 2.0 writes the transfer curve's breakpoint as 0.03928 and WCAG 2.1 as 0.04045. For
    // 8-bit colour the two are the same function: no channel/255 lands between them, since
    // 10/255 is 0.0392 and 11/255 is 0.0431. This pins that, so nobody has to wonder which
    // spelling the module uses.
    const other = (hex) => {
      const [r, g, b] = rgbOf(hex).map((channel) => {
        const s = channel / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (let channel = 0; channel <= 255; channel += 1) {
      const hex = `#${channel.toString(16).padStart(2, '0').repeat(3)}`;
      expect(relativeLuminance(hex)).toBeCloseTo(other(hex), 15);
    }
  });

  it('contrastRatio gives the published figures', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 4);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 4);
    // The two greys every WCAG explainer quotes.
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#595959', '#ffffff')).toBeCloseTo(7.0, 2);
    expect(contrastRatio('#4361ee', '#4361ee')).toBeCloseTo(1, 10);
  });

  it('contrastRatio does not care which way round the two colours are given', () => {
    for (const colour of Object.values(EVERY_COLOUR)) {
      expect(contrastRatio(colour, DARK_BACKGROUND))
        .toBeCloseTo(contrastRatio(DARK_BACKGROUND, colour), 10);
    }
  });

  it('parseColour takes #rrggbb and #rgb, in any case, with or without the hash', () => {
    expect(parseColour('#1A365D')).toEqual({ r: 26, g: 54, b: 93 });
    expect(parseColour('1a365d')).toEqual({ r: 26, g: 54, b: 93 });
    expect(parseColour('  #1a365d  ')).toEqual({ r: 26, g: 54, b: 93 });
    expect(parseColour('#f00')).toEqual({ r: 255, g: 0, b: 0 });
  });

  it('parseColour refuses anything else rather than guessing', () => {
    for (const bad of [null, undefined, '', '   ', 'rebeccapurple', 'rgb(1,2,3)', '#12345',
      '#1a365dff', '#gggggg', 42, {}, []]) {
      expect(parseColour(bad)).toBeNull();
    }
  });
});

describe('073 T008 journalLook: lightenForContrast on the Dark background', () => {
  it('reaches 4.5:1 for every swatch and every custom colour', () => {
    for (const [name, colour] of Object.entries(EVERY_COLOUR)) {
      const lit = lightenForContrast(colour, DARK_BACKGROUND);
      expect(`${name} ${ratioOf(lit, DARK_BACKGROUND) >= CONTRAST_TARGET}`).toBe(`${name} true`);
    }
  });

  it('keeps the colour in its own hue', () => {
    for (const [name, colour] of Object.entries(EVERY_COLOUR)) {
      const lit = lightenForContrast(colour, DARK_BACKGROUND);
      const after = hueOf(lit);
      expect(after).not.toBeNull();
      const gap = hueGap(hueOf(colour), after);
      expect(`${name} ${gap <= hueTolerance(lit)} (${gap.toFixed(2)} deg)`)
        .toBe(`${name} true (${gap.toFixed(2)} deg)`);
    }
  });

  it('is on the straight line from the saved colour to white, and is the first point on it '
    + 'that clears 4.5:1', () => {
    // Two claims in one walk. That the answer is ON the line is what "in its own hue" means
    // exactly, rounding and all. That it is the FIRST point on the line that clears the target
    // is what stops the easy wrong answers: simply returning white, or a fixed 40% jump.
    for (const [name, colour] of Object.entries(EVERY_COLOUR)) {
      const lit = lightenForContrast(colour, DARK_BACKGROUND);
      const line = lineToWhite(colour);
      const found = line.indexOf(lit);
      expect(`${name} on the line: ${found >= 0}`).toBe(`${name} on the line: true`);
      const firstThatClears = line.findIndex((c) => ratioOf(c, DARK_BACKGROUND) >= CONTRAST_TARGET);
      expect(`${name} @${found} of ${line.length}`)
        .toBe(`${name} @${firstThatClears} of ${line.length}`);
    }
  });

  it('is not simply white: a swatch keeps some of its own colour', () => {
    for (const [name, colour] of Object.entries(SWATCHES)) {
      expect(`${name} ${lightenForContrast(colour, DARK_BACKGROUND)}`)
        .not.toBe(`${name} #ffffff`);
    }
  });

  it('leaves a colour that already reads alone', () => {
    // #e8eef7 is the Dark theme's own text colour: it already clears 4.5:1 on the panel.
    expect(ratioOf('#e8eef7', DARK_BACKGROUND)).toBeGreaterThanOrEqual(CONTRAST_TARGET);
    expect(lightenForContrast('#e8eef7', DARK_BACKGROUND)).toBe('#e8eef7');
  });

  it('handles a colour DARKER than the background, where contrast falls before it rises', () => {
    // Black on the Dark card is 1.38:1 -- too low -- and lightening it makes it worse before it
    // makes it better, bottoming out at 1:1 as it passes the card's own luminance. The answer
    // must be the first grey on the far side that clears 4.5:1, not something on the near side.
    expect(ratioOf('#000000', DARK_BACKGROUND)).toBeLessThan(CONTRAST_TARGET);
    const lit = lightenForContrast('#000000', DARK_BACKGROUND);
    expect(ratioOf(lit, DARK_BACKGROUND)).toBeGreaterThanOrEqual(CONTRAST_TARGET);
    expect(luminanceOf(lit)).toBeGreaterThan(luminanceOf(DARK_BACKGROUND));
    const line = lineToWhite('#000000');
    expect(line.indexOf(lit))
      .toBe(line.findIndex((c) => ratioOf(c, DARK_BACKGROUND) >= CONTRAST_TARGET));
  });

  it('leaves a colour darker than the background alone when it already reads', () => {
    expect(lightenForContrast('#000000', '#ffffff')).toBe('#000000');
    expect(lightenForContrast('#1a365d', '#ffffff')).toBe('#1a365d');
  });

  it('gives white when even white cannot reach 4.5:1, rather than looping or throwing', () => {
    // A mid grey background: white against it is only about 3.2:1, so nothing can reach 4.5.
    expect(ratioOf('#ffffff', '#949494')).toBeLessThan(CONTRAST_TARGET);
    expect(lightenForContrast('#1a365d', '#949494')).toBe('#ffffff');
  });

  it('fails closed on a background it cannot read, rather than under-lightening quietly', () => {
    // The trap: treating an unreadable background as luminance 0. Black is the most GENEROUS
    // background there is, so the answer comes out UNDER-lightened -- and, worse, looks
    // considered. Measured before the fix: navy against 'rgba(42,65,99,1)' came back as #627690,
    // which does clear 4.5:1 against the black it had silently substituted but is only 2.218:1
    // against the panel actually behind it.
    const NOT_READ = 'rgba(42,65,99,1)'; // a real panel colour, in a spelling this does not take
    expect(parseColour(NOT_READ)).toBeNull();
    for (const background of [NOT_READ, undefined, null, '', 'navy', '#12345', {}, { r: 'a' }, 7]) {
      const lit = lightenForContrast('#1a365d', background);
      expect(`${String(background)} -> ${lit}`).toBe(`${String(background)} -> #ffffff`);
    }
    // Specifically not the old answer, and readable against the panel that was meant.
    expect(lightenForContrast('#1a365d', NOT_READ)).not.toBe('#627690');
    expect(ratioOf('#627690', '#2a4163')).toBeLessThan(CONTRAST_TARGET);
    expect(ratioOf(lightenForContrast('#1a365d', NOT_READ), '#2a4163'))
      .toBeGreaterThanOrEqual(CONTRAST_TARGET);
  });

  it('does not let a malformed channels object through as NaN', () => {
    // `{}` or `{r: 'a'}` would otherwise reach the arithmetic and come out NaN, which compares
    // false against everything -- turning "does it clear?" into "it never clears".
    expect(relativeLuminance({})).toBe(0);
    expect(relativeLuminance({ r: 'a', g: 'b', b: 'c' })).toBe(0);
    expect(relativeLuminance({ r: 0, g: 0, b: NaN })).toBe(0);
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 10);
    expect(Number.isNaN(contrastRatio({}, '#ffffff'))).toBe(false);
  });

  it('is a pure function of its arguments, computed afresh, never a stored table', () => {
    const once = lightenForContrast('#1a365d', DARK_BACKGROUND);
    const twice = lightenForContrast('#1a365d', DARK_BACKGROUND);
    expect(once).toBe(twice);
    // A different background gives a different answer, which a lookup table could not do.
    expect(lightenForContrast('#1a365d', '#000000')).not.toBe(once);
  });
});

describe('073 T008 getJournalTextStyle: colour', () => {
  it('shows every saved colour exactly as saved on White, unlightened', () => {
    for (const colour of Object.values(EVERY_COLOUR)) {
      expect(getJournalTextStyle(look({ textColour: colour }), 'white', white).color).toBe(colour);
    }
  });

  it('keeps the saved spelling on White, even an upper-case one', () => {
    expect(getJournalTextStyle(look({ textColour: '#1A365D' }), 'white', white).color)
      .toBe('#1A365D');
  });

  it('reaches 4.5:1 against the Dark card for every saved colour', () => {
    for (const [name, colour] of Object.entries(EVERY_COLOUR)) {
      const { color } = getJournalTextStyle(look({ textColour: colour }), 'dark', dark);
      expect(`${name} ${ratioOf(color, DARK_BACKGROUND) >= CONTRAST_TARGET}`).toBe(`${name} true`);
      expect(`${name} ${hueGap(hueOf(colour), hueOf(color)) <= hueTolerance(color)}`)
        .toBe(`${name} true`);
    }
  });

  it('lightens on Dark rather than leaving the saved colour where the saved colour is too dark',
    () => {
      for (const colour of Object.values(EVERY_COLOUR)) {
        expect(ratioOf(colour, DARK_BACKGROUND)).toBeLessThan(CONTRAST_TARGET);
        expect(getJournalTextStyle(look({ textColour: colour }), 'dark', dark).color)
          .not.toBe(colour);
      }
    });

  it('follows the theme when nothing was chosen (null means automatic)', () => {
    expect(getJournalTextStyle(look(), 'white', white).color).toBe(white.textLabel);
    expect(getJournalTextStyle(look(), 'dark', dark).color).toBe(dark.textLabel);
  });

  it('follows the theme for Black, which means automatic (FR-007)', () => {
    for (const black of ['#333333', '#333', '  #333333  ', '#333333'.toUpperCase()]) {
      expect(getJournalTextStyle(look({ textColour: black }), 'white', white).color)
        .toBe(white.textLabel);
      expect(getJournalTextStyle(look({ textColour: black }), 'dark', dark).color)
        .toBe(dark.textLabel);
    }
  });

  it('falls back to the theme for a value it cannot read, and never throws', () => {
    for (const bad of [undefined, '', 'blue', 'rgb(1,2,3)', '#12345', 0, true, {}, []]) {
      expect(() => getJournalTextStyle(look({ textColour: bad }), 'dark', dark)).not.toThrow();
      expect(getJournalTextStyle(look({ textColour: bad }), 'dark', dark).color)
        .toBe(dark.textLabel);
      expect(getJournalTextStyle(look({ textColour: bad }), 'white', white).color)
        .toBe(white.textLabel);
    }
  });

  it('never throws on a missing or malformed look', () => {
    for (const bad of [undefined, null, {}, 'nonsense', 7]) {
      expect(() => getJournalTextStyle(bad, 'dark', dark)).not.toThrow();
      expect(getJournalTextStyle(bad, 'dark', dark).color).toBe(dark.textLabel);
    }
  });

  it('measures against the background the caller names, when it is given one', () => {
    const onDeepPage = getJournalTextStyle(
      look({ textColour: '#1a365d' }), 'dark', dark, { backgroundColour: dark.background },
    ).color;
    const onCard = getJournalTextStyle(look({ textColour: '#1a365d' }), 'dark', dark).color;
    expect(ratioOf(onDeepPage, dark.background)).toBeGreaterThanOrEqual(CONTRAST_TARGET);
    // The page (#0a1424) is darker than the card (#16263f), so it needs less lightening.
    expect(onDeepPage).not.toBe(onCard);
  });

  it('falls back to the theme, loudly, when the caller names a background it cannot read', () => {
    // A caller's mistake, not a person's choice, so the guarantee must not degrade silently:
    // the theme's own colour (13:1 on the Dark card) and a warning in development.
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (const background of ['rgba(42,65,99,1)', 'navy', '', null, {}, 7]) {
        warn.mockClear();
        const { color } = getJournalTextStyle(
          look({ textColour: '#1a365d' }), 'dark', dark, { backgroundColour: background },
        );
        expect(`${String(background)} -> ${color}`)
          .toBe(`${String(background)} -> ${dark.textLabel}`);
        // Not the old answer, which read at 2.218:1 against the panel it was meant for.
        expect(color).not.toBe('#627690');
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toMatch(/journalLook/);
      }
    } finally {
      warn.mockRestore();
    }
  });

  it('says nothing when the background is fine, on either theme', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      getJournalTextStyle(look({ textColour: '#1a365d' }), 'dark', dark);
      getJournalTextStyle(look({ textColour: '#1a365d' }), 'white', white);
      // White never measures a background, so a bad one there is nothing to complain about.
      getJournalTextStyle(look({ textColour: '#1a365d' }), 'white', white,
        { backgroundColour: 'rgba(1,2,3,1)' });
      getJournalTextStyle(look(), 'dark', dark, { backgroundColour: 'rgba(1,2,3,1)' });
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('treats a theme that is not "dark" as White: an unknown theme name never lightens', () => {
    expect(getJournalTextStyle(look({ textColour: '#1a365d' }), 'light').color).toBe('#1a365d');
    expect(getJournalTextStyle(look({ textColour: '#1a365d' }), undefined).color).toBe('#1a365d');
  });

  it('uses the right palette when none is passed', () => {
    expect(getJournalTextStyle(look(), 'dark').color).toBe(dark.textLabel);
    expect(getJournalTextStyle(look(), 'white').color).toBe(white.textLabel);
  });
});

describe('073 T008 getJournalTextStyle: size', () => {
  it('matches the web\'s factors exactly (research R4)', () => {
    expect(TEXT_SIZE_SCALE).toEqual({ small: 0.875, medium: 1, large: 1.25 });
  });

  it('draws Medium at today\'s size, so nobody who never chose sees a change', () => {
    const base = getJournalTextStyle(look(), 'white', white);
    expect(base.fontSize).toBe(15);
    expect(getJournalTextStyle(look({ textSize: 'medium' }), 'white', white).fontSize).toBe(15);
  });

  it('draws Small at 0.875 and Large at 1.25 of today\'s size', () => {
    expect(getJournalTextStyle(look({ textSize: 'small' }), 'white', white).fontSize)
      .toBeCloseTo(15 * 0.875, 10);
    expect(getJournalTextStyle(look({ textSize: 'large' }), 'white', white).fontSize)
      .toBeCloseTo(15 * 1.25, 10);
  });

  it('scales the line height with the text so the lines do not collide', () => {
    const medium = getJournalTextStyle(look({ textSize: 'medium' }), 'white', white);
    const large = getJournalTextStyle(look({ textSize: 'large' }), 'white', white);
    expect(medium.lineHeight).toBe(22);
    expect(large.lineHeight / large.fontSize).toBeCloseTo(medium.lineHeight / medium.fontSize, 10);
  });

  it('scales from whatever base size the caller gives', () => {
    const { fontSize } = getJournalTextStyle(
      look({ textSize: 'large' }), 'white', white, { baseFontSize: 20, baseLineHeight: 28 },
    );
    expect(fontSize).toBeCloseTo(25, 10);
  });

  it('reads an unknown size as today\'s', () => {
    for (const bad of ['huge', '', null, undefined, 'SMALL', 12, {}]) {
      expect(getJournalTextStyle(look({ textSize: bad }), 'white', white).fontSize).toBe(15);
    }
  });
});

describe('073 T008 getJournalTextStyle: font', () => {
  it('scales Handwriting up by 1.25 and leaves the other four alone (research R4)', () => {
    expect(FONT_SCALE).toEqual({
      default: 1, serif: 1, monospace: 1, handwriting: 1.25, elegant: 1, bookserif: 1,
    });
  });

  it('applies the font scale on top of the size scale, not instead of it', () => {
    const large = getJournalTextStyle(
      look({ font: 'handwriting', textSize: 'large' }), 'white', white,
    );
    expect(large.fontSize).toBeCloseTo(15 * 1.25 * 1.25, 10);
    const small = getJournalTextStyle(
      look({ font: 'handwriting', textSize: 'small' }), 'white', white,
    );
    expect(small.fontSize).toBeCloseTo(15 * 0.875 * 1.25, 10);
  });

  it('gives each of the five fonts a family, with Default left to the system', () => {
    expect(getJournalTextStyle(look({ font: 'default' }), 'white', white).fontFamily)
      .toBeUndefined();
    for (const font of ['serif', 'monospace', 'handwriting', 'elegant']) {
      expect(typeof getJournalTextStyle(look({ font }), 'white', white).fontFamily)
        .toBe('string');
    }
  });

  it('reads an unknown font as Default, at Default\'s scale', () => {
    for (const bad of ['comic', '', null, undefined, 'Handwriting', 3, {}]) {
      const style = getJournalTextStyle(look({ font: bad }), 'white', white);
      expect(style.fontFamily).toBeUndefined();
      expect(style.fontSize).toBe(15);
    }
  });

  it('falls back to Default, scale and all, when the font has not loaded (FR-011)', () => {
    const style = getJournalTextStyle(
      look({ font: 'handwriting' }), 'white', white, { fontAvailable: () => false },
    );
    expect(style.fontFamily).toBeUndefined();
    expect(style.fontSize).toBe(15);
  });

  it('Book serif draws Source Serif 4 when available and Default until it has loaded (T012)', () => {
    const loaded = getJournalTextStyle(
      look({ font: 'bookserif' }), 'white', white, { fontAvailable: () => true },
    );
    expect(loaded.fontFamily).toBe('SourceSerif4');
    const notYet = getJournalTextStyle(
      look({ font: 'bookserif' }), 'white', white, { fontAvailable: () => false },
    );
    expect(notYet.fontFamily).toBeUndefined();
    expect(notYet.fontSize).toBe(15);
  });

  it('asks about the font actually chosen, and keeps a font that has loaded', () => {
    const asked = [];
    const style = getJournalTextStyle(
      look({ font: 'handwriting' }), 'white', white,
      { fontAvailable: (id) => { asked.push(id); return true; } },
    );
    expect(asked).toEqual(['handwriting']);
    expect(style.fontSize).toBeCloseTo(15 * 1.25, 10);
  });
});

describe('073 T008 getJournalTextStyle: the shape it hands back', () => {
  it('returns only keys React Native understands as text style', () => {
    const style = getJournalTextStyle(
      look({ font: 'handwriting', textSize: 'large', textColour: '#800020' }), 'dark', dark,
    );
    expect(Object.keys(style).sort()).toEqual(['color', 'fontFamily', 'fontSize', 'lineHeight']);
  });

  it('never mutates the look it was handed', () => {
    const given = look({ font: 'handwriting', textSize: 'large', textColour: '#800020' });
    const copy = { ...given };
    getJournalTextStyle(given, 'dark', dark);
    expect(given).toEqual(copy);
  });
});

// 073 T013: the six colours the phone offers, and the three answers the Journal look screen
// needs about a saved colour -- is it one of them, is it "automatic", and what is stored for it.
describe('073 T013 TEXT_COLOUR_SWATCHES', () => {
  // eslint-disable-next-line global-require
  const { TEXT_COLOUR_SWATCHES, isAutomaticTextColour } = require('../journalLook');

  it('is exactly the web\'s own six presets, in the same order and the same values', () => {
    // `foot-print-web/src/components/JournalCustomizationSidebar.jsx`, `colorPresets`
    // (`origin/release/1.0`). Written out here rather than imported so a change on either side
    // has to be made deliberately on both, which is the whole point of the two agreeing.
    expect(TEXT_COLOUR_SWATCHES.map((s) => [s.id, s.colour, s.name])).toEqual([
      ['black', '#333333', 'Black'],
      ['navy', '#1a365d', 'Navy'],
      ['brown', '#5d4037', 'Brown'],
      ['maroon', '#800020', 'Maroon'],
      ['forest', '#2d5a27', 'Forest'],
      ['purple', '#4a148c', 'Purple'],
    ]);
  });

  it('has Black first, and Black is the automatic one', () => {
    expect(isAutomaticTextColour(TEXT_COLOUR_SWATCHES[0].colour)).toBe(true);
    TEXT_COLOUR_SWATCHES.slice(1).forEach((swatch) => {
      expect(isAutomaticTextColour(swatch.colour)).toBe(false);
    });
  });
});

describe('073 T013 sameColour', () => {
  const { sameColour } = require('../journalLook'); // eslint-disable-line global-require

  it('matches the same colour however it is spelled', () => {
    expect(sameColour('#1A365D', '#1a365d')).toBe(true);
    expect(sameColour(' #333333 ', '#333')).toBe(true);
  });

  it('does not match two different colours', () => {
    expect(sameColour('#1a365d', '#800020')).toBe(false);
  });

  it('treats anything it cannot read as matching nothing, not even itself', () => {
    expect(sameColour(null, null)).toBe(false);
    expect(sameColour('rebeccapurple', 'rebeccapurple')).toBe(false);
    expect(sameColour('#1a365d', undefined)).toBe(false);
  });
});

describe('073 T013 isAutomaticTextColour / textColourForAccount', () => {
  const { isAutomaticTextColour, textColourForAccount } = require('../journalLook'); // eslint-disable-line global-require

  it('null, Black and anything unreadable are automatic', () => {
    expect(isAutomaticTextColour(null)).toBe(true);
    expect(isAutomaticTextColour('#333333')).toBe(true);
    expect(isAutomaticTextColour('#333')).toBe(true);
    expect(isAutomaticTextColour('rgb(51,51,51)')).toBe(true);
  });

  it('any other colour is not automatic', () => {
    expect(isAutomaticTextColour('#1a365d')).toBe(false);
    expect(isAutomaticTextColour('#7b2d8e')).toBe(false);
  });

  it('stores automatic as null, the way the web stores its own Black', () => {
    expect(textColourForAccount(null)).toBeNull();
    expect(textColourForAccount('#333333')).toBeNull();
  });

  it('stores any other colour, including one the six swatches do not offer (FR-014)', () => {
    expect(textColourForAccount('#1a365d')).toBe('#1a365d');
    expect(textColourForAccount(' #7b2d8e ')).toBe('#7b2d8e');
  });

  // 073 T013 fix round 1 (I3): this module READS more spellings than the save route ACCEPTS
  // (`^#[0-9A-Fa-f]{6}$` on the Hub). An account holding one of the others would otherwise have
  // had every save from the Journal look screen refused with a 400 -- a font-only one included
  // -- until the person picked a swatch and destroyed their colour, which is FR-014's loss
  // arrived at from the other side.
  it('writes every colour in the one spelling the save route accepts', () => {
    expect(textColourForAccount('#a3f')).toBe('#aa33ff');       // three digits
    expect(textColourForAccount('7b2d8e')).toBe('#7b2d8e');     // no leading #
    expect(textColourForAccount('#1A365D')).toBe('#1a365d');    // capitals
    expect(textColourForAccount(' #A3F ')).toBe('#aa33ff');     // all three at once
  });

  it('every answer it gives matches the backend\'s own pattern, or is null', () => {
    const CONTRACT = /^#[0-9A-Fa-f]{6}$/; // SettingsController.UpdateLookSettings
    ['#a3f', '7b2d8e', '#1A365D', ' #A3F ', '#1a365d', '#4a148c']
      .forEach((value) => expect(textColourForAccount(value)).toMatch(CONTRACT));
    ['#333', '#333333', null, undefined, 'rebeccapurple', '']
      .forEach((value) => expect(textColourForAccount(value)).toBeNull());
  });
});
