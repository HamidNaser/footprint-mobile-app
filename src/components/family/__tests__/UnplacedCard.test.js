/** 072 T018: the "Family, connection not known yet" card (screen 16, US5). */
jest.mock('../../../services/RequestsService', () => ({ findFamilyLink: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import UnplacedCard from '../UnplacedCard';

global.IS_REACT_ACT_ENVIRONMENT = true;
const rana = { id: 'box1', name: 'Aunt Rana', addedByHand: true, hasAccount: false, ownerId: 'u-mira' };
const sami = { id: 'user:u-sami', name: 'Sami Sample', addedByHand: false, hasAccount: true, linkedUserId: 'u-sami' };
const mount = (props) => { let r; act(() => { r = renderer.create(<UnplacedCard onPlace={jest.fn()} onPlaceAccount={jest.fn()} {...props} />); }); return r; };
const text = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join(' | ');
const find = (r, id) => r.root.findAll((n) => n.props?.testID === id);

describe('UnplacedCard', () => {
  it('shows nothing when nobody is unplaced (US5.3)', () => {
    expect(mount({ people: [] }).toJSON()).toBeNull();
    expect(mount({ people: undefined }).toJSON()).toBeNull();
  });

  it('is titled and lists each unplaced person (US5.1)', () => {
    const r = mount({ people: [rana, sami] });
    expect(text(r)).toContain('Family, connection not known yet');
    expect(text(r)).toContain('Aunt Rana');
    expect(text(r)).toContain('Added by hand, no account');
    expect(text(r)).toContain('Sami Sample');
  });

  it('Place in the tree on a hand box the viewer owns asks to place it', () => {
    const onPlace = jest.fn();
    const r = mount({ people: [rana], viewerId: 'u-mira', onPlace });
    act(() => { find(r, 'unplaced-place-box1')[0].props.onPress(); });
    expect(onPlace).toHaveBeenCalledWith(rana);
  });

  it('a hand box another person added is listed without the button', () => {
    const r = mount({ people: [{ ...rana, ownerId: 'u-other' }], viewerId: 'u-mira' });
    expect(text(r)).toContain('Aunt Rana');
    expect(find(r, 'unplaced-place-box1')).toHaveLength(0);
  });

  it('a person with an account leads to the change-word flow, not to placing', () => {
    const onPlace = jest.fn(); const onPlaceAccount = jest.fn();
    const r = mount({ people: [sami], viewerId: 'u-mira', onPlace, onPlaceAccount });
    act(() => { find(r, 'unplaced-place-user:u-sami')[0].props.onPress(); });
    expect(onPlaceAccount).toHaveBeenCalledWith(sami);
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('read-only (someone else family) shows the list with no buttons', () => {
    const r = mount({ people: [rana, sami], viewerId: 'u-mira', readOnly: true });
    expect(text(r)).toContain('Aunt Rana');
    expect(find(r, 'unplaced-place-box1')).toHaveLength(0);
    expect(find(r, 'unplaced-place-user:u-sami')).toHaveLength(0);
  });
});

describe('UnplacedCard faces (078)', () => {

  it('shows each person as a drawn face with a ring, never letters or initials (FR-001, FR-002)', () => {
    const r = mount({ people: [rana, sami] });
    const faces = find(r, 'family-face').filter((n) => typeof n.type === 'string');
    expect(faces).toHaveLength(2);
    expect(r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')))
      .not.toEqual(expect.arrayContaining(['AR', 'SS', 'A', 'S']));
    const ring = faces[0].props.style.flat ? faces[0].props.style.flat(Infinity) : [].concat(faces[0].props.style);
    expect(ring.some((s) => s && s.width >= 48 && s.width <= 64 && s.borderColor)).toBe(true);
  });
});
