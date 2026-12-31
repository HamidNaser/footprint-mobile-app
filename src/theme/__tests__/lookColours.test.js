/**
 * 084 T005: `lookColours` is an exact port of the website's `src/utils/lookColours.js`
 * (`origin/release/1.0` of foot-print-web). Every expected value below was produced by running
 * the website's own function in node, not worked out by hand (SC-002, US3 acceptance 1).
 */
import { lookColours, DEFAULT_LOOK_COLOUR, MIN_CONTRAST } from '../lookColours';

// accent -> the website's full answer.
const WEB = {
  '#0066ad': { base: '#0066ad', button: '#0066ad', hover: '#005a98', light: '#e0edf5', onButton: '#ffffff', onWhite: '#0066ad' },
  '#6a2c09': { base: '#6a2c09', button: '#6a2c09', hover: '#5d2708', light: '#ede6e1', onButton: '#ffffff', onWhite: '#6a2c09' },
  '#98582c': { base: '#98582c', button: '#98582c', hover: '#864d27', light: '#f3ebe6', onButton: '#ffffff', onWhite: '#98582c' },
  '#b97c46': { base: '#b97c46', button: '#b97c46', hover: '#b27743', light: '#f7efe9', onButton: '#1a1a1a', onWhite: '#946338' },
  '#1f4ba0': { base: '#1f4ba0', button: '#1f4ba0', hover: '#1b428d', light: '#e4e9f4', onButton: '#ffffff', onWhite: '#1f4ba0' },
  '#8b2008': { base: '#8b2008', button: '#8b2008', hover: '#7a1c07', light: '#f1e4e1', onButton: '#ffffff', onWhite: '#8b2008' },
  '#a93b05': { base: '#a93b05', button: '#a93b05', hover: '#953404', light: '#f5e7e1', onButton: '#ffffff', onWhite: '#a93b05' },
  '#94210a': { base: '#94210a', button: '#94210a', hover: '#821d09', light: '#f2e4e2', onButton: '#ffffff', onWhite: '#94210a' },
  '#005cb1': { base: '#005cb1', button: '#005cb1', hover: '#00519c', light: '#e0ebf6', onButton: '#ffffff', onWhite: '#005cb1' },
  '#0945aa': { base: '#0945aa', button: '#0945aa', hover: '#083d96', light: '#e1e9f5', onButton: '#ffffff', onWhite: '#0945aa' },
  '#7a510f': { base: '#7a510f', button: '#7a510f', hover: '#6b470d', light: '#efeae2', onButton: '#ffffff', onWhite: '#7a510f' },
  // A mid-tone: the button is darkened until white writing can be read on it.
  '#a67103': { base: '#a67103', button: '#9f6c03', hover: '#8c5f03', light: '#f4eee1', onButton: '#ffffff', onWhite: '#926303' },
  '#074b7c': { base: '#074b7c', button: '#074b7c', hover: '#06426d', light: '#e1e9ef', onButton: '#ffffff', onWhite: '#074b7c' },
  '#7b350e': { base: '#7b350e', button: '#7b350e', hover: '#6c2f0c', light: '#efe7e2', onButton: '#ffffff', onWhite: '#7b350e' },
  '#792c10': { base: '#792c10', button: '#792c10', hover: '#6a270e', light: '#efe6e2', onButton: '#ffffff', onWhite: '#792c10' },
  '#642103': { base: '#642103', button: '#642103', hover: '#581d03', light: '#ece4e1', onButton: '#ffffff', onWhite: '#642103' },
  '#014bac': { base: '#014bac', button: '#014bac', hover: '#014297', light: '#e1e9f5', onButton: '#ffffff', onWhite: '#014bac' },
  '#20397d': { base: '#20397d', button: '#20397d', hover: '#1c326e', light: '#e4e7ef', onButton: '#ffffff', onWhite: '#20397d' },
  '#053350': { base: '#053350', button: '#053350', hover: '#042d46', light: '#e1e7ea', onButton: '#ffffff', onWhite: '#053350' },
  '#831917': { base: '#831917', button: '#831917', hover: '#731614', light: '#f0e3e3', onButton: '#ffffff', onWhite: '#831917' },
  // Today's blue, and other shapes of input.
  '#2B7DE9': { base: '#2b7de9', button: '#2874d9', hover: '#2366bf', light: '#e6effc', onButton: '#ffffff', onWhite: '#256ac6' },
  '#d9cbb0': { base: '#d9cbb0', button: '#d9cbb0', hover: '#bfb39b', light: '#faf9f6', onButton: '#1a1a1a', onWhite: '#7a7263' },
  '#fff': { base: '#ffffff', button: '#ffffff', hover: '#e0e0e0', light: '#ffffff', onButton: '#1a1a1a', onWhite: '#757575' },
  '#000000': { base: '#000000', button: '#000000', hover: '#000000', light: '#e0e0e0', onButton: '#ffffff', onWhite: '#000000' },
  '#5a3a26': { base: '#5a3a26', button: '#5a3a26', hover: '#4f3321', light: '#ebe7e5', onButton: '#ffffff', onWhite: '#5a3a26' },
  '#9a9a9a': { base: '#9a9a9a', button: '#9a9a9a', hover: '#888888', light: '#f3f3f3', onButton: '#1a1a1a', onWhite: '#6f6f6f' },
};

describe('lookColours (port of the website)', () => {
  it.each(Object.entries(WEB))('%s gives the website\'s answer', (accent, expected) => {
    expect(lookColours(accent)).toEqual(expected);
  });

  it.each(Object.entries(WEB))('%s: the button colour is what the cover colour uses', (accent, expected) => {
    expect(lookColours(accent).button).toBe(expected.button);
  });

  it.each([null, undefined, '', 'nope', 42, '#12'])('%p reads as today\'s blue, as on the website', (accent) => {
    expect(lookColours(accent)).toEqual(WEB['#2B7DE9']);
  });

  it('exports the website\'s default colour and contrast floor', () => {
    expect(DEFAULT_LOOK_COLOUR).toBe('#2B7DE9');
    expect(MIN_CONTRAST).toBe(4.5);
  });

  it('accepts a hex without the hash', () => {
    expect(lookColours('0066ad').button).toBe('#0066ad');
  });
});
