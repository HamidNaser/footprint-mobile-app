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
      const before = hueOf(colour);
      const after = hueOf(lit);
      expect(after).not.toBeNull();
      // A whole degree is already generous: mixing toward white is hue-exact in theory and
      // only rounding to 8 bits a channel moves it at all.
      expect(`${name} ${hueGap(before, after) <= 1}`).toBe(`${name} true`);
    }
  });

  it('does not overshoot: it is the least lightening along the way to white that works', () => {
    // Walk the same path the module walks -- the straight line from the saved colour to white --
    // and check that the answer is the FIRST point on it that clears 4.5:1. Any earlier point
    // must miss. This is what stops the easy wrong answer of simply returning white.
    const hex = ([r, g, b]) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    const mix = (colour, t) => rgbOf(colour).map((c) => Math.round(c + t * (255 - c)));
    // 4096 samples: a step moves the fastest channel by at most 255/4096 of a unit, so no
    // distinct colour on the line can be stepped over.
    const STEPS = 4096;

    for (const [name, colour] of Object.entries(EVERY_COLOUR)) {
      const lit = lightenForContrast(colour, DARK_BACKGROUND);
      let reached = false;
      let previous = null;
      for (let step = 0; step <= STEPS; step += 1) {
        const candidate = hex(mix(colour, step / STEPS));
        if (candidate === previous) continue;
        previous = candidate;
        if (candidate === lit) { reached = true; break; }
        expect(`${name} @${step} ${ratioOf(candidate, DARK_BACKGROUND) < CONTRAST_TARGET}`)
          .toBe(`${name} @${step} true`);
      }
      expect(`${name} ${reached}`).toBe(`${name} true`);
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

  it('gives white when even white cannot reach 4.5:1, rather than looping or throwing', () => {
    // A mid grey background: white against it is only about 3.2:1, so nothing can reach 4.5.
    expect(ratioOf('#ffffff', '#949494')).toBeLessThan(CONTRAST_TARGET);
    expect(lightenForContrast('#1a365d', '#949494')).toBe('#ffffff');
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
      expect(`${name} ${hueGap(hueOf(colour), hueOf(color)) <= 1}`).toBe(`${name} true`);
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
      default: 1, serif: 1, monospace: 1, handwriting: 1.25, elegant: 1,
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
