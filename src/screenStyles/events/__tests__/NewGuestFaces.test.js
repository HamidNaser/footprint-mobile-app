// 096 T004 (FR-012, FR-019, US1-4): the New guest faces: up to 4, then "+N", each ringed in the
// colour of that guest's answer, 26px with a 2px ring, overlapping 8px; "No guests yet" at none.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';
import { palettes } from '../../../theme/palettes';
import { statusMeta } from '../../../data/eventsData';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));

const { NewGuestFaces } = require('../NewGuestFaces');

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const styleOf = (node) => StyleSheet.flatten(node.props.style) || {};
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textsOf = (t) => t.root.findAll((n) => n.type === Text)
  .map((n) => [].concat(n.props.children).flat(3).join(''));
const guests = (statuses) => statuses.map((status, i) => ({ id: `g${i}`, name: `Guest ${i}`, status }));

describe.each(['white', 'dark'])('NewGuestFaces (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('shows up to four faces then +N', () => {
    const t = mount(<NewGuestFaces guests={guests(['going', 'going', 'maybe', 'declined', 'invited'])} />);
    expect(hosts(t, 'guest-face')).toHaveLength(4);
    expect(textsOf(t)).toContain('+1');
  });

  it('shows four faces and no +N for exactly four guests', () => {
    const t = mount(<NewGuestFaces guests={guests(['going', 'going', 'maybe', 'invited'])} />);
    expect(hosts(t, 'guest-face')).toHaveLength(4);
    expect(textsOf(t).some((s) => s.startsWith('+'))).toBe(false);
  });

  it('rings each face in the colour of that guest\'s answer, 26px, 2px, overlapping 8px', () => {
    const statuses = ['going', 'maybe', 'declined', 'invited'];
    const t = mount(<NewGuestFaces guests={guests(statuses)} />);
    const faces = hosts(t, 'guest-face');
    faces.forEach((f, i) => {
      const s = styleOf(f);
      expect(s.borderColor).toBe(statusMeta(statuses[i], palettes[look]).color);
      expect(s.borderWidth).toBe(2);
      expect(s.width).toBe(26);
      expect(s.height).toBe(26);
      expect(s.marginLeft || 0).toBe(i === 0 ? 0 : -8);
    });
  });

  it('shows No guests yet, quiet 11.5, when there are none', () => {
    const t = mount(<NewGuestFaces guests={[]} />);
    expect(hosts(t, 'guest-face')).toHaveLength(0);
    const node = t.root.findAll((n) => n.type === Text && textsOf({ root: { findAll: () => [n] } })[0] === 'No guests yet')[0];
    const s = styleOf(node);
    expect(s.fontSize).toBe(11.5);
    expect(s.color).toBe(screenStyleColours(look, '#0066ad').te.quiet);
  });
});
