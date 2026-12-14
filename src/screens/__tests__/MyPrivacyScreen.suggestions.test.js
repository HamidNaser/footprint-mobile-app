/** MyPrivacyScreen "Suggestions" group (054 T020, FR-002, FR-013, US2-10). */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../context/PrivacyStatusContext', () => ({ usePrivacyStatus: jest.fn() }));
jest.mock('../../services/PrivacyService', () => ({
  getFamilyVisibility: jest.fn(),
  setFamilyVisibility: jest.fn(),
  setProfileVisibility: jest.fn(),
}));
jest.mock('../../services/PrivacyChoicesService', () => ({
  getPrivacy: jest.fn(),
  getPlaces: jest.fn(),
  setFindability: jest.fn(),
  setHiddenDetails: jest.fn(),
  setLivesIn: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import MyPrivacyScreen from '../MyPrivacyScreen';
import { useAuth } from '../../context/AuthContext';
import { usePrivacyStatus } from '../../context/PrivacyStatusContext';
import { getFamilyVisibility } from '../../services/PrivacyService';
import { getPrivacy, getPlaces, setFindability, setHiddenDetails, setLivesIn } from '../../services/PrivacyChoicesService';
import { MY_PRIVACY } from '../PrivacyQuestions/wording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => [].concat(n.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allText = (t) => t.root.findAllByType(Text).map(textOf);
const says = (t, s) => allText(t).includes(s);
const byId = (t, id) => t.root.findAll((n) => n.props.testID === id, { deep: false });
const selected = (t, id) => byId(t, id)[0].props.accessibilityState.selected;

const apply = jest.fn();
const fetchProfile = jest.fn();
const PLACES = [{ code: 'US-CT', name: 'Connecticut' }, { code: 'US-NY', name: 'New York' }];
const body = (o = {}) => ({ findable: null, useHiddenDetails: null, livesIn: null, heldBack: 'all', due: [], checkLocation: true, wording: 1, ...o });

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({
    user: { firstName: 'H', profileVisibility: { livesIn: 'OnlyMe', birthday: 'OnlyMe', education: 'OnlyMe', work: 'OnlyMe' } },
    accessToken: 'tok',
    fetchProfile,
  });
  usePrivacyStatus.mockReturnValue({ due: [], refresh: jest.fn(), apply });
  getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });
  getPlaces.mockResolvedValue(PLACES);
  fetchProfile.mockResolvedValue(undefined);
});

async function mount(b) {
  if (b === 'fail') getPrivacy.mockRejectedValue(new Error('x'));
  else getPrivacy.mockResolvedValue(b);
  let tree;
  await act(async () => { tree = renderer.create(<MyPrivacyScreen navigation={{ goBack: jest.fn() }} />); });
  return tree;
}

describe('Suggestions group', () => {
  it('unanswered: nothing selected, hidden details not used until chosen', async () => {
    const t = await mount(body());
    expect(says(t, 'Suggestions')).toBe(true);
    expect(says(t, MY_PRIVACY.findableLabel)).toBe(true);
    expect(says(t, MY_PRIVACY.hiddenLabel)).toBe(true);
    for (const id of ['my-privacy-findable-true', 'my-privacy-findable-false', 'my-privacy-hidden-true', 'my-privacy-hidden-false']) {
      expect(selected(t, id)).toBe(false);
    }
    expect(says(t, MY_PRIVACY.notUsed)).toBe(true);
    expect(says(t, 'Where you live')).toBe(true);
  });

  it('unanswered with familyBackground held back says so', async () => {
    const t = await mount(body({ heldBack: 'familyBackground' }));
    expect(says(t, MY_PRIVACY.familyNotUsed)).toBe(true);
  });

  it('unanswered with nothing held back shows Yes selected and no note', async () => {
    const t = await mount(body({ heldBack: 'none' }));
    expect(selected(t, 'my-privacy-hidden-true')).toBe(true);
    expect(selected(t, 'my-privacy-hidden-false')).toBe(false);
    expect(says(t, MY_PRIVACY.notUsed)).toBe(false);
  });

  it('shows the stored answers and the current place name', async () => {
    const t = await mount(body({ findable: false, useHiddenDetails: true, livesIn: 'US-NY' }));
    expect(selected(t, 'my-privacy-findable-false')).toBe(true);
    expect(selected(t, 'my-privacy-hidden-true')).toBe(true);
    expect(says(t, 'New York')).toBe(true);
    expect(says(t, MY_PRIVACY.notUsed)).toBe(false);
  });

  it('saving findability calls the service, apply and a profile refresh', async () => {
    const t = await mount(body());
    const saved = body({ findable: true });
    setFindability.mockResolvedValue(saved);
    await act(async () => { byId(t, 'my-privacy-findable-true')[0].props.onPress(); });
    expect(setFindability).toHaveBeenCalledWith(true, 'tok');
    expect(apply).toHaveBeenCalledWith(saved);
    expect(fetchProfile).toHaveBeenCalled();
    expect(selected(t, 'my-privacy-findable-true')).toBe(true);
  });

  it('saving hidden details calls the service, apply and a profile refresh', async () => {
    const t = await mount(body({ useHiddenDetails: true }));
    const saved = body({ useHiddenDetails: false });
    setHiddenDetails.mockResolvedValue(saved);
    await act(async () => { byId(t, 'my-privacy-hidden-false')[0].props.onPress(); });
    expect(setHiddenDetails).toHaveBeenCalledWith(false, 'tok');
    expect(apply).toHaveBeenCalledWith(saved);
    expect(fetchProfile).toHaveBeenCalled();
    expect(selected(t, 'my-privacy-hidden-false')).toBe(true);
  });

  it('unanswered with nothing held back: Yes and No each save their own answer', async () => {
    const t = await mount(body({ heldBack: 'none' }));
    setHiddenDetails.mockResolvedValue(body({ heldBack: 'none', useHiddenDetails: true }));
    await act(async () => { byId(t, 'my-privacy-hidden-true')[0].props.onPress(); });
    expect(setHiddenDetails).toHaveBeenLastCalledWith(true, 'tok');
    const t2 = await mount(body({ heldBack: 'none' }));
    setHiddenDetails.mockResolvedValue(body({ heldBack: 'none', useHiddenDetails: false }));
    await act(async () => { byId(t2, 'my-privacy-hidden-false')[0].props.onPress(); });
    expect(setHiddenDetails).toHaveBeenLastCalledWith(false, 'tok');
  });

  it('a failed save shows the failure and keeps the previous selection', async () => {
    const t = await mount(body({ findable: true }));
    setFindability.mockRejectedValue(new Error('no'));
    await act(async () => { byId(t, 'my-privacy-findable-false')[0].props.onPress(); });
    expect(says(t, "Couldn't save")).toBe(true);
    expect(selected(t, 'my-privacy-findable-true')).toBe(true);
    expect(selected(t, 'my-privacy-findable-false')).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it('Change opens a searchable picker; choosing a place saves it', async () => {
    const t = await mount(body({ livesIn: 'US-NY' }));
    await act(async () => { byId(t, 'my-privacy-lives-in-change')[0].props.onPress(); });
    await act(async () => { t.root.findByType(TextInput).props.onChangeText('conn'); });
    expect(byId(t, 'my-privacy-place-US-NY')).toHaveLength(0);
    const saved = body({ livesIn: 'US-CT' });
    setLivesIn.mockResolvedValue(saved);
    await act(async () => { byId(t, 'my-privacy-place-US-CT')[0].props.onPress(); });
    expect(setLivesIn).toHaveBeenCalledWith('US-CT', 'tok');
    expect(apply).toHaveBeenCalledWith(saved);
    expect(fetchProfile).toHaveBeenCalled();
    expect(says(t, 'Connecticut')).toBe(true);
    expect(byId(t, 'my-privacy-place-US-CT')).toHaveLength(0);
  });

  it('unreadable: choices off, nothing selected, try again message', async () => {
    const t = await mount('fail');
    expect(says(t, "Couldn't load this setting — try again")).toBe(true);
    for (const id of ['my-privacy-findable-true', 'my-privacy-hidden-false']) {
      expect(selected(t, id)).toBe(false);
      expect(byId(t, id)[0].props.accessibilityState.disabled).toBe(true);
    }
    getPrivacy.mockResolvedValue(body({ findable: true }));
    await act(async () => { byId(t, 'my-privacy-suggestions-retry')[0].props.onPress(); });
    expect(selected(t, 'my-privacy-findable-true')).toBe(true);
  });
});
