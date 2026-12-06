/**
 * 038 T028 -- No cache of another person (spec Edge Cases, FR-007).
 *
 * "The cached family the Family tab shows before it loads is only ever the signed-in person's
 * own; someone else's family is never cached or shown from a cache." This file checks that the
 * three surfaces the task names -- `FamilyOf` mode on `FamilyScreen`, `PersonProfileScreen`, and
 * `PersonSheet` -- never write anything identifying the VIEWED person to `AsyncStorage`.
 *
 * **What is deliberately NOT asserted here, and why.** T013's own reviewer already confirmed
 * that `useFamilyTree` -- which still runs on the `FamilyOf` screen instance, because
 * `FamilyScreen` calls it unconditionally regardless of which route rendered it -- writes the
 * VIEWER's OWN family to `@footprint/family_tree_v2` even while the screen is displaying someone
 * else's re-centred data (`src/hooks/useFamilyTree.js`, `src/screens/FamilyScreen.js`'s own
 * header comment). That is pre-existing, correct behaviour: the cache is keyed on the signed-in
 * person and is read back as *their* family the next time `FamilyHome` mounts, never as whoever
 * was last viewed through `FamilyOf`. So the first test below does not mock `useFamilyTree`
 * away -- it runs for real, so the assertion that nothing of the VIEWED person reaches
 * `AsyncStorage` is checked in the one scenario where `AsyncStorage` is actually busy doing
 * something (and the test also pins, as its own control, that the viewer's own write still
 * happens -- proving the "nothing of the viewed person" assertion isn't just vacuously true
 * because nothing touched `AsyncStorage` at all).
 *
 * The viewed person's tree (`Zara Khalil` / `u-zara-viewed-marker`, and her husband `Nabil`) is
 * built with the real `toBranchData`/`toListData`/`toMembersData`/`adaptMember` (038 T003), the
 * same functions `getFamilyOf` itself calls -- so what is checked against `AsyncStorage` is what
 * the real transform actually produces, not a hand-drawn stand-in that could drift from it.
 */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
// `getFamilyTree`/`getFamilyAccess`/`getFamilyOf` are stood in; the transforms (`adaptMember`,
// `toBranchData`, `toListData`, `toMembersData`) are the real ones, exactly as FamilyScreen.of
// .test.js already does -- see this file's own header.
jest.mock('../../services/FamilyService', () => {
  const actual = jest.requireActual('../../services/FamilyService');
  return {
    ...actual, getFamilyTree: jest.fn(), getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(),
  };
});
jest.mock('../../services/SocialService', () => {
  const actual = jest.requireActual('../../services/SocialService');
  return { ...actual, getPersonProfile: jest.fn() };
});

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

import FamilyScreen from '../FamilyScreen';
import PersonProfileScreen from '../PersonProfileScreen';
import PersonSheet from '../../components/family/PersonSheet';
import { useAuth } from '../../context/AuthContext';
import {
  getFamilyTree, getFamilyAccess, getFamilyOf,
} from '../../services/FamilyService';
import { getPersonProfile } from '../../services/SocialService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

const {
  adaptMember, toBranchData, toListData, toMembersData,
} = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

// ---------------------------------------------------------------------------
// Two deliberately non-overlapping households: the signed-in viewer's own (Hamid Haddad), and
// somebody else's (Zara Khalil, re-centred via FamilyOf) -- no name, id or surname in common, so
// "did anything of Zara's reach the viewer's cache?" is one unambiguous string search.
// ---------------------------------------------------------------------------

const SIGNED_IN = 'u-hamid';
const VIEWED_USER_ID = 'u-zara-viewed-marker';

const RAW_OWN_TREE = [
  { id: 'own-hamid', name: 'Hamid Haddad', gender: 'male', birthYear: 1990, isOwner: true, linkedUserId: SIGNED_IN },
];

const RAW_VIEWED_TREE = [
  { id: 'zara', name: 'Zara Khalil', gender: 'female', birthYear: 1975, isOwner: true, linkedUserId: VIEWED_USER_ID, spouseId: 'nabil' },
  { id: 'nabil', name: 'Nabil Khalil', gender: 'male', birthYear: 1972, spouseId: 'zara', linkedUserId: 'u-nabil-viewed-marker' },
];

function ownFamilyTreeResult() {
  const members = RAW_OWN_TREE.map(adaptMember);
  return {
    members,
    branch: toBranchData(members),
    list: toListData(members),
    people: toMembersData(members),
  };
}

function viewedFamilyOfResult() {
  const members = RAW_VIEWED_TREE.map(adaptMember);
  const opts = { signedInUserId: SIGNED_IN, ownTree: false };
  return {
    status: 'ok',
    ownerUserId: VIEWED_USER_ID,
    ownerName: 'Zara Khalil',
    sharedAs: 'CloseFamily',
    members,
    branch: toBranchData(members, opts),
    list: toListData(members, opts),
    people: toMembersData(members, opts),
  };
}

/** Every argument of every call to `method`, serialized, so one `.includes()` finds a marker
 * wherever it hides (a string value, a nested object, a JSON-stringified blob). */
function allArgsText(method) {
  return method.mock.calls.map((callArgs) => JSON.stringify(callArgs)).join('\n');
}

/** Whether `marker` appears in any call to any of AsyncStorage's three methods. */
function asyncStorageEverSaw(marker) {
  return [AsyncStorage.setItem, AsyncStorage.getItem, AsyncStorage.removeItem]
    .some((method) => allArgsText(method).includes(marker));
}

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, what) => allTexts(root).some((t) => t.includes(what));

beforeEach(() => {
  jest.clearAllMocks();
  takeFamilyOfData(VIEWED_USER_ID);
  useAuth.mockReturnValue({
    user: { id: SIGNED_IN, firstName: 'Hamid', lastName: 'Haddad', avatarUrl: null },
    accessToken: 'tok',
  });
  getFamilyTree.mockResolvedValue(ownFamilyTreeResult());
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getFamilyOf.mockReset();
  getPersonProfile.mockReset();
  AsyncStorage.getItem.mockResolvedValue(null);
});

afterEach(() => jest.restoreAllMocks());

describe('No cache of another person (038 T028, FR-007)', () => {
  it(
    'FamilyOf: nothing of the viewed person (Zara) reaches AsyncStorage, even though the real '
    + "useFamilyTree hook still runs on this screen instance and still caches the VIEWER's own "
    + 'family -- that write is pre-existing, correct behaviour (T013\'s finding), not a violation',
    async () => {
      const navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
      putFamilyOfData(VIEWED_USER_ID, viewedFamilyOfResult());

      let root;
      await act(async () => {
        root = renderer.create(
          <FamilyViewProvider initialView="me">
            <FamilyScreen
              navigation={navigation}
              route={{ name: 'FamilyOf', params: { userId: VIEWED_USER_ID, firstName: 'Zara' } }}
            />
          </FamilyViewProvider>,
        );
      });
      await flush();
      // The screen actually drew Zara's family -- otherwise the assertions below would be
      // checking a mount that never got as far as rendering anyone's data at all.
      expect(says(root, 'Zara')).toBe(true);

      // Nothing identifying Zara or her household -- name, surname, or account id -- was ever
      // an argument to getItem, setItem or removeItem.
      expect(asyncStorageEverSaw('Zara')).toBe(false);
      expect(asyncStorageEverSaw('Khalil')).toBe(false);
      expect(asyncStorageEverSaw(VIEWED_USER_ID)).toBe(false);
      expect(asyncStorageEverSaw('Nabil')).toBe(false);
      expect(asyncStorageEverSaw('u-nabil-viewed-marker')).toBe(false);

      // The counterfactual: useFamilyTree's own cache write for the VIEWER's own family still
      // happened on this same screen instance. If this assertion failed, the four above would
      // be proving nothing (AsyncStorage never touched at all, by any code path).
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        '@footprint/family_tree_v2',
        expect.stringContaining('Hamid Haddad'),
      );
    },
  );

  it('FamilyOf, cold mount (no handoff): the same holds when the screen itself asks getFamilyOf for the tree', async () => {
    const navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
    getFamilyOf.mockResolvedValue(viewedFamilyOfResult());

    await act(async () => {
      renderer.create(
        <FamilyViewProvider initialView="me">
          <FamilyScreen
            navigation={navigation}
            route={{ name: 'FamilyOf', params: { userId: VIEWED_USER_ID, firstName: 'Zara' } }}
          />
        </FamilyViewProvider>,
      );
    });
    await flush();

    expect(getFamilyOf).toHaveBeenCalledWith('tok', VIEWED_USER_ID, SIGNED_IN);
    expect(asyncStorageEverSaw('Zara')).toBe(false);
    expect(asyncStorageEverSaw('Khalil')).toBe(false);
    expect(asyncStorageEverSaw(VIEWED_USER_ID)).toBe(false);
  });

  it('PersonProfile: viewing someone else\'s profile never touches AsyncStorage at all (no AsyncStorage import exists on this screen)', async () => {
    getPersonProfile.mockResolvedValue({
      status: 'ok',
      profile: {
        name: 'Zara Khalil', avatarUrl: null, location: 'Amman, Jordan', birthDate: null, education: [], employment: [],
      },
    });
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };

    let root;
    await act(async () => {
      root = renderer.create(
        <PersonProfileScreen
          navigation={navigation}
          route={{ params: { userId: VIEWED_USER_ID, name: 'Zara Khalil', from: 'Family' } }}
        />,
      );
    });
    await flush();

    // The profile actually loaded and drew her data (proving the mount reached the real
    // "viewing someone" state, not an early/error return before anything was rendered).
    expect(getPersonProfile).toHaveBeenCalledWith('tok', VIEWED_USER_ID);
    expect(says(root, 'Zara Khalil')).toBe(true);

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  });

  it('PersonProfile: the same holds when the profile cannot be shown (cannotCheck/notAllowed/notFound)', async () => {
    getPersonProfile.mockResolvedValue({ status: 'notAllowed' });
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };

    await act(async () => {
      renderer.create(
        <PersonProfileScreen
          navigation={navigation}
          route={{ params: { userId: VIEWED_USER_ID, name: 'Zara Khalil', from: 'Family' } }}
        />,
      );
    });
    await flush();

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  });

  it('PersonSheet: open for someone else never touches AsyncStorage, for an enabled menu, a disabled one, or the T018 details view', async () => {
    const person = {
      id: 'zara', name: 'Zara Khalil', avatar: null, linkedUserId: VIEWED_USER_ID, gender: 'female',
    };
    const rows = [
      { kind: 'viewProfile', enabled: false, reason: "You're not connected to Zara" },
      { kind: 'viewDetails', enabled: true, reason: null },
      { kind: 'showFamily', enabled: true, reason: null },
    ];
    const details = { birthYear: 1975, deathYear: null, recordedByFirstName: 'Hamid' };

    let tree;
    await act(async () => {
      tree = renderer.create(
        <PersonSheet
          visible
          person={person}
          rows={rows}
          details={details}
          onViewProfile={() => {}}
          onShowFamily={() => {}}
          onClose={() => {}}
        />,
      );
    });
    await flush();

    // Drive the T018 "View details" row too, since that path renders a second subtree of its
    // own (Zara's name, years, "Recorded by") that the write-check must also cover.
    const viewDetailsRow = tree.root.findAll(
      (n) => n.props?.testID === 'person-sheet-row-viewDetails' && typeof n.props?.onPress === 'function',
    )[0];
    await act(async () => { viewDetailsRow.props.onPress(); });
    await flush();
    expect(tree.root.findAllByProps({ testID: 'person-sheet-details-name' }).length).toBeGreaterThan(0);

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  });
});
