/**
 * 079 T030 -- a long place name on the phone at 390 points wide (SC-007, US3 acceptance 2).
 *
 * A 60-character name, four faces and "+N" at the right end of the row: the name wraps and is
 * never cut off, and the face cluster never covers or squeezes it off the row.
 *
 * Jest has no layout engine, so the test checks the two things that decide this:
 *  1. nothing can cut the name: no line limit on it, no fixed height and no clipping on the row or
 *     its text column, the text column takes the room left (flex 1, may shrink to it), and the
 *     faces are an ordinary item after it in the row (not laid over it, never shrinking);
 *  2. the room left really is room: at 390 points, with the screen's padding, the deepest indent,
 *     the city tray's padding (079 T034, read from the real tray), the selected card's padding,
 *     the picture and the faces taken off, the name keeps at least MIN_NAME_WIDTH points --
 *     enough for a long word to sit on one line.
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});

jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style }) };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { renderLook, unmountAll } from '../../../theme/testing/lookKit';
import PlaceCard, { PlaceTray } from '../PlaceCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

afterEach(unmountAll);

// The phone width the spec names (SC-007), and what the Places screen puts around a card:
// `placesListContent` padding 16 each side, and the deepest indent (Math.min(depth, 2) * 10), which
// 079 T034 gives the city's tray (the cards inside it are not indented again).
const SCREEN_WIDTH = 390;
const LIST_PADDING = 16;
const DEEPEST_INSET = 20;
// A long word ("Massachusetts", "Independence") at the name's 15-point size is about 110 points.
const MIN_NAME_WIDTH = 120;

const NAME = 'The Old Stone Mill House at the End of Willow Creek Lane Rd.';
const person = (userId) => ({ userId, name: userId.toUpperCase(), avatar: `https://example.test/${userId}.jpg`, memoryCount: 1, relations: ['family'] });
const people = ['a', 'b', 'c', 'd', 'e', 'f'].map(person);
const node = {
  kind: 'place',
  key: 'p:long',
  place: { id: 'long', name: NAME, years: [] },
  count: 12,
  years: [{ year: 2025, count: 12, people: people.slice(0, 2) }],
  contributors: { shown: people.slice(0, 4), total: people.length },
  photos: [{ type: 'drawing', drawing: 'house' }],
};

const flat = (n) => StyleSheet.flatten(n && n.props && n.props.style) || {};
/** The JSON (host-only) node with this testID. */
const findJson = (json, id) => {
  if (!json || typeof json === 'string') return null;
  if (Array.isArray(json)) { for (const j of json) { const f = findJson(j, id); if (f) return f; } return null; }
  if (json.props && json.props.testID === id) return json;
  return findJson(json.children || [], id);
};
const kids = (j) => (j.children || []).filter((c) => c && typeof c !== 'string');
const horizontal = (s, side) => s[`padding${side}`] ?? s.paddingHorizontal ?? s.padding ?? 0;
const marginH = (s, side) => s[`margin${side}`] ?? s.marginHorizontal ?? s.margin ?? 0;
/** The width an item takes in a row: its own width and its side margins. */
const outer = (j) => {
  const s = flat(j);
  return (s.width || 0) + marginH(s, 'Left') + marginH(s, 'Right');
};

describe.each([false, true])('079 T030 a 60-character name at 390 points (selected: %s)', (isSelected) => {
  // As the Places screen draws it: the card inside its city's tray, at the deepest indent.
  const render = async () => (await renderLook(
    <PlaceTray testID="tray" inset={DEEPEST_INSET}>
      <PlaceCard node={node} isSelected={isSelected} onPress={() => {}} onYearPress={() => {}} />
    </PlaceTray>, 'white',
  )).toJSON();

  it('the name is 60 characters long', () => {
    expect(NAME).toHaveLength(60);
  });

  it('the name has no line limit and nothing clips it (it wraps, never cut off)', async () => {
    const json = await render();
    const card = findJson(json, 'place-card-long');
    const text = findJson(json, 'place-card-text-long');
    const name = kids(text).find((k) => k.type === 'Text' && (k.children || []).join('') === NAME);
    expect(name).toBeTruthy();
    expect(name.props.numberOfLines).toBeUndefined();
    expect(name.props.ellipsizeMode).toBeUndefined();
    [card, text, name].forEach((j) => {
      const s = flat(j);
      expect(s.height).toBeUndefined();
      expect(s.maxHeight).toBeUndefined();
      expect(s.overflow).not.toBe('hidden');
    });
    const t = flat(text);
    expect(t.flex).toBe(1);
    expect(t.minWidth ?? 0).toBe(0);
  });

  it('four faces and "+2" sit at the right end, after the name, and never lie over it', async () => {
    const json = await render();
    const card = findJson(json, 'place-card-long');
    expect(flat(card).flexDirection).toBe('row');
    const row = kids(card);
    const ids = row.map((k) => k.props.testID);
    expect(ids.indexOf('place-card-faces-long')).toBe(row.length - 1);
    expect(ids.indexOf('place-card-text-long')).toBe(row.length - 2);
    const faces = findJson(json, 'place-card-faces-long');
    const fs = flat(faces);
    expect(fs.position).not.toBe('absolute');
    expect(fs.flexShrink).toBe(0);
    const stack = kids(faces)[0];
    expect(kids(stack)).toHaveLength(5); // four faces and "+2"
    const textIn = (j) => (typeof j === 'string' ? j : (j.children || []).map(textIn).join(''));
    expect(textIn(kids(stack)[4])).toBe('+2');
  });

  it(`leaves the name at least ${MIN_NAME_WIDTH} points of the 390`, async () => {
    const json = await render();
    const card = findJson(json, 'place-card-long');
    const cs = flat(card);
    const [photoWrap] = kids(card);
    const faces = findJson(json, 'place-card-faces-long');
    const stack = kids(faces)[0];
    const facesWidth = marginH(flat(faces), 'Left') + marginH(flat(faces), 'Right')
      + kids(stack).reduce((sum, k) => sum + outer(k), 0);
    const photoWidth = outer(photoWrap) + kids(photoWrap).reduce((m, k) => Math.max(m, flat(k).width || 0), 0);
    const gaps = (cs.columnGap ?? cs.gap ?? 0) * (kids(card).length - 1);
    const ts = flat(findJson(json, 'tray'));
    expect(marginH(ts, 'Left')).toBe(DEEPEST_INSET);
    // The tray's own side padding, read from its real style (it sits outside PlaceCard).
    const trayPadding = horizontal(ts, 'Left') + horizontal(ts, 'Right');
    expect(trayPadding).toBeGreaterThan(0);
    const container = flat(findJson(json, 'place-card-container-long'));
    let around = 2 * LIST_PADDING + marginH(ts, 'Left') + marginH(ts, 'Right') + trayPadding
      + marginH(container, 'Left') + marginH(container, 'Right')
      + horizontal(cs, 'Left') + horizontal(cs, 'Right');
    if (isSelected) {
      const ws = flat(findJson(json, 'place-card-selected-long'));
      around += horizontal(ws, 'Left') + horizontal(ws, 'Right');
    }
    const nameWidth = SCREEN_WIDTH - around - photoWidth - facesWidth - gaps;
    expect(facesWidth).toBeGreaterThan(0);
    expect(photoWidth).toBeGreaterThan(0);
    expect(nameWidth).toBeGreaterThanOrEqual(MIN_NAME_WIDTH);
  });
});
