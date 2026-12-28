/**
 * 100 T005: DateTimeField has no time field; the day it returns is the local day picked.
 *
 * FR-003: the event form MUST NOT ask for a time. US2 Acceptance Scenario 1: given the event
 * form, there is a day field and no time field.
 *
 * `CalendarPickerModal` is stubbed here rather than rendered for real (its native picker widget
 * and iOS Done/Cancel flow are its own concern, covered by `move.thirdParty.test.js`) -- the stub
 * exposes `onSelectDate` directly so this file can focus on what `DateTimeField` itself does with
 * the day it is handed: read it via LOCAL parts (never UTC -- both the native and the web
 * `CalendarPickerModal` always hand back a local Date) and call `onChange` with that local day, no
 * time step in between.
 */
jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  return { Ionicons: (props) => React.createElement('Icon', props) };
});
jest.mock('../../journal', () => {
  const React = require('react');
  const { TouchableOpacity, Text } = require('react-native');
  return {
    CalendarPickerModal: ({ visible, onSelectDate }) => {
      if (!visible) return null;
      return React.createElement(
        TouchableOpacity,
        // A local Date with a non-midnight time -- what the real CalendarPickerModal actually
        // hands back (the native picker's value, or web's `new Date(y, m, d)` / Today's
        // `new Date()`), never a UTC-constructed one. A non-midnight time makes this
        // zone-discriminating: reading it via `getUTC*` instead of local parts shifts the day
        // whenever the local offset crosses a boundary.
        { testID: 'pick-day', onPress: () => onSelectDate(new Date(2026, 11, 25, 18, 30)) },
        React.createElement(Text, null, 'pick a day')
      );
    },
  };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { TouchableOpacity, Text } from 'react-native';
import DateTimeField from '../DateTimeField';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};

const render = async (props) => {
  let tree;
  await act(async () => {
    tree = create(<DateTimeField value={new Date(2026, 10, 8, 18, 30)} onChange={noop} {...props} />);
  });
  return tree;
};

const press = async (node) => {
  await act(async () => { node.props.onPress(); });
};

const textsOf = (tree) => tree.root.findAllByType(Text).map((n) => n.props.children);

describe('DateTimeField (100 T005): no time field is drawn', () => {
  it('draws exactly one field button -- the day field -- and nothing else is tappable', async () => {
    const tree = await render();
    expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(1);
  });

  it('shows no time-of-day text (no "HH:MM AM/PM" anywhere)', async () => {
    const tree = await render();
    const timeLike = textsOf(tree).filter(
      (t) => typeof t === 'string' && /\b\d{1,2}:\d{2}\s*(AM|PM)\b/i.test(t)
    );
    expect(timeLike).toEqual([]);
  });

  it('never opens a time-stepper sheet: pressing the only field opens the calendar, not a "Pick a time" sheet', async () => {
    const tree = await render();
    await press(tree.root.findByType(TouchableOpacity));
    expect(textsOf(tree)).not.toContain('Pick a time');
    expect(tree.root.findByProps({ testID: 'pick-day' })).toBeTruthy();
  });
});

describe('DateTimeField (100 T005): picking a day returns that local day', () => {
  it('passes the picked local day to onChange, not shifted by a day', async () => {
    let received;
    const tree = await render({ onChange: (next) => { received = next; } });

    await press(tree.root.findByType(TouchableOpacity));
    await press(tree.root.findByProps({ testID: 'pick-day' }));

    expect(received).toBeInstanceOf(Date);
    // The stub hands DateTimeField a local 2026-12-25 18:30 (as the real CalendarPickerModal
    // would); DateTimeField must read it by LOCAL parts, never UTC, so the day it reports back
    // is never shifted by the reader's own time zone.
    expect(received.getFullYear()).toBe(2026);
    expect(received.getMonth()).toBe(11);
    expect(received.getDate()).toBe(25);
  });

  it('closes the calendar once a day is picked (no separate time-confirm step)', async () => {
    const tree = await render();
    await press(tree.root.findByType(TouchableOpacity));
    expect(tree.root.findAllByProps({ testID: 'pick-day' }).length).toBeGreaterThan(0);

    await press(tree.root.findByProps({ testID: 'pick-day' }));
    expect(tree.root.findAllByProps({ testID: 'pick-day' })).toEqual([]);
  });
});
