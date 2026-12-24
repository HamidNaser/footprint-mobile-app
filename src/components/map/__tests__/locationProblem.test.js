/**
 * Feature 076, FR-009/FR-010: location failures on the picker's "current location" and on the
 * journal map's locate say why in plain words in a phone browser; installed apps' errors carry
 * no `userMessage`, so nothing is said there and behaviour is as before.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Platform } from 'react-native';

jest.mock('react-native-maps', () => {
  const React = require('react');
  const MapView = React.forwardRef((props, ref) => React.createElement('MapView', props, props.children));
  return { __esModule: true, default: MapView, Marker: 'Marker', Callout: 'Callout', Circle: 'Circle', Polyline: 'Polyline', PROVIDER_GOOGLE: 'google' };
});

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
import JournalMapView from '../JournalMapView';

global.IS_REACT_ACT_ENVIRONMENT = true;

const MESSAGE = 'Location is blocked for this site. Allow it in your browser settings.';
const webError = () => Object.assign(new Error('denied'), { userMessage: MESSAGE });

const trees = [];
let originalOS;
let windowAlert;
let nativeAlert;

beforeEach(() => {
  originalOS = Platform.OS;
  Platform.OS = 'web';
  windowAlert = jest.fn();
  global.window = global.window || {};
  global.window.alert = windowAlert;
  nativeAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  LocationService.checkPermissions.mockResolvedValue({ foreground: 'granted' });
  LocationService.reverseGeocode.mockResolvedValue(null);
});

afterEach(() => {
  while (trees.length) {
    const t = trees.pop();
    act(() => { t.unmount(); });
  }
  Platform.OS = originalOS;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const mount = async (element) => {
  let tree;
  await act(async () => { tree = renderer.create(element); });
  trees.push(tree);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
};

describe('LocationPicker current location', () => {
  it('shows the browser message when the position cannot be had', async () => {
    LocationService.getCurrentLocation.mockRejectedValue(webError());
    await mount(<LocationPicker visible title="t" />);
    expect(windowAlert).toHaveBeenCalledWith(MESSAGE);
  });

  it('says nothing for a native error without a userMessage', async () => {
    LocationService.getCurrentLocation.mockRejectedValue(new Error('no fix'));
    await mount(<LocationPicker visible title="t" />);
    expect(windowAlert).not.toHaveBeenCalled();
    expect(nativeAlert).not.toHaveBeenCalled();
  });
});

describe('JournalMapView locate', () => {
  it('shows the browser message when locating fails', async () => {
    LocationService.getCurrentLocation.mockRejectedValue(webError());
    await mount(<JournalMapView entries={[]} showUserLocation />);
    expect(windowAlert).toHaveBeenCalledWith(MESSAGE);
  });

  it('says nothing for a native error without a userMessage', async () => {
    LocationService.getCurrentLocation.mockRejectedValue(new Error('no fix'));
    await mount(<JournalMapView entries={[]} showUserLocation />);
    expect(windowAlert).not.toHaveBeenCalled();
    expect(nativeAlert).not.toHaveBeenCalled();
  });
});
