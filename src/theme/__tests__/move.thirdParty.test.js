/**
 * 059 T021: third-party parts follow the look.
 *
 * `react-native-calendars` is a dependency, but no file under src/ or App.js imports it: the
 * journal calendar (`CalendarSheetBody`) and Same Year's calendar are drawn by hand, and the date
 * picker (`CalendarPickerModal`) is the platform's own control from
 * `@react-native-community/datetimepicker`. So the calendar library has no theme to give; the
 * first test keeps it that way (a new importer must pass a palette `theme`, keyed on the look so a
 * look change re-mounts it, since the library reads `theme` once at mount).
 *
 * The date picker: on iOS the inline UIDatePicker takes `themeVariant`, light on White (what the
 * app's forced light interface drew before) and dark on Dark; it follows a look change in place.
 * On Android the picker is the system dialog, which has no `themeVariant` (the prop is iOS-only in
 * datetimepicker 9.1.0) and stays light on both looks like the other system dialogs (spec edge
 * cases). `DateTimeField` (Events) opens the same `CalendarPickerModal`; its time sheet is its own.
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub };
});
jest.mock('@react-native-community/datetimepicker', () => {
  const R = require('react');
  return (props) => R.createElement('DateTimePicker', props);
});
// DateTimeField takes the picker from the journal index, which also loads the media stack; hand it
// the real picker and nothing else.
jest.mock('../../components/journal', () => ({
  CalendarPickerModal: jest.requireActual('../../components/journal/CalendarPickerModal').default,
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

const fs = require('fs');
const path = require('path');
import React from 'react';
import { act } from 'react-test-renderer';
import { TouchableOpacity, Platform } from 'react-native';
import { renderLook, scan, unreadable, whiteLeft, unmountAll, norm, faintPlaceholders } from '../testing/lookKit';
import { useLook } from '../LookProvider';
import { palettes } from '../palettes';
import CalendarPickerModal from '../../components/journal/CalendarPickerModal';
import DateTimeField from '../../components/events/DateTimeField';
import { sources, ROOT } from '../../../scripts/defaultColours';

afterEach(unmountAll);

const noop = () => {};
const pickers = (tree) => tree.root.findAll((n) => n.type === 'DateTimePicker');

describe('react-native-calendars', () => {
  it('is imported by no file, so it has no theme to follow the look', () => {
    const importers = sources()
      .filter((f) => /from\s+['"]react-native-calendars['"]|require\(\s*['"]react-native-calendars['"]\s*\)/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
    expect(importers).toEqual([]);
  });
});

describe('the date picker follows the look', () => {
  it('runs these on iOS (jest-expo native preset)', () => { expect(Platform.OS).toBe('ios'); });

  it.each([['white', 'light'], ['dark', 'dark']])('on %s the inline picker is %s', async (look, variant) => {
    const tree = await renderLook(<CalendarPickerModal visible selectedDate="2026-11-08" onSelectDate={noop} onClose={noop} />, look);
    const [picker] = pickers(tree);
    expect(picker.props.themeVariant).toBe(variant);
    // The accent stays the fill blue on both looks (the selected day is a filled circle).
    expect(norm(picker.props.accentColor)).toBe(norm(palettes[look].primary));
  });

  it('changes its variant in place when the look changes', async () => {
    let setLook;
    const Probe = () => { ({ setLook } = useLook()); return null; };
    const tree = await renderLook(
      <>
        <Probe />
        <CalendarPickerModal visible selectedDate="2026-11-08" onSelectDate={noop} onClose={noop} />
      </>,
      'white',
    );
    expect(pickers(tree)[0].props.themeVariant).toBe('light');
    await act(async () => { setLook('dark'); });
    expect(pickers(tree)[0].props.themeVariant).toBe('dark');
    await act(async () => { setLook('white'); });
    expect(pickers(tree)[0].props.themeVariant).toBe('light');
  });

  it('draws its sheet in the look: readable on Dark, no white box left', async () => {
    const tree = await renderLook(<CalendarPickerModal visible selectedDate="2026-11-08" onSelectDate={noop} onClose={noop} />, 'dark');
    const found = scan(tree);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
  });

  it.each([['white', 'light'], ['dark', 'dark']])('the Events date field opens the same picker, %s -> %s', async (look, variant) => {
    const tree = await renderLook(<DateTimeField value={new Date(2026, 10, 8, 18, 30)} onChange={noop} />, look);
    expect(pickers(tree)).toHaveLength(0);
    await act(async () => { tree.root.findAllByType(TouchableOpacity)[0].props.onPress(); });
    const [picker] = pickers(tree);
    expect(picker.props.themeVariant).toBe(variant);
  });
});
