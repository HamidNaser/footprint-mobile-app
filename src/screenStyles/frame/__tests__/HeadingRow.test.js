// 126 T002: HeadingRow `plain` draws its note as a second line under the title.
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }) => <T>{name}</T> };
});

const { HeadingRow } = require('../HeadingRow');

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const byId = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

describe.each(['white', 'dark'])('126 T002 HeadingRow plain note (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('plain + note: a second line under the title, 13/17, marginTop 2, secondary colour', () => {
    const tree = mount(<HeadingRow plain title="Your family" note="8 people" />);
    const note = byId(tree, 'heading-row-note')[0];
    expect(note.props.children).toBe('8 people');
    expect(flat(note.props.style)).toMatchObject({
      fontSize: 13, lineHeight: 17, marginTop: 2, color: screenStyleColours(look).panel.secondary,
    });
    expect(flat(note.props.style).opacity).toBeUndefined();
    // The note comes after the title in the row's own column.
    const ids = tree.root.findAll((n) => typeof n.type === 'string' && /^heading-row-(title|note)$/.test(n.props.testID)).map((n) => n.props.testID);
    expect(ids).toEqual(['heading-row-title', 'heading-row-note']);
  });

  it('without plain: the note is unchanged (11, marginTop 1, text colour at .75)', () => {
    const tree = mount(<HeadingRow title="Your family" note="8 people" />);
    expect(flat(byId(tree, 'heading-row-note')[0].props.style)).toMatchObject({
      fontSize: 11, marginTop: 1, color: screenStyleColours(look).panel.text, opacity: 0.75,
    });
  });
});

// 126 T006: `largeTitle` (the Everyone toolbar, FR-003) draws the plain title at 16/21 semibold.
describe.each(['white', 'dark'])('126 T006 HeadingRow plain largeTitle (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('plain + largeTitle: the title is 16/21 semibold in the text colour, sentence case, the note still under it', () => {
    const tree = mount(<HeadingRow plain largeTitle title="Your family" note="8 people" />);
    const title = flat(byId(tree, 'heading-row-title')[0].props.style);
    expect(title).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600', color: screenStyleColours(look).panel.text });
    expect(title.textTransform).toBeUndefined();
    expect(title.letterSpacing).toBeUndefined();
    expect(flat(byId(tree, 'heading-row-note')[0].props.style)).toMatchObject({ fontSize: 13, lineHeight: 17, marginTop: 2 });
  });

  it('plain without largeTitle: the title stays 15/20', () => {
    const tree = mount(<HeadingRow plain title="Your family" />);
    expect(flat(byId(tree, 'heading-row-title')[0].props.style)).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600' });
  });
});

// 126 final review fix 1 (FR-003): with `largeTitle` the toolbar wraps at large text. The text block
// has a basis of 110 x fontScale, so on a 320 phone at normal text the three buttons stay beside the
// title, and at large text the cluster moves below it. Without `largeTitle` the row is unchanged.
describe('126 final fix 1 HeadingRow largeTitle wraps at large text', () => {
  const { Dimensions } = require('react-native');
  let dims;
  const at = (fontScale) => dims.mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
  const rowOf = (tree) => flat(byId(tree, 'heading-row')[0].props.style);
  const textBlockOf = (tree) => flat(byId(tree, 'heading-row-title')[0].parent.parent.props.style);
  const ACTIONS = [
    { label: 'Add', renderIcon: () => null, onPress: () => {} },
    { label: 'Invite', renderIcon: () => null, onPress: () => {} },
    { label: 'Requests', renderIcon: () => null, onPress: () => {} },
  ];
  beforeEach(() => { mockLook = 'white'; dims = jest.spyOn(Dimensions, 'get'); });
  afterEach(() => dims.mockRestore());

  it('largeTitle: the row wraps and the text block grows, shrinks, minWidth 0, basis 110 at normal text', () => {
    at(1);
    const tree = mount(<HeadingRow plain largeTitle title="Your family" note="8 people" actions={ACTIONS} />);
    expect(rowOf(tree)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(textBlockOf(tree)).toMatchObject({ flexGrow: 1, flexShrink: 1, minWidth: 0, flexBasis: 110 });
    // 320 - 2 x 12 inset = 296; three 32 buttons with 9 gaps (114) and the row's gap 9 leave 173 >= 110: inline.
    expect(110 + 9 + (3 * 32 + 2 * 9)).toBeLessThanOrEqual(296);
    // The cluster keeps its order and its targets.
    const labels = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button').map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(['Add', 'Invite', 'Requests']);
  });

  it('largeTitle: the basis grows with fontScale, so at large text the cluster wraps below', () => {
    at(2);
    const tree = mount(<HeadingRow plain largeTitle title="Your family" actions={ACTIONS} />);
    expect(textBlockOf(tree).flexBasis).toBe(220);
    expect(220 + 9 + (3 * 32 + 2 * 9)).toBeGreaterThan(296);
  });

  it('without largeTitle: no wrap and the text block is flex 1 as before', () => {
    at(2);
    const tree = mount(<HeadingRow plain title="Your family" actions={ACTIONS} />);
    expect(rowOf(tree).flexWrap).toBeUndefined();
    const text = textBlockOf(tree);
    expect(text).toEqual({ flex: 1 });
  });
});
