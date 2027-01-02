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
