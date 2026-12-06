/** 037 T040 -- the place typeahead: pick, keep typed text, debounce, fail soft (FR-031, US4 2-3). */
jest.mock('../../../services/PlaceSearchService', () => ({
  ...jest.requireActual('../../../services/PlaceSearchService'),
  searchPlaces: jest.fn(),
}));

import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import PlaceSearchField, { SEARCH_DEBOUNCE_MS, PLACES_UNAVAILABLE_TEXT } from '../PlaceSearchField';
import { searchPlaces } from '../../../services/PlaceSearchService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const AMMAN = { key: 'geo:JO.16.amman', name: 'Amman', region: 'Amman Governorate', country: 'Jordan', countryCode: 'JO' };
const AMMAN2 = { key: 'geo:US.OH.amman', name: 'Amman', region: 'Ohio', country: 'United States', countryCode: 'US' };

const allText = (tree) => JSON.stringify(tree.toJSON());
let tree; let onChange;
const mount = (value = null) => {
  onChange = jest.fn();
  act(() => { tree = renderer.create(<PlaceSearchField label="Where were you born" value={value} onChange={onChange} accessToken="tok" />); });
};
const type = async (text) => {
  act(() => { tree.root.findByType(TextInput).props.onChangeText(text); });
  await act(async () => { jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 10); });
};

beforeEach(() => { jest.useFakeTimers(); searchPlaces.mockReset(); });
afterEach(() => { act(() => tree.unmount()); jest.useRealTimers(); });

it('shows the saved text', () => {
  mount({ placeKey: 'geo:JO.16.amman', text: 'Amman, Amman Governorate, Jordan' });
  expect(tree.root.findByType(TextInput).props.value).toBe('Amman, Amman Governorate, Jordan');
});

it('typing reports the text with no place key at once', () => {
  mount();
  act(() => { tree.root.findByType(TextInput).props.onChangeText('Ain'); });
  expect(onChange).toHaveBeenLastCalledWith({ placeKey: null, text: 'Ain' });
});

it('an empty field reports null', () => {
  mount({ placeKey: null, text: 'Ain' });
  act(() => { tree.root.findByType(TextInput).props.onChangeText('   '); });
  expect(onChange).toHaveBeenLastCalledWith(null);
});

it('does not search under 2 characters', async () => {
  mount();
  await type('a');
  expect(searchPlaces).not.toHaveBeenCalled();
});

it('debounces: one search for a burst of typing', async () => {
  searchPlaces.mockResolvedValue({ unavailable: false, places: [] });
  mount();
  act(() => { tree.root.findByType(TextInput).props.onChangeText('am'); });
  act(() => { jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50); });
  act(() => { tree.root.findByType(TextInput).props.onChangeText('amm'); });
  expect(searchPlaces).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 10); });
  expect(searchPlaces).toHaveBeenCalledTimes(1);
  expect(searchPlaces).toHaveBeenCalledWith('amm', 'tok');
});

it('picking a suggestion reports its key and "name, region, country"', async () => {
  searchPlaces.mockResolvedValue({ unavailable: false, places: [AMMAN, AMMAN2] });
  mount();
  await type('amm');
  const options = tree.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'place-option');
  expect(options).toHaveLength(2);
  act(() => { options[0].props.onPress(); });
  expect(onChange).toHaveBeenLastCalledWith({ placeKey: 'geo:JO.16.amman', text: 'Amman, Amman Governorate, Jordan' });
  expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
});

it('keeps typed text when nothing matches, and says so softly', async () => {
  searchPlaces.mockResolvedValue({ unavailable: false, places: [] });
  mount();
  await type('Qarya');
  expect(onChange).toHaveBeenLastCalledWith({ placeKey: null, text: 'Qarya' });
  expect(allText(tree)).not.toContain(PLACES_UNAVAILABLE_TEXT);
});

it('when places are unavailable the text is kept and the field says it is not a "no places" answer', async () => {
  searchPlaces.mockResolvedValue({ unavailable: true, places: [] });
  mount();
  await type('Qarya');
  expect(onChange).toHaveBeenLastCalledWith({ placeKey: null, text: 'Qarya' });
  expect(allText(tree)).toContain(PLACES_UNAVAILABLE_TEXT);
});

it('ignores a stale answer that arrives after newer typing', async () => {
  let resolveFirst;
  searchPlaces.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }));
  mount();
  await type('amm');
  searchPlaces.mockResolvedValueOnce({ unavailable: false, places: [] });
  await type('ammx');
  await act(async () => { resolveFirst({ unavailable: false, places: [AMMAN] }); });
  expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
});

it('keeps a typed trailing space when the parent echoes the trimmed value back', () => {
  mount();
  act(() => { tree.root.findByType(TextInput).props.onChangeText('Ain '); });
  act(() => { tree.update(<PlaceSearchField label="x" value={{ placeKey: null, text: 'Ain' }} onChange={onChange} accessToken="tok" />); });
  expect(tree.root.findByType(TextInput).props.value).toBe('Ain ');
});

it('does not search a query over 100 characters, and keeps the typed text', async () => {
  searchPlaces.mockResolvedValue({ unavailable: false, places: [] });
  mount();
  const long = 'a'.repeat(101);
  act(() => { tree.root.findByType(TextInput).props.onChangeText(long); });
  await act(async () => { jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 10); });
  expect(searchPlaces).not.toHaveBeenCalled();
  expect(tree.root.findByType(TextInput).props.value).toBe(long);
});
