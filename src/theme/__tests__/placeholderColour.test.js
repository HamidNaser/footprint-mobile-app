// 059 T022 fix round 1: White leaves a placeholder's colour to the platform (FR-002 on Android).
import { placeholderColour } from '../placeholderColour';
import { palettes } from '../palettes';

describe('placeholderColour', () => {
  it('is undefined on White, so iOS and Android each keep their own default hint colour', () => {
    expect(placeholderColour({ look: 'white', palette: palettes.white })).toBeUndefined();
  });
  it('is the Dark placeholder role on Dark', () => {
    expect(placeholderColour({ look: 'dark', palette: palettes.dark })).toBe(palettes.dark.placeholderSystem);
    expect(palettes.dark.placeholderSystem).toBe('#7a8ea8');
  });
  it('treats an unknown look as White', () => {
    expect(placeholderColour({ look: 'sepia', palette: palettes.white })).toBeUndefined();
  });
});
