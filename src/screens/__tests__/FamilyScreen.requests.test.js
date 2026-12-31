/** 039 T041 -- Family's Requests banner: count, opens Requests, absent on somebody else's family. */
jest.setTimeout(30000);
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children), SafeAreaProvider: ({ children }) => children, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('@expo/vector-icons', () => {
  const R = require('react'); const { Text } = require('react-native');
  const Icon = ({ name }) => R.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(), getFamilyAccess: jest.fn(), getFamilyOf: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), getSummary: jest.fn() }));
// 053 T010: useWaitingCount also folds in the Hub's own pending-question count -- not this
// test's concern, kept empty and settled so the banner's count is the Users one alone.
jest.mock('../../services/MemoryQuestionsService', () => ({ getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]) }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyOf } from '../../services/FamilyService';
import { getSummary } from '../../services/RequestsService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const tree0 = { branchData: [], listData: [], peopleData: [], isLoading: false, error: null, refresh: jest.fn() };
const nav = () => ({ navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) });
const mount = async (navigation, route = {}) => {
  let t;
  await act(async () => {
    t = renderer.create(<FamilyViewProvider><FamilyScreen navigation={navigation} route={route} /></FamilyViewProvider>);
  });
  return t;
};
const banner = (t) => t.root.findAll((n) => n.props.testID === 'family-requests-banner');

describe('Family Requests banner (039 T041)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ user: { id: 'u1', firstName: 'A', lastName: 'B' }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(tree0);
    getSummary.mockReset();
  });

  it('shows Requests n and opens the Requests route', async () => {
    getSummary.mockResolvedValue({ waitingCount: 2 });
    const navigation = nav();
    const t = await mount(navigation);
    const b = banner(t)[0];
    expect(b).toBeDefined();
    const texts = b.findAllByType(require('react-native').Text).map((x) => x.props.children).join('');
    expect(texts).toBe('Requests 2 \u203A');
    await act(async () => b.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('Requests');
  });

  it('keeps the banner but shows no number when the summary cannot be read', async () => {
    getSummary.mockRejectedValue(new Error('503'));
    const t = await mount(nav());
    const texts = banner(t)[0].findAllByType(require('react-native').Text).map((x) => x.props.children).join('');
    expect(texts).toBe('Requests \u203A');
  });
});

describe('Family Requests banner on somebody else\'s family', () => {
  it('shows no banner (read-only)', async () => {
    useAuth.mockReturnValue({ user: { id: 'u1', firstName: 'A', lastName: 'B' }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(tree0);
    getSummary.mockResolvedValue({ waitingCount: 5 });
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    const t = await mount(nav(), { name: 'FamilyOf', params: { userId: 'u-other', firstName: 'Karim' } });
    expect(banner(t)).toHaveLength(0);
  });
});
