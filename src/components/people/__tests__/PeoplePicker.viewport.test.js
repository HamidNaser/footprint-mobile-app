/**
 * 052 final review -- the picker loads only the faces on or near the screen, as the list of people
 * does (PeopleScreen's viewport test): each row is a ViewportTile inside a ViewportScrollView.
 */
jest.mock('../../../api/PeopleApi', () => ({ getPeople: jest.fn() }));
// The face pictures ask the photo-status poller for their display copy; it reaches the network.
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn(), multiSet: jest.fn(),
}));

import React from 'react';
import { ScrollView } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { getPeople } from '../../../api/PeopleApi';
import { mediaStatusPoller } from '../../../services/mediaStatusPoller';
import PeoplePicker from '../PeoplePicker';

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); }); }; // eslint-disable-line no-await-in-loop
const box = { x: 0.2, y: 0.3, w: 0.1, h: 0.15 };
const PEOPLE = [
  { id: 'p1', name: 'Sara', cover: { mediaId: 'm-p1', boundingBox: box } },
  { id: 'p2', name: 'Omar', cover: { mediaId: 'm-p2', boundingBox: box } },
  { id: 'p3', name: 'Lina', cover: { mediaId: 'm-p3', boundingBox: box } },
];

let r;
afterEach(() => act(() => { r?.unmount(); }));

it('a face scrolled far out of view stops loading, and loads again when it comes back', async () => {
  getPeople.mockResolvedValue({ people: PEOPLE });
  await act(async () => {
    r = renderer.create(<PeoplePicker visible excludeId="p1" onPick={jest.fn()} onClose={jest.fn()} />);
  });
  await flush();
  const root = r.root;
  const watched = () => mediaStatusPoller.watch.mock.calls.map((c) => c[0]);
  expect(watched().sort()).toEqual(['m-p2', 'm-p3']);
  mediaStatusPoller.watch.mockClear();

  const pos = { p2: 100, p3: 5000 };
  const scroll = root.findByType(ScrollView);
  scroll.instance.measureInWindow = (cb) => cb(0, 0, 400, 700);
  ['p2', 'p3'].forEach((id) => {
    const wrapper = root.find((n) => n.props.testID === `people-picker-tile-${id}` && n.instance && n.props.collapsable === false);
    wrapper.instance.measureInWindow = (cb) => cb(0, pos[id], 100, 100);
  });
  act(() => scroll.props.onLayout({}));
  expect(mediaStatusPoller.unwatch.mock.calls.map((c) => c[0])).toEqual(['m-p3']);

  pos.p3 = 300;
  act(() => scroll.props.onMomentumScrollEnd({}));
  expect(watched()).toEqual(['m-p3']);
});
