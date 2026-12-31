/**
 * 025 T007 -- the Places tab as a tree: country > state > city > place (US1).
 *
 * FR-005 / SC-002: the first view is one closed heading per country plus No location, no cards.
 * FR-006: what the viewer opened stays open across a refocus refetch and a pull-to-refresh.
 * FR-008 / R10: tapping a card opens the detail sheet from the list place alone (getPlace pending);
 * tapping a year opens that year's memories.
 * 079 T028a (FR-006, FR-007, FR-018, SC-004): only the selected place has year rows. A test that
 * reads or taps a year first selects its place (tap the card, close the sheet it opens), as a
 * person on the phone would.
 */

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
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

// 077: the screen reads places and pictures in one call; here it answers with whatever getPlaces does.
jest.mock('../../api/PlacesApi', () => {
  const getPlaces = jest.fn();
  return {
    getPlaces,
    getPlace: jest.fn(),
    getPlacesWithPictures: jest.fn(async () => ({ places: await getPlaces(), pictures: [] })),
  };
});

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null } }),
}));

jest.mock('../../components/map/PlaceMapPreview', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: () => ReactLib.createElement(View, { testID: 'map-preview' }) };
});

jest.mock('../../components/media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { style: props.style }) };
});

const mockNavigate = jest.fn();

/** As HomeScreen.test.js mocks it, plus useNavigation. `__refocus()` re-runs every focus effect. */
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ActivityIndicator, Image, Modal, RefreshControl, Text, TextInput } from 'react-native';
import { __refocus } from '@react-navigation/native';

import PlacesScreen from '../PlacesScreen';
import Avatar from '../../components/Avatar';
import { getPlaces, getPlace } from '../../api/PlacesApi';
import { YearMemoriesModal } from '../../components/places';

// `Avatar` is a plain `memo(...)` component: React gives a simple memo component's fiber the
// inner render function as its type, so `findAllByType` needs the inner function, not this
// wrapper object (055 T013).
const AvatarType = Avatar.type ?? Avatar;

const { prototypePlaces, expectedCountryTotals, edgePlaces, expectedEdge } = require('../../utils/__tests__/fixtures/placesRegionsFixture');

global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

// Unmounted after each test, so __refocus() reaches only the screen under test.
let mounted = [];
const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<PlacesScreen />);
  });
  mounted.push(tree);
  await flush();
  return tree;
};

/** Every pressable carrying a testID with this prefix, once each, in screen order. */
const pressables = (tree, prefix) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith(prefix) && typeof n.props.onPress === 'function')
    .forEach((n) => { if (!seen.includes(n.props.testID)) seen.push(n.props.testID); });
  return seen;
};

// Headings listen only when no search is active, so match them by role rather than by onPress.
const groupKeys = (tree) => {
  const seen = [];
  tree.root
    .findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string'
      && n.props.testID.startsWith('places-group-') && n.props.accessibilityRole)
    .forEach((n) => { if (!seen.includes(n.props.testID)) seen.push(n.props.testID); });
  return seen.map((id) => id.slice('places-group-'.length));
};
const cardIds = (tree) => pressables(tree, 'place-card-').map((id) => id.slice('place-card-'.length));

/** The innermost pressable with this testID: the touchable itself, not the component wrapping it. */
const byTestID = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && typeof n.props.onPress === 'function').pop();

// A heading by testID whether or not it listens: while a search is active it carries no onPress.
const headingNode = (tree, id) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === id && n.props.accessibilityRole).pop();

/**
 * 079 (FR-006): select a place as a person does -- tap its card, which opens its sheet -- then
 * close the sheet, leaving the place selected and its years showing in the list.
 */
const selectPlace = async (tree, id) => {
  await act(async () => {
    byTestID(tree, `place-card-${id}`).props.onPress();
  });
  const sheet = tree.root.findAllByType(Modal).find((m) => m.props.presentationStyle === 'pageSheet' && m.props.visible);
  if (sheet) {
    await act(async () => {
      sheet.props.onRequestClose();
    });
  }
};
const yearsShown = (tree) => pressables(tree, 'place-year-');

const tap = async (tree, id) => {
  await act(async () => {
    byTestID(tree, id).props.onPress();
  });
};

// 077 final-review fix (US1 sc.1): the first load opens the path to the first place (here the
// United States' first city), so tests about the countries read the top-level headings only.
const topKeys = (tree) => groupKeys(tree).filter((k) => !k.includes('/'));
const isOpen = (tree, key) => byTestID(tree, `places-group-${key}`).props.accessibilityState?.expanded === true;
const ensureOpen = async (tree, key) => {
  if (!isOpen(tree, key)) await tap(tree, `places-group-${key}`);
};

const ITALY = 'c:IT';
const LAZIO = 'c:IT/r:Lazio';
const ROME = 'c:IT/r:Lazio/t:Rome';

afterEach(() => {
  act(() => {
    mounted.forEach((t) => t.unmount());
  });
  mounted = [];
});

beforeEach(() => {
  jest.clearAllMocks();
  getPlaces.mockImplementation(async () => prototypePlaces);
  getPlace.mockImplementation(() => new Promise(() => {}));
});

describe('PlacesScreen as a tree (025 US1)', () => {
  // 077 final-review fix: was "every heading starts closed" (025 FR-005). 077 US1 scenario 1, the
  // prototype (phone-v2-full) and the web (PlacesPage.openPathTo) open the path to the first place
  // on first load; every other heading still starts closed.
  it('first shows the four headings in order, with only the path to the first place open (077 US1 sc.1)', async () => {
    const tree = await render();
    expect(topKeys(tree)).toEqual(['c:US', 'c:IT', 'c:JO', 'none']);

    const headers = topKeys(tree).map((k) => byTestID(tree, `places-group-${k}`));
    expect(headers.map((h) => h.props.accessibilityLabel)).toEqual(
      Object.entries(expectedCountryTotals.everyone).map(([name, n]) => `${name}, ${n} memories`),
    );
    expect(headers.map((h) => h.props.accessibilityState.expanded)).toEqual([true, false, false, false]);

    // One path is open, country > state > city, down to its cards; nothing else is.
    const open = groupKeys(tree).filter((k) => isOpen(tree, k));
    expect(open).toHaveLength(3);
    expect(open[1].startsWith(`${open[0]}/r:`)).toBe(true);
    expect(open[2].startsWith(`${open[1]}/t:`)).toBe(true);
    expect(cardIds(tree).length).toBeGreaterThan(0);
    // 079 (FR-001): the open city's cards follow its row directly, with no "Places in <city>" heading.
    expect(tree.root.findAll((n) => n.props.testID === `places-in-${open[2]}`)).toHaveLength(0);
  });

  it('opens Italy, Lazio, Rome to show Rome\'s cards; tapping Italy again hides them (US1.2, US1.3)', async () => {
    const tree = await render();
    await tap(tree, 'places-group-c:US'); // close the first-load path, so only Italy is open below
    await tap(tree, `places-group-${ITALY}`);
    expect(groupKeys(tree)).toEqual(['c:US', ITALY, LAZIO, 'c:IT/r:Tuscany', 'c:JO', 'none']);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
    expect(cardIds(tree)).toEqual(['p-colosseum', 'p-trastevere']);

    // 079 T028a (FR-006, FR-018): was "each card keeps its years beside it". No place is selected,
    // so no card shows years; selecting one shows its years only, and selecting another moves
    // them (SC-004: years under exactly one place every time).
    expect(yearsShown(tree)).toEqual([]);
    await selectPlace(tree, 'p-colosseum');
    expect(yearsShown(tree)).toEqual(['place-year-p-colosseum-2023', 'place-year-p-colosseum-2019']);
    await selectPlace(tree, 'p-trastevere');
    expect(yearsShown(tree).length).toBeGreaterThan(0);
    expect(yearsShown(tree).every((id) => id.startsWith('place-year-p-trastevere-'))).toBe(true);

    await tap(tree, `places-group-${ITALY}`);
    expect(topKeys(tree)).toEqual(['c:US', ITALY, 'c:JO', 'none']);
    expect(cardIds(tree)).toEqual([]);
  });

  it('keeps Italy and Rome open after a refocus refetch and a pull-to-refresh (FR-006)', async () => {
    const tree = await render();
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
    expect(getPlaces).toHaveBeenCalledTimes(1);
    // The first-load path (United States, to Oak Park) stays open too; a refetch reopens or closes nothing.
    const OPEN_CARDS = ['p-oak-park', 'p-colosseum', 'p-trastevere'];
    expect(cardIds(tree)).toEqual(OPEN_CARDS);

    await act(async () => {
      __refocus();
    });
    await flush();
    expect(getPlaces).toHaveBeenCalledTimes(2);
    expect(cardIds(tree)).toEqual(OPEN_CARDS);

    await act(async () => {
      tree.root.findByType(RefreshControl).props.onRefresh();
    });
    await flush();
    expect(getPlaces).toHaveBeenCalledTimes(3);
    expect(cardIds(tree)).toEqual(OPEN_CARDS);
    expect(byTestID(tree, `places-group-${ITALY}`).props.accessibilityState.expanded).toBe(true);
    expect(byTestID(tree, `places-group-${ROME}`).props.accessibilityState.expanded).toBe(true);
  });

  it('tapping a card opens the detail sheet from the list place while getPlace is pending (FR-008, R10)', async () => {
    const tree = await render();
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
    await tap(tree, 'place-card-p-colosseum');

    expect(getPlace).toHaveBeenCalledWith('p-colosseum');
    const sheet = tree.root.findAllByType(Modal).find((m) => m.props.presentationStyle === 'pageSheet' && m.props.visible);
    expect(sheet).toBeTruthy();
    const texts = sheet.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(texts).toContain('Colosseum');
    // 2023: 4 + 3, 2019: 5 + 5 + 4, read from the list place's derived years.
    expect(texts).toContain('21');
    expect(texts).toContain('7 memories');
  });

  // 079 T028a (FR-007): the place is selected first -- only then are its years there to tap.
  it('selecting a place, then tapping one of its year rows, opens that year\'s memories (FR-008, 079 FR-007)', async () => {
    const tree = await render();
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
    expect(byTestID(tree, 'place-year-p-colosseum-2019')).toBeFalsy();
    await selectPlace(tree, 'p-colosseum');
    await tap(tree, 'place-year-p-colosseum-2019');

    const modal = tree.root.findByType(YearMemoriesModal);
    expect(modal.props.visible).toBe(true);
    expect(modal.props.year).toBe(2019);
    // The original adapted place, not the tree node.
    expect(modal.props.place).toBe(prototypePlaces[0]);
  });
});

describe('PlacesScreen header avatar (055 T013, User Story 3 item 5)', () => {
  it('draws the signed-in person with components/Avatar, never a stranger photo', async () => {
    const tree = await render();

    // The fixture's user ('Nadia') has no avatarUrl, so the header must fall back to
    // Avatar's own initials rather than to the old randomuser.me default.
    const headerAvatar = tree.root.findAllByType(AvatarType).find((node) => node.props.name === 'Nadia');
    expect(headerAvatar).toBeDefined();
    expect(headerAvatar.props.src).toBeFalsy();

    const uris = tree.root.findAllByType(Image).map((img) => img.props.source?.uri).filter(Boolean);
    expect(uris.some((uri) => uri.includes('randomuser.me'))).toBe(false);
  });
});

describe('PlacesScreen buttons (025 US2)', () => {
  const openRome = async (tree) => {
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
  };
  const reachable = (tree) => [...groupKeys(tree), ...cardIds(tree)];
  /** The pictures and the count shown on one year row. */
  const yearRow = (tree, id) => {
    const row = byTestID(tree, id);
    return {
      faces: row.findAllByType(Image).map((i) => i.props.source.uri),
      count: row.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).pop(),
    };
  };
  const face = (name) => `https://example.test/avatars/${name}.jpg`;
  const buttonLabels = (tree) =>
    pressables(tree, 'places-filter-').map((id) => byTestID(tree, id).findAllByType(Text).map((t) => t.props.children).pop());

  it('offers exactly Everyone, Family, Friends and no Following (FR-011)', async () => {
    const tree = await render();
    expect(buttonLabels(tree)).toEqual(['Everyone', 'Family', 'Friends']);
  });

  it('Friends shows Colosseum 2019 with the viewer and Omar only, same places and headings (FR-013)', async () => {
    const tree = await render();
    await openRome(tree);
    await selectPlace(tree, 'p-colosseum');
    const before = reachable(tree);
    expect(yearRow(tree, 'place-year-p-colosseum-2019')).toEqual({
      faces: [face('me'), face('sami'), face('omar')], count: '14 memories',
    });

    await tap(tree, 'places-filter-friends');
    expect(yearRow(tree, 'place-year-p-colosseum-2019')).toEqual({ faces: [face('me'), face('omar')], count: '9 memories' });
    expect(reachable(tree).sort()).toEqual(before.sort());
  });

  it('Family shows the viewer and Sami for Colosseum 2019', async () => {
    const tree = await render();
    await openRome(tree);
    await selectPlace(tree, 'p-colosseum');
    const before = reachable(tree);
    await tap(tree, 'places-filter-family');
    expect(yearRow(tree, 'place-year-p-colosseum-2019')).toEqual({ faces: [face('me'), face('sami')], count: '10 memories' });
    expect(reachable(tree).sort()).toEqual(before.sort());
  });

  it('switching asks the server nothing and shows no loading indicator (FR-014, SC-003)', async () => {
    const tree = await render();
    await openRome(tree);
    const calls = getPlaces.mock.calls.length;
    for (const b of ['friends', 'family', 'everyone']) {
      await tap(tree, `places-filter-${b}`);
      expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    }
    expect(getPlaces).toHaveBeenCalledTimes(calls);
  });
});

describe('PlacesScreen counts mean memories (025 US3)', () => {
  const openRome = async (tree) => {
    await tap(tree, `places-group-${ITALY}`);
    await tap(tree, `places-group-${LAZIO}`);
    await tap(tree, `places-group-${ROME}`);
  };
  const headingLabels = (tree) => groupKeys(tree).map((k) => headingNode(tree, `places-group-${k}`).props.accessibilityLabel);
  const badgeText = (tree, id) => byTestID(tree, id).findAllByType(Text).map((t) => [].concat(t.props.children).join('')).pop();
  const yearIds = (tree, prefix) => pressables(tree, prefix);

  it('year rows read 7 and 14 memories under Everyone, not 2 and 3 (US3.1, FR-009)', async () => {
    const tree = await render();
    await openRome(tree);
    await selectPlace(tree, 'p-colosseum');
    expect(badgeText(tree, 'place-year-p-colosseum-2023')).toBe('7 memories');
    expect(badgeText(tree, 'place-year-p-colosseum-2019')).toBe('14 memories');
  });

  it('the Rome and Lazio headings read 26 and Italy 37 (US3.2, FR-003)', async () => {
    const tree = await render();
    await openRome(tree);
    const labels = headingLabels(tree);
    expect(labels).toContain('Rome, 26 memories');
    expect(labels).toContain('Lazio, 26 memories');
    expect(labels).toContain('Italy, 37 memories');
  });

  it('under Friends the country headings read 34 / 29 / 11 / 4 in the order they then appear (US3.3)', async () => {
    const tree = await render();
    await tap(tree, 'places-filter-friends');
    const top = topKeys(tree).map((k) => headingNode(tree, `places-group-${k}`).props.accessibilityLabel);
    expect(top.map((l) => l.split(', ').pop())).toEqual(['34 memories', '29 memories', '11 memories', '4 memories']);
    expect(groupKeys(tree).pop()).toBe('none');
  });

  describe('with the edge fixture', () => {
    const FL = 'c:FL/r:North';
    beforeEach(() => {
      getPlaces.mockImplementation(async () => edgePlaces);
    });
    const openFlip = async (tree) => {
      await ensureOpen(tree, 'c:FL');
      await ensureOpen(tree, FL);
    };
    const cityNames = (tree) => groupKeys(tree).filter((k) => k.startsWith(`${FL}/t:`)).map((k) => k.split('/t:')[1]);

    it('switching to Friends flips the two cities on screen (US3 scenario 3)', async () => {
      const tree = await render();
      await openFlip(tree);
      expect(cityNames(tree)).toEqual(expectedEdge.flipCityOrder.everyone.map(([n]) => n));
      await tap(tree, 'places-filter-friends');
      expect(cityNames(tree)).toEqual(expectedEdge.flipCityOrder.friends.map(([n]) => n));
      await tap(tree, 'places-filter-everyone');
      expect(cityNames(tree)).toEqual(expectedEdge.flipCityOrder.everyone.map(([n]) => n));
    });

    it('the friend-only year is absent under Family and present under Everyone and Friends (FR-009a)', async () => {
      const tree = await render();
      await ensureOpen(tree, 'c:YL');
      await ensureOpen(tree, 'c:YL/r:Yregion');
      await ensureOpen(tree, 'c:YL/r:Yregion/t:Yton');
      await selectPlace(tree, 'e-old-mill');
      const years = () => yearIds(tree, 'place-year-e-old-mill-').map((i) => Number(i.split('-').pop()));
      expect(years()).toEqual(expectedEdge.friendOnlyYear.everyoneYears);
      await tap(tree, 'places-filter-family');
      expect(years()).toEqual(expectedEdge.friendOnlyYear.familyYears);
      await tap(tree, 'places-filter-friends');
      expect(years()).toEqual(expectedEdge.friendOnlyYear.friendsYears);
    });
  });
});

describe('PlacesScreen search inside the tree (025 US4)', () => {
  // 082 T006: the search field opens from the top's search button, so open it first if needed.
  const type = async (tree, text) => {
    if (!tree.root.findAllByType(TextInput).length) {
      await act(async () => { byTestID(tree, 'places-search-toggle').props.onPress(); });
    }
    await act(async () => {
      tree.root.findByType(TextInput).props.onChangeText(text);
    });
  };
  const headingLabels = (tree) => groupKeys(tree).map((k) => headingNode(tree, `places-group-${k}`).props.accessibilityLabel);
  const allText = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

  it('"col" with all closed shows only Italy > Lazio > Rome > Colosseum, opened (US4.1)', async () => {
    const tree = await render();
    await type(tree, 'col');
    expect(groupKeys(tree)).toEqual([ITALY, LAZIO, ROME]);
    expect(cardIds(tree)).toEqual(['p-colosseum']);
    expect(headingLabels(tree)).toEqual(['Italy, 21 memories', 'Lazio, 21 memories', 'Rome, 21 memories']);
    // 079 (FR-006): a search result shows its years only once it is selected.
    expect(yearsShown(tree)).toEqual([]);
    await selectPlace(tree, 'p-colosseum');
    expect(yearsShown(tree)).toEqual(['place-year-p-colosseum-2023', 'place-year-p-colosseum-2019']);
  });

  it('matches a subtitle: "overland" shows Oak Park (FR-016)', async () => {
    const tree = await render();
    await type(tree, 'overland');
    expect(cardIds(tree)).toEqual(['p-oak-park']);
  });

  it('tapping a heading while searching changes nothing, and clearing restores the earlier state', async () => {
    const tree = await render();
    await tap(tree, 'places-group-c:JO');
    const before = groupKeys(tree);
    await type(tree, 'col');
    const during = groupKeys(tree);
    for (const key of [ITALY, ROME]) {
      const onPress = headingNode(tree, `places-group-${key}`).props.onPress;
      if (onPress) await act(async () => { onPress(); });
    }
    expect(groupKeys(tree)).toEqual(during);
    expect(cardIds(tree)).toEqual(['p-colosseum']);
    await type(tree, '');
    expect(groupKeys(tree)).toEqual(before);
    expect(byTestID(tree, 'places-group-c:JO').props.accessibilityState.expanded).toBe(true);
    expect(byTestID(tree, `places-group-${ITALY}`).props.accessibilityState.expanded).toBe(false);
  });

  it('while searching, headings are plain headers: no onPress, role header, no expanded state', async () => {
    const tree = await render();
    expect(headingNode(tree, `places-group-${ITALY}`).props.accessibilityRole).toBe('button');
    await type(tree, 'col');
    for (const key of [ITALY, LAZIO, ROME]) {
      const h = headingNode(tree, `places-group-${key}`);
      expect(h.props.accessibilityRole).toBe('header');
      expect(h.props.onPress).toBeUndefined();
      expect(h.props.accessibilityState).toBeUndefined();
    }
    await type(tree, '');
    expect(headingNode(tree, `places-group-${ITALY}`).props.accessibilityRole).toBe('button');
  });

  it('a whitespace-only search changes nothing', async () => {
    const tree = await render();
    const keys = groupKeys(tree);
    const cards = cardIds(tree);
    await type(tree, '   ');
    expect(groupKeys(tree)).toEqual(keys);
    expect(cardIds(tree)).toEqual(cards);
    expect(topKeys(tree)).toEqual(['c:US', ITALY, 'c:JO', 'none']);
  });

  it('"zzz" shows the no-match message (FR-018)', async () => {
    const tree = await render();
    await type(tree, 'zzz');
    expect(groupKeys(tree)).toEqual([]);
    expect(allText(tree)).toContain('Try a different search');
  });

  it('picking the audience and then searching applies the search and the audience counts together', async () => {
    const tree = await render();
    // 082 T006: the switch gives way to the search field while it is open, so pick the audience
    // first, then search; the search and the audience's counts still apply together.
    await tap(tree, 'places-filter-friends');
    await type(tree, 'col');
    expect(tree.root.findByType(TextInput).props.value).toBe('col');
    expect(cardIds(tree)).toEqual(['p-colosseum']);
    // Friends: Colosseum 2019 is 9 (FR-013) plus 2023's 4.
    expect(headingLabels(tree)[2]).toBe('Rome, 13 memories');
  });
});

describe('PlacesScreen when connections cannot be determined (025 US5)', () => {
  // The error the real API throws for the server's 503 (PlacesApi.getPlaces).
  const unavailable = () => Object.assign(new Error('Service Unavailable'), {
    status: 503,
    code: 'CONNECTIONS_UNAVAILABLE',
    data: { reason: 'connections_unavailable' },
  });
  const allText = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join(' | ');
  let warn;
  beforeEach(() => {
    // The screen logs every failed load with console.warn today; keep the output pristine.
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  const refocus = async () => {
    await act(async () => { __refocus(); });
    await flush();
  };

  it('first load shows the message and Try again, no headings, no "No places yet" (US5.2, SC-006)', async () => {
    getPlaces.mockImplementation(async () => { throw unavailable(); });
    const tree = await render();
    const text = allText(tree);
    expect(text).toContain("Couldn't load your places");
    expect(text).toContain('Try again');
    expect(text).toContain("We couldn't check who your family and friends are right now.");
    expect(text).not.toContain('No places yet');
    expect(text).not.toContain('503');
    expect(groupKeys(tree)).toEqual([]);
  });

  it('Try again requests the list again and shows the tree on success (US5.3)', async () => {
    getPlaces.mockImplementationOnce(async () => { throw unavailable(); });
    const tree = await render();
    expect(getPlaces).toHaveBeenCalledTimes(1);
    const retry = tree.root.findAll((n) => typeof n.props.onPress === 'function'
      && n.findAllByType(Text).some((t) => t.props.children === 'Try again')).pop();
    await act(async () => { retry.props.onPress(); });
    await flush();
    expect(getPlaces).toHaveBeenCalledTimes(2);
    expect(topKeys(tree)).toEqual(['c:US', ITALY, 'c:JO', 'none']);
    expect(allText(tree)).not.toContain("Couldn't load your places");
  });

  it('a refocus refetch answered unavailable clears the list on screen (US5.4, FR-019)', async () => {
    const tree = await render();
    expect(topKeys(tree)).toHaveLength(4);
    getPlaces.mockImplementationOnce(async () => { throw unavailable(); });
    await refocus();
    expect(groupKeys(tree)).toEqual([]);
    expect(allText(tree)).toContain("Couldn't load your places");
    expect(allText(tree)).not.toContain('No places yet');
  });

  it('a pull-to-refresh answered unavailable clears the list the same way', async () => {
    const tree = await render();
    getPlaces.mockImplementationOnce(async () => { throw unavailable(); });
    await act(async () => { tree.root.findByType(RefreshControl).props.onRefresh(); });
    await flush();
    expect(groupKeys(tree)).toEqual([]);
    expect(allText(tree)).toContain("Couldn't load your places");
  });

  it('a refetch failing with a network error leaves the list (FR-020)', async () => {
    const tree = await render();
    getPlaces.mockImplementationOnce(async () => { throw Object.assign(new Error('Network request failed'), { code: 'NETWORK' }); });
    await refocus();
    expect(topKeys(tree)).toEqual(['c:US', ITALY, 'c:JO', 'none']);
    expect(allText(tree)).not.toContain("Couldn't load your places");
  });

  it('a generic first-load error still shows today\'s message and detail (FR-020)', async () => {
    getPlaces.mockImplementation(async () => { throw Object.assign(new Error('Boom'), { status: 500, code: 'SERVER' }); });
    const tree = await render();
    const text = allText(tree);
    expect(text).toContain("Couldn't load places");
    expect(text).toContain('Boom');
    expect(text).toContain('Try again');
  });

  it('keeps the message, never "No places yet", while a refocus after unavailable is pending (FR-019)', async () => {
    const tree = await render();
    getPlaces.mockImplementationOnce(async () => { throw unavailable(); });
    await refocus();
    let resolve;
    getPlaces.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
    await refocus();
    expect(allText(tree)).not.toContain('No places yet');
    expect(allText(tree)).toContain("Couldn't load your places");
    await act(async () => { resolve(prototypePlaces); });
    await flush();
    expect(topKeys(tree)).toEqual(['c:US', ITALY, 'c:JO', 'none']);
    expect(allText(tree)).not.toContain("Couldn't load your places");
  });

  it('an older answer arriving after a newer unavailable one is ignored (overlapping loads)', async () => {
    const tree = await render();
    let resolveOld;
    let rejectNew;
    getPlaces.mockImplementationOnce(() => new Promise((r) => { resolveOld = r; }));
    getPlaces.mockImplementationOnce(() => new Promise((_, rj) => { rejectNew = rj; }));
    await refocus();
    await act(async () => { tree.root.findByType(RefreshControl).props.onRefresh(); });
    await act(async () => { rejectNew(unavailable()); });
    await flush();
    expect(allText(tree)).toContain("Couldn't load your places");
    await act(async () => { resolveOld(prototypePlaces); });
    await flush();
    expect(groupKeys(tree)).toEqual([]);
    expect(allText(tree)).toContain("Couldn't load your places");
  });

  it('an empty list shows "No places yet" (FR-021)', async () => {
    getPlaces.mockImplementation(async () => []);
    const tree = await render();
    expect(allText(tree)).toContain('No places yet');
    expect(allText(tree)).not.toContain("Couldn't load");
  });
});
