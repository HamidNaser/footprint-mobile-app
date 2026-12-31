/** 088 T006 -- StarButton `glyphStyle`, and `starFor`'s fourth argument that carries it. */
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'nadia' }, accessToken: 'tok' }),
}));
jest.mock('../../services/HomeService', () => ({
  getConnections: jest.fn(async () => ({ self: 'nadia', family: ['omar'], friends: [] })),
  getFavourites: jest.fn(async () => []),
  setFavourite: jest.fn(),
  subscribeFavourites: jest.fn(() => () => {}),
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import StarButton from '../StarButton';
import { useConnectionStars } from '../../hooks/useConnectionStars';

global.IS_REACT_ACT_ENVIRONMENT = true;

const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const glyphStyleOf = (tree) => flat(tree.root.findByType(Text).props.style);

describe('StarButton glyphStyle', () => {
  const render = (props) => {
    let tree;
    act(() => { tree = renderer.create(<StarButton starred={false} onPress={() => {}} {...props} />); });
    return tree;
  };

  it('applies glyphStyle after the default glyph styles', () => {
    const style = glyphStyleOf(render({ starred: true, glyphStyle: { fontSize: 17, color: '#abcdef' } }));
    expect(style.fontSize).toBe(17);
    expect(style.color).toBe('#abcdef');
  });

  it('is unchanged when glyphStyle is absent', () => {
    const style = glyphStyleOf(render({}));
    expect(style.fontSize).toBe(22);
  });
});

describe('useConnectionStars starFor', () => {
  it('passes glyphStyle through as the fourth argument', async () => {
    let starFor;
    const Probe = () => { starFor = useConnectionStars(); return null; };
    await act(async () => { renderer.create(<Probe />); });
    const el = starFor('omar', 'Omar', undefined, { fontSize: 17 });
    expect(el.props.glyphStyle).toEqual({ fontSize: 17 });
    expect(starFor('omar', 'Omar').props.glyphStyle).toBeUndefined();
  });
});
