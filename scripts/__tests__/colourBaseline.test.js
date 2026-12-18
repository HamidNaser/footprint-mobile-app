// 059 T002: the extractor behind src/theme/__tests__/whiteBaseline.json.
const { normaliseColour, extractColours } = require('../colourBaseline');

describe('normaliseColour', () => {
  it.each([
    ['#FFF', '#ffffff'],
    ['#FFFFFF', '#ffffff'],
    ['#0008', '#00000088'],
    ['white', '#ffffff'],
    ['gray', '#808080'],
    ['transparent', 'transparent'],
    ['rgba(0, 0, 0, .50)', 'rgba(0,0,0,0.5)'],
    ['RGB(1,2,3)', 'rgb(1,2,3)'],
  ])('%s -> %s', (input, out) => expect(normaliseColour(input)).toBe(out));

  it('returns null for things that are not colours', () => {
    expect(normaliseColour('hello')).toBeNull();
    expect(normaliseColour('#12345')).toBeNull();
    expect(normaliseColour(undefined)).toBeNull();
  });
});

describe('extractColours', () => {
  const src = `
    // a comment naming #abcdef and 'white' is not a colour use
    /* nor is rgba(1, 2, 3, 0.5) here */
    const s = StyleSheet.create({ a: { color: '#333', borderColor: 'transparent' } });
    const t = \`1px solid #E0E0E0\`;
    const shade = \`\${base}33\`;
    export default () => <View style={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}><Text>white paper, it's red</Text><Bar tint="gray" label="the white house" /></View>;
  `;
  const { colours, dynamic } = extractColours(src);

  it('reads colours from string values only, normalised', () => {
    expect(colours).toEqual(['#333333', '#808080', '#e0e0e0', 'rgba(0,0,0,0.4)', 'transparent']);
  });

  it('lists run-time colours separately', () => {
    expect(dynamic).toEqual(['${…}33']);
  });
});

describe('implicitColours (059 T009)', () => {
  // eslint-disable-next-line global-require
  const { implicitColours } = require('../colourBaseline');

  it('records the colours AppNavigator draws through React Navigation\'s DefaultTheme', () => {
    // eslint-disable-next-line global-require
    const { DefaultTheme } = require('@react-navigation/native');
    const implicit = implicitColours();
    const nav = implicit['src/navigation/AppNavigator.js'];
    expect(nav.from).toMatch(/DefaultTheme/);
    expect(nav.colours).toEqual(Object.values(DefaultTheme.colors).map(normaliseColour).sort());
  });
});
