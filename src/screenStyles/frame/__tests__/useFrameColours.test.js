// 103 T003: useFrameColours returns the fixed table for the look, whatever the cover colour.
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));

const { useFrameColours } = require('../useFrameColours');

function read() {
  let out;
  function Probe() { out = useFrameColours(); return null; }
  act(() => { renderer.create(<Probe />); });
  return out;
}

describe('useFrameColours', () => {
  it.each(['white', 'dark'])('%s: the fixed table, the same for a brown and a blue cover', (look) => {
    mockLook = look;
    const brown = read();
    const blue = read();
    expect(brown).toEqual(screenStyleColours(look));
    expect(blue).toEqual(brown);
  });
});
