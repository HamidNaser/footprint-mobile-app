/**
 * LocationPicker place editing (067 T026, FR-010) -- "A place MUST be choosable by search or by
 * tapping the map, its name editable, and the place removable."
 *
 * These are RED ahead of T027, which implements in `src/components/map/LocationPicker.js` and
 * `src/services/PlaceSearchService.js` (prototype 11, "Where was this?"). The shapes this file
 * assumes, for T027 to meet:
 *
 *   - `nameSpot(lat, lng, accessToken)` -- new, in `src/services/PlaceSearchService.js`, mirroring
 *     that file's existing `searchPlaces` (a plain fetch, a token argument, and a contract that
 *     never throws): resolves `{ unavailable, name, city, region, country }` per
 *     `specs/067-finish-editing-memories/contracts/api.md`'s `GET places/name` -- `unavailable:
 *     true` for the 503 `naming_unavailable` case, `name: null` for a 200 with nothing found
 *     (including 0,0, which the backend treats as a real, nameable spot and never as "missing").
 *   - LocationPicker calls it when a spot is tapped, and takes a new optional `accessToken` prop
 *     to pass through -- the same shape `PlaceSearchField`'s own `accessToken` prop already has.
 *   - The looked-up (or typed) name lives in an editable `TextInput`, `testID="location-name-input"`,
 *     replacing the read-only `Text` `LocationInfo` draws today -- editable *before* a lookup
 *     returns, editable *after* one fills it in, and still the value `onSelect` is given even if
 *     the person retypes over a found name.
 *   - A new `fullScreen` boolean prop, for opening the picker over a saved memory (prototype 11):
 *     `Modal`'s `presentationStyle` is `'fullScreen'` rather than today's hard-coded `'pageSheet'`,
 *     and the memory's existing place is shown at once -- it is already `initialLocation`, so this
 *     is mostly the coordinate-0 fix in `LocationPicker.geography.test.js` plus the editable name
 *     field, exercised together here the way CaptureScreen's Edit memory screen will open it.
 *   - A "Remove place" control, shown once a place is picked, that clears it. It calls `onSelect`
 *     with `null` and then `onClose` -- the same "null means removed" contract
 *     `LocationDisplay`'s own `onRemove` already uses one level up, so a caller already holding
 *     `onSelect={setSelectedLocation}` needs nothing new to receive it.
 *
 * `LocationPicker.geography.test.js` keeps 030's own suite (city/region/country from the device's
 * reverse-geocode, unaffected by any of the above) and the coordinate-0 regression; this file is
 * the FR-010 behaviour that suite never covered.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Modal } from 'react-native';

jest.mock('react-native-maps', () => ({
  __esModule: true,
  default: 'MapView',
  Marker: 'Marker',
  PROVIDER_GOOGLE: 'google',
}));

jest.mock('../../../services/LocationService', () => {
  const service = {
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
    getCurrentLocation: jest.fn(),
    getRegion: jest.fn(() => ({})),
    reverseGeocode: jest.fn(),
    geocodeAddress: jest.fn(),
  };
  return { __esModule: true, LocationService: service, default: service, PermissionStatus: { GRANTED: 'granted' } };
});

jest.mock('../../../services/PlaceSearchService', () => ({
  __esModule: true,
  nameSpot: jest.fn(),
}));

import LocationService from '../../../services/LocationService';
import { nameSpot } from '../../../services/PlaceSearchService';
import LocationPicker from '../LocationPicker';

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const mount = async (props) => {
  let tree;
  await act(async () => { tree = renderer.create(<LocationPicker visible title="t" {...props} />); });
  await flush();
  return tree;
};

/** The one pressable, anywhere in the tree, whose own text reads `label` -- or undefined. */
const findPressableByText = (tree, label) => tree.root.findAll(
  (n) => typeof n.props.onPress === 'function' && n.findAllByType('Text').some((t) => t.props.children === label)
)[0];

const pressByText = async (tree, label) => {
  const node = findPressableByText(tree, label);
  if (!node) throw new Error(`No pressable found for "${label}"`);
  await act(async () => { node.props.onPress(); });
  await flush();
};

const doneButton = (tree) => findPressableByText(tree, 'Done');
const confirm = async (tree) => { await act(async () => { doneButton(tree).props.onPress(); }); };

const mapPress = async (tree, latitude, longitude) => {
  const map = tree.root.findByType('MapView');
  await act(async () => { map.props.onPress({ nativeEvent: { coordinate: { latitude, longitude } } }); });
  await flush();
};

/** Throws (a clear RED failure) until T027 gives the name field this testID. */
const nameInput = (tree) => tree.root.findByProps({ testID: 'location-name-input' });

beforeEach(() => {
  jest.clearAllMocks();
  LocationService.checkPermissions.mockResolvedValue({ foreground: 'granted' });
  LocationService.getCurrentLocation.mockResolvedValue({ latitude: 48.137, longitude: 11.575 });
  LocationService.reverseGeocode.mockResolvedValue(null);
  nameSpot.mockResolvedValue({ unavailable: false, name: null, city: null, region: null, country: null });
});

describe('Remove place (FR-010)', () => {
  it('shows "Remove place" once a place is picked, and not before', async () => {
    LocationService.getCurrentLocation.mockRejectedValueOnce(new Error('no permission'));
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });
    expect(findPressableByText(tree, 'Remove place')).toBeUndefined();

    await mapPress(tree, 51.5, -0.1);
    expect(findPressableByText(tree, 'Remove place')).toBeDefined();
  });

  it('clears a picked place and closes the picker', async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const tree = await mount({
      initialLocation: { lat: 51.5, lng: -0.1, name: 'Riverside College, North Hall' },
      onSelect,
      onClose,
    });

    await pressByText(tree, 'Remove place');

    expect(onSelect).toHaveBeenCalledWith(null);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Editable name (FR-010)', () => {
  it('lets a name be typed in before any lookup has returned', async () => {
    nameSpot.mockReturnValue(new Promise(() => {})); // deliberately never resolves
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.1);
    await act(async () => { nameInput(tree).props.onChangeText('My own name for this spot'); });
    await confirm(tree);

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'My own name for this spot' }));
  });

  it('can be retyped after a name is found via lookup -- the typed name wins', async () => {
    nameSpot.mockResolvedValue({
      unavailable: false, name: 'Riverside College, North Hall', city: null, region: null, country: null,
    });
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.1);
    expect(nameInput(tree).props.value).toBe('Riverside College, North Hall');

    await act(async () => { nameInput(tree).props.onChangeText('Riverside College, South Hall'); });
    await confirm(tree);

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Riverside College, South Hall' }));
  });
});

describe('Full screen for a saved memory (prototype 11)', () => {
  it('presents full screen for a saved memory, pageSheet otherwise', async () => {
    const plain = await mount({ onSelect: jest.fn(), onClose: jest.fn() });
    expect(plain.root.findByType(Modal).props.presentationStyle).toBe('pageSheet');

    const saved = await mount({
      fullScreen: true,
      initialLocation: { lat: 51.5, lng: -0.1, name: 'Riverside College, North Hall' },
      onSelect: jest.fn(),
      onClose: jest.fn(),
    });
    expect(saved.root.findByType(Modal).props.presentationStyle).toBe('fullScreen');
  });

  it("shows the saved memory's existing place at once, never the device location", async () => {
    const tree = await mount({
      fullScreen: true,
      initialLocation: { lat: 51.5, lng: -0.1, name: 'Riverside College, North Hall' },
      onSelect: jest.fn(),
      onClose: jest.fn(),
    });

    expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
    expect(nameInput(tree).props.value).toBe('Riverside College, North Hall');
  });
});

describe('Naming a tapped spot via places/name (contracts/api.md)', () => {
  it('looks the spot up through places/name when the map is tapped', async () => {
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn(), accessToken: 'tok-1' });
    await mapPress(tree, 51.5, -0.1);
    expect(nameSpot).toHaveBeenCalledWith(51.5, -0.1, 'tok-1');
  });

  it('fills the name in when the lookup finds one', async () => {
    nameSpot.mockResolvedValue({ unavailable: false, name: 'Tower Bridge', city: null, region: null, country: null });
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);
    expect(nameInput(tree).props.value).toBe('Tower Bridge');

    await confirm(tree);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Tower Bridge' }));
  });

  it('leaves the name empty and editable when the provider is unavailable (503)', async () => {
    nameSpot.mockResolvedValue({ unavailable: true, name: null, city: null, region: null, country: null });
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);

    expect(nameInput(tree).props.value).toBe('');
    expect(nameInput(tree).props.editable).not.toBe(false);
  });

  it('leaves the name empty and editable when nothing is found (name: null)', async () => {
    nameSpot.mockResolvedValue({ unavailable: false, name: null, city: null, region: null, country: null });
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);

    expect(nameInput(tree).props.value).toBe('');
    expect(nameInput(tree).props.editable).not.toBe(false);
  });

  it('a tap at 0,0 is named, not treated as missing (contracts/api.md: 200, name:null for 0,0)', async () => {
    nameSpot.mockResolvedValue({ unavailable: false, name: null, city: null, region: null, country: null });
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });

    await mapPress(tree, 0, 0);
    expect(nameSpot).toHaveBeenCalledWith(0, 0, undefined);
    expect(doneButton(tree).props.disabled).toBe(false);

    await act(async () => { nameInput(tree).props.onChangeText('Null Island'); });
    await confirm(tree);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ lat: 0, lng: 0, name: 'Null Island' }));
  });

  /**
   * `handleMapPress` fires the device's own `reverseGeocode` and the Hub's `lookupName`
   * concurrently, and both write the same `name` state. A `null`/`unavailable` answer from the
   * Hub must never blank an address the device geocoder already found -- it only fills the
   * field when nothing is there yet.
   */
  it('keeps the device geocoder\'s address when the Hub finds nothing (name: null)', async () => {
    LocationService.reverseGeocode.mockResolvedValue({ formattedAddress: 'Device Found Address' });
    nameSpot.mockResolvedValue({ unavailable: false, name: null, city: null, region: null, country: null });
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);

    expect(nameInput(tree).props.value).toBe('Device Found Address');
  });

  it('keeps the device geocoder\'s address when the Hub is unavailable (503)', async () => {
    LocationService.reverseGeocode.mockResolvedValue({ formattedAddress: 'Device Found Address' });
    nameSpot.mockResolvedValue({ unavailable: true, name: null, city: null, region: null, country: null });
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);

    expect(nameInput(tree).props.value).toBe('Device Found Address');
  });

  it('still fills a name from the Hub when the device geocoder found nothing', async () => {
    LocationService.reverseGeocode.mockResolvedValue(null);
    nameSpot.mockResolvedValue({ unavailable: false, name: 'Tower Bridge', city: null, region: null, country: null });
    const tree = await mount({ onSelect: jest.fn(), onClose: jest.fn() });

    await mapPress(tree, 51.5, -0.07);

    expect(nameInput(tree).props.value).toBe('Tower Bridge');
  });
});
