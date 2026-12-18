/**
 * LocationPicker (030 T026) -- the city, region, country and country code a reverse-geocode
 * gives the picked position travel with the selection (FR-012), exactly as the device
 * returned them (FR-013); a position with no result carries none, and moving the pin never
 * keeps the previous position's city.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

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

import LocationService from '../../../services/LocationService';
import LocationPicker from '../LocationPicker';
import LocationPickerWeb from '../LocationPicker.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const MUNICH = {
  name: 'Marienplatz', city: 'München', region: 'Bavaria', country: 'Germany',
  isoCountryCode: 'DE', formattedAddress: 'Marienplatz, München',
};
const PARIS = { city: 'Paris', region: 'Île-de-France', country: 'France', isoCountryCode: 'FR', formattedAddress: 'Paris' };

const mount = async (props) => {
  let tree;
  await act(async () => { tree = renderer.create(<LocationPicker visible title="t" {...props} />); });
  await flush();
  return tree;
};

const doneButton = (tree) => tree.root.findAll(
  n => typeof n.props.onPress === 'function' && n.findAllByType('Text').some(t => t.props.children === 'Done')
)[0];

const confirm = async (tree) => { await act(async () => { doneButton(tree).props.onPress(); }); };

const mapPress = async (tree, latitude, longitude) => {
  const map = tree.root.findByType('MapView');
  await act(async () => { map.props.onPress({ nativeEvent: { coordinate: { latitude, longitude } } }); });
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  LocationService.checkPermissions.mockResolvedValue({ foreground: 'granted' });
  LocationService.getCurrentLocation.mockResolvedValue({ latitude: 48.137, longitude: 11.575 });
});

describe('LocationPicker geography (030 T026)', () => {
  it('selects the position with city, region, country and countryCode as returned', async () => {
    LocationService.reverseGeocode.mockResolvedValue(MUNICH);
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });
    await confirm(tree);
    expect(onSelect).toHaveBeenCalledWith({
      lat: 48.137, lng: 11.575, name: 'Marienplatz, München',
      city: 'München', region: 'Bavaria', country: 'Germany', countryCode: 'DE',
    });
  });

  it('carries none when the position has no reverse-geocode result', async () => {
    LocationService.reverseGeocode.mockResolvedValue(null);
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });
    await confirm(tree);
    const picked = onSelect.mock.calls[0][0];
    expect(picked).not.toHaveProperty('city');
    expect(picked).not.toHaveProperty('countryCode');
  });

  it('replaces the geography when the position changes, never keeping the old city', async () => {
    LocationService.reverseGeocode.mockResolvedValueOnce(MUNICH).mockResolvedValueOnce(PARIS);
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });
    await mapPress(tree, 48.8566, 2.3522);
    await confirm(tree);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
      lat: 48.8566, city: 'Paris', region: 'Île-de-France', country: 'France', countryCode: 'FR',
    }));
  });

  it('drops the old city when the new position cannot be reverse-geocoded', async () => {
    LocationService.reverseGeocode.mockResolvedValueOnce(MUNICH).mockRejectedValueOnce(new Error('offline'));
    const onSelect = jest.fn();
    const tree = await mount({ onSelect, onClose: jest.fn() });
    await mapPress(tree, 10, 10);
    await confirm(tree);
    expect(onSelect.mock.calls[0][0]).not.toHaveProperty('city');
  });
});

describe('LocationPicker coordinate 0,0 (067 T026, FR-010)', () => {
  // contracts/api.md: "200 with name: null for 0,0 (the app's unknown)" -- the backend treats
  // 0,0 as a real, nameable spot, not as "no location". LocationPicker's own init effect
  // currently reads `initialLocation?.lat && initialLocation?.lng`, and 0 is falsy, so a saved
  // memory actually placed at Null Island is silently read as *no* saved place and the picker
  // falls back to fetching the device's current position instead of showing it.
  it('shows a saved (0,0) place as selected, rather than fetching the device location', async () => {
    const onSelect = jest.fn();
    const tree = await mount({
      initialLocation: { lat: 0, lng: 0, name: 'Null Island' },
      onSelect,
      onClose: jest.fn(),
    });
    expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
    expect(doneButton(tree).props.disabled).toBe(false);
  });

  it('confirms (0,0) exactly, rather than dropping it for the device location', async () => {
    LocationService.reverseGeocode.mockResolvedValue(null);
    const onSelect = jest.fn();
    const tree = await mount({
      initialLocation: { lat: 0, lng: 0, name: 'Null Island' },
      onSelect,
      onClose: jest.fn(),
    });
    await confirm(tree);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ lat: 0, lng: 0 }));
  });
});

describe('LocationPicker.web (030 T026)', () => {
  it('a typed location carries no invented geography', () => {
    const onSelect = jest.fn();
    let tree;
    act(() => {
      tree = renderer.create(
        <LocationPickerWeb visible onSelect={onSelect} onClose={jest.fn()} initialLocation={{ lat: 1, lng: 2, name: 'Home', city: 'Old' }} />
      );
    });
    act(() => { doneButton(tree).props.onPress(); });
    const picked = onSelect.mock.calls[0][0];
    expect(picked).toMatchObject({ lat: 1, lng: 2, name: 'Home' });
    expect(picked).not.toHaveProperty('city');
  });
});
