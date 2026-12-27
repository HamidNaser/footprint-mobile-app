/**
 * 100 T005: DateTimeField has no time field; the day it returns is the local day picked.
 *
 * FR-003: the event form MUST NOT ask for a time. US2 Acceptance Scenario 1: given the event
 * form, there is a day field and no time field.
 *
 * `CalendarPickerModal` is stubbed here rather than rendered for real (its native picker widget
 * and iOS Done/Cancel flow are its own concern, covered by `move.thirdParty.test.js`) -- the stub
 * exposes `onSelectDate` directly so this file can focus on what `DateTimeField` itself does with
 * the day it is handed: read it via UTC parts and call `onChange` with the local day, no time step
 * in between.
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
        { testID: 'pick-day', onPress: () => onSelectDate(new Date(Date.UTC(2026, 11, 25))) },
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
    // The stub hands DateTimeField a UTC-midnight 2026-12-25 (as CalendarPickerModal would, built
    // from a 'YYYY-MM-DD' string); DateTimeField must read it by UTC parts and apply it as the
    // LOCAL day, never shifted by the reader's own time zone.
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
