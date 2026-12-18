/**
 * 059 final review: a look switch while the calendar sheet is mounted must repaint the "The whole
 * of <year>" pill (FR-005 / SC-001). The pill is built inside a `useCallback`, whose dependency
 * list once left out `styles`, so it kept the previous look's colours.
 */
import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SameYearCalendar from '../SameYearCalendar';
import { SameYearStatus } from '../sameYearModel';
import { LookProvider, useLook } from '../../../../theme/LookProvider';

const ready = (years) => ({ status: SameYearStatus.READY, overview: { years } });
const months = new Array(12).fill(0);
months[0] = 3;
const SHOWN = [{ column: 0, person: { personId: 'p1', name: 'Nadia', isSelf: true, birthYear: 2010 } }];

let api;
const Grab = () => {
  api = useLook();
  return null;
};

const pill = (tree) =>
  tree.root.findAllByType(TouchableOpacity).find((n) => n.props.testID === 'same-year-calendar-whole-year');

const flat = (node) => StyleSheet.flatten(node.props.style);

it('repaints the whole-year pill when the look changes while mounted', async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook="white">
        <Grab />
        <SameYearCalendar
          visible
          shown={SHOWN}
          overviewByColumn={{ 0: ready([{ year: 2019, momentCount: 3, monthCounts: months }]) }}
          byColumn={{}}
          year={2019}
          month={null}
          today="2026-11-18"
          onOpenYear={jest.fn()}
          onSeeWholeYear={jest.fn()}
          onClose={jest.fn()}
        />
      </LookProvider>,
    );
  });
  const before = flat(pill(tree));
  await act(async () => {
    api.setLook('dark');
  });
  const after = flat(pill(tree));
  expect(api.look).toBe('dark');
  expect(after.backgroundColor).not.toBe(before.backgroundColor);
  expect(after.borderColor).not.toBe(before.borderColor);
  act(() => tree.unmount());
});
