/**
 * 098 (T016, FR-006): `SettingsService`'s own thin read/write pair backing the Settings row
 * "Save where you are with each entry".
 *
 * No new storage key of its own -- `isLocationCaptureEnabled`/`setLocationCaptureEnabled`
 * delegate to `LocationAskState`'s own `enabled` switch (098 Task 3's storage), per
 * research.md R2, rather than a second parallel flag. `setLocationCaptureEnabled` also wires
 * `CaptureLocation.setCaptureEnabled` (the code switch nothing used until this task) and, when
 * turning the row on, `LocationAskState.askOnce(true)` -- the same call opening a new entry
 * makes (098 Task 8) -- so turning the row on from Settings can trigger the phone's own
 * permission box the same way (Acceptance Scenario 8).
 *
 * This is the actual delegation's own unit coverage; `SettingsScreen.captureRow.test.js`
 * mocks `SettingsService` wholesale (the established convention for every other
 * `SettingsScreen.*.test.js` suite) and so never runs this code for real.
 */
jest.mock('../LocationAskState', () => ({
  __esModule: true,
  default: {
    isEnabled: jest.fn(),
    setEnabled: jest.fn(),
    askOnce: jest.fn(),
  },
}));

jest.mock('../CaptureLocation', () => ({
  __esModule: true,
  default: {
    setCaptureEnabled: jest.fn(),
  },
}));

// eslint-disable-next-line import/first
import SettingsService from '../SettingsService';
// eslint-disable-next-line import/first
import LocationAskState from '../LocationAskState';
// eslint-disable-next-line import/first
import CaptureLocation from '../CaptureLocation';

beforeEach(() => {
  jest.clearAllMocks();
  LocationAskState.setEnabled.mockResolvedValue(undefined);
  LocationAskState.askOnce.mockResolvedValue(undefined);
});

describe('isLocationCaptureEnabled', () => {
  it.each([true, false])('reads LocationAskState\'s own switch (%p)', async (value) => {
    LocationAskState.isEnabled.mockResolvedValue(value);
    await expect(SettingsService.isLocationCaptureEnabled()).resolves.toBe(value);
  });
});

describe('setLocationCaptureEnabled(false)', () => {
  it('turns LocationAskState\'s own switch off', async () => {
    await SettingsService.setLocationCaptureEnabled(false);
    expect(LocationAskState.setEnabled).toHaveBeenCalledWith(false);
  });

  it('stops CaptureLocation immediately (FR-006: off stops capture)', async () => {
    await SettingsService.setLocationCaptureEnabled(false);
    expect(CaptureLocation.setCaptureEnabled).toHaveBeenCalledWith(false);
  });

  it('never asks the phone\'s own permission box (FR-006: off stops any asking)', async () => {
    await SettingsService.setLocationCaptureEnabled(false);
    expect(LocationAskState.askOnce).not.toHaveBeenCalled();
  });
});

describe('setLocationCaptureEnabled(true)', () => {
  it('turns LocationAskState\'s own switch on', async () => {
    await SettingsService.setLocationCaptureEnabled(true);
    expect(LocationAskState.setEnabled).toHaveBeenCalledWith(true);
  });

  it('starts CaptureLocation immediately', async () => {
    await SettingsService.setLocationCaptureEnabled(true);
    expect(CaptureLocation.setCaptureEnabled).toHaveBeenCalledWith(true);
  });

  it('asks the phone\'s own permission box the same way opening a new entry does (Acceptance Scenario 8)', async () => {
    await SettingsService.setLocationCaptureEnabled(true);
    expect(LocationAskState.askOnce).toHaveBeenCalledWith(true);
  });

  it('sets the switch and starts CaptureLocation before asking, so a crash mid-ask cannot leave them disagreeing', async () => {
    const order = [];
    LocationAskState.setEnabled.mockImplementation(async () => { order.push('setEnabled'); });
    CaptureLocation.setCaptureEnabled.mockImplementation(() => { order.push('setCaptureEnabled'); });
    LocationAskState.askOnce.mockImplementation(async () => { order.push('askOnce'); });

    await SettingsService.setLocationCaptureEnabled(true);

    expect(order).toEqual(['setEnabled', 'setCaptureEnabled', 'askOnce']);
  });
});

describe('setLocationCaptureEnabled with a non-boolean', () => {
  it.each([
    [1, true],
    [0, false],
    ['', false],
    ['on', true],
    [null, false],
    [undefined, false],
  ])('coerces %p to %p before storing and wiring it through', async (input, expected) => {
    await SettingsService.setLocationCaptureEnabled(input);
    expect(LocationAskState.setEnabled).toHaveBeenCalledWith(expected);
    expect(CaptureLocation.setCaptureEnabled).toHaveBeenCalledWith(expected);
  });
});
