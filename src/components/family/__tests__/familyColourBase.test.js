/**
 * 078 T010: the phone's Family takes its household colours from `palette.primary`, read through
 * `useLook()`, by calling `householdColour` directly (FR-008, FR-009, US2 acceptance 5).
 *
 * T037 wires the colours into the screen. What can be checked now is the contract that wiring must
 * keep: a Family-only piece reading the look gets the primary blue as colour 0's base on both looks,
 * and no file of Family's own (the Family components, the colour module) holds a colour of its own.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { Text } from 'react-native';
import { useLook } from '../../../theme/LookProvider';
import { householdColour, householdTint } from '../../../theme/householdColours';
import { white, dark } from '../../../theme/palettes';
import { contrastRatio } from '../../../theme/journalLook';
import { renderLook, unmountAll } from '../../../theme/testing/lookKit';

const SRC = path.resolve(__dirname, '../../..');

// A tiny Family-only piece written the way Family must write it: base and surface from useLook(),
// householdColour called directly, no extra hook.
function Probe({ index }) {
  const { palette } = useLook();
  const colour = householdColour(palette.primary, index, palette.surface);
  const tint = householdTint(colour, palette.surface);
  return <Text colour={colour} tint={tint} base={palette.primary}>x</Text>;
}

describe('Family household colours: the base is palette.primary (078 T010)', () => {
  afterEach(unmountAll);

  it.each([['white', white], ['dark', dark]])('on %s, a piece reading useLook() gets its colours from palette.primary', async (look, p) => {
    const tree = await renderLook(<Probe index={0} />, look);
    const t = tree.root.findByType(Text);
    expect(t.props.base).toBe(p.primary);
    expect(t.props.colour).toBe(householdColour(p.primary, 0, p.surface));
    expect(t.props.tint).toBe(householdTint(t.props.colour, p.surface));
    expect(contrastRatio('#ffffff', t.props.colour)).toBeGreaterThanOrEqual(4.5);
  });

  it('the next households use the hue steps, not other bases', async () => {
    const tree = await renderLook(<Probe index={1} />, 'white');
    expect(tree.root.findByType(Text).props.colour).toBe(householdColour(white.primary, 1, white.surface));
    expect(tree.root.findByType(Text).props.colour).not.toBe(householdColour(white.primary, 0, white.surface));
  });

  it('no Family file or the colour module holds a hard-coded colour of its own', () => {
    const dir = path.join(SRC, 'components/family');
    const files = [
      path.join(SRC, 'theme/householdColours.js'),
      ...fs.readdirSync(dir).filter((f) => /\.jsx?$/.test(f)).map((f) => path.join(dir, f)),
    ];
    expect(files.length).toBeGreaterThan(1);
    // block comments, then any // that follows whitespace or starts a line (so http:// in a string stays)
    const code = (f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
    const found = files.flatMap((f) => (code(f).match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|['"]white['"]/g) || [])
      // the colour module's default surface (white) and its all-fail fallback (black) are the only literals
      .filter((m) => !(f.endsWith('householdColours.js') && ['#ffffff', '#000000'].includes(m)))
      .map((m) => `${path.basename(f)}: ${m}`));
    expect(found).toEqual([]);
  });

  it('the colour module reads only the White primary from palettes and takes the base as an argument', () => {
    const src = fs.readFileSync(path.join(SRC, 'theme/householdColours.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // palettes is imported only for the White primary used when the base is unreadable
    expect(src.match(/from ['"]\.\/palettes['"]/g)).toHaveLength(1);
    expect(src).toMatch(/import \{ white as whitePalette \} from '\.\/palettes'/);
    expect(src).not.toMatch(/useLook/);
  });
});
