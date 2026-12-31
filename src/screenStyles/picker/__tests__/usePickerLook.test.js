// 103 T003: usePickerLook is the fixed picker subset for the look, whatever the cover colour.
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
let mockCover = '#5a3a26';

jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

const { usePickerLook } = require('../usePickerLook');

function read() {
  let out;
  function Probe() { out = usePickerLook(); return null; }
  act(() => { renderer.create(<Probe />); });
  return out;
}

describe('usePickerLook', () => {
  it.each(['white', 'dark'])('%s: accent, panel text and picker colours are fixed', (look) => {
    mockLook = look;
    mockCover = '#5a3a26';
    const brown = read();
    mockCover = '#0066ad';
    const blue = read();
    const f = screenStyleColours(look);
    expect(brown).toEqual({ c: f.te.chosenEdge, text: f.panel.text, ...f.picker });
    expect(blue).toEqual(brown);
  });
});
