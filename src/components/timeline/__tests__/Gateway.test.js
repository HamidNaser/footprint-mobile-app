/**
 * 033 T026 -- `Gateway.js` (FR-017): "At the start of a life the parents' lives MUST be offered
 * below the highlights, as on the web."
 *
 * The web's own signal for "start of a life" is server-computed (`LifelineYearDetailResponse`'s
 * `IsBirthYear`/`Gateway`, mirrored in `lifelineService.js`'s own mock: `gateway: isBirthYear ?
 * [...] : []`), and `contracts/server-calls.md` already lists `gateway` as part of the phone's
 * own highlights read. So this component takes that list as given rather than recomputing
 * "start of a life" from the years list itself -- it renders nothing when `gateway` is empty or
 * absent, and one branch per parent actually in it, never a placeholder for one that is not
 * (unlike `PeopleRail.js`'s own generation switch, which keeps both halves drawn for a stable
 * layout as its window scrolls -- a one-time offer at the bottom of a page has no such window).
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import Gateway from '../Gateway';
import {
  TIMELINE_GATEWAY_KICKER_TEXT,
  TIMELINE_GATEWAY_TITLE_TEXT,
  TIMELINE_GATEWAY_SUBTITLE_TEXT,
} from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

function byTestId(tree, testID) {
  const matches = tree.root.findAllByProps({ testID });
  return matches.length ? matches[0] : null;
}

const FATHER_PARENT = {
  personId: 'p-father', name: 'Yousef', avatar: null, birthYear: 1938, relationship: 'father', isSelf: false,
};
const MOTHER_PARENT = {
  personId: 'p-mother', name: 'Huda', avatar: null, birthYear: 1942, relationship: 'mother', isSelf: false,
};

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<Gateway {...props} />);
  });
  return tree;
}

describe('rendering nothing', () => {
  it('renders nothing when gateway is absent', async () => {
    const tree = await mount({});
    expect(tree.toJSON()).toBeNull();
  });

  it('renders nothing when gateway is an empty list (every other year)', async () => {
    const tree = await mount({ gateway: [] });
    expect(tree.toJSON()).toBeNull();
  });
});

describe('FR-017: offered below the highlights, at the start of a life', () => {
  it('shows the kicker, title and subtitle once the year carries a gateway', async () => {
    const tree = await mount({ gateway: [FATHER_PARENT, MOTHER_PARENT] });

    expect(byTestId(tree, 'timeline-gateway')).toBeTruthy();
    expect(shows(tree, new RegExp(TIMELINE_GATEWAY_KICKER_TEXT, 'i'))).toBe(true);
    expect(shows(tree, new RegExp(TIMELINE_GATEWAY_TITLE_TEXT))).toBe(true);
    expect(shows(tree, new RegExp(TIMELINE_GATEWAY_SUBTITLE_TEXT))).toBe(true);
  });

  it('offers one branch per parent the server actually sent, each with its own name and birth year', async () => {
    const tree = await mount({ gateway: [FATHER_PARENT, MOTHER_PARENT] });

    expect(byTestId(tree, 'gateway-branch-p-father')).toBeTruthy();
    expect(byTestId(tree, 'gateway-branch-p-mother')).toBeTruthy();
    expect(shows(tree, /Yousef/)).toBe(true);
    expect(shows(tree, /1938/)).toBe(true);
    expect(shows(tree, /Huda/)).toBe(true);
    expect(shows(tree, /1942/)).toBe(true);
  });

  it('offers only whichever parent is recorded -- no placeholder for the other', async () => {
    const tree = await mount({ gateway: [FATHER_PARENT] });

    expect(byTestId(tree, 'gateway-branch-p-father')).toBeTruthy();
    expect(byTestId(tree, 'gateway-branch-p-mother')).toBeNull();
    expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(1);
  });
});

describe('choosing a parent', () => {
  it('tapping a branch calls onSelectParent with that parent object, unchanged', async () => {
    const onSelectParent = jest.fn();
    const tree = await mount({ gateway: [FATHER_PARENT, MOTHER_PARENT], onSelectParent });

    await act(async () => { byTestId(tree, 'gateway-branch-p-mother').props.onPress(); });

    expect(onSelectParent).toHaveBeenCalledWith(MOTHER_PARENT);
    expect(onSelectParent).toHaveBeenCalledTimes(1);
  });

  it('does nothing (and does not throw) when onSelectParent is not given', async () => {
    const tree = await mount({ gateway: [FATHER_PARENT] });

    await expect(act(async () => {
      byTestId(tree, 'gateway-branch-p-father').props.onPress();
    })).resolves.not.toThrow();
  });
});
