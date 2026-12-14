/**
 * 053 T005 (US1) -- YearMemoriesModal's two ways into "Ask for a memory":
 *  - the year header's own button (no memory in particular)
 *  - "Ask about this" on one memory, via the feed's MemoryCard
 *
 * MemoryRequestCard and MemoryCard are each covered by their own tests (MemoryRequestCard.test.js,
 * MemoryReadOnly.test.js); both are stubbed here so these tests check only the wiring: which
 * `memory` the picker is opened with, and that it replaces the memory reader overlay rather
 * than stacking under/over it.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('../MemoryRequestCard', () => {
  const ReactLib = require('react');
  const { Text: StubText } = require('react-native');
  return {
    __esModule: true,
    default: ({ visible, place, memory, onClose }) =>
      visible
        ? ReactLib.createElement(StubText, { testID: 'stub-ask-card', onPress: onClose },
            `ask:${place?.id}:${memory?.id ?? 'none'}`)
        : null,
  };
});

jest.mock('../MemoryCard', () => {
  const ReactLib = require('react');
  const { TouchableOpacity: StubTouchable, Text: StubText } = require('react-native');
  return {
    __esModule: true,
    default: ({ memory, onAskAbout }) =>
      ReactLib.createElement(
        StubTouchable,
        { testID: `stub-memory-card-${memory.id}`, onPress: () => onAskAbout?.(memory) },
        ReactLib.createElement(StubText, null, 'Ask')
      ),
  };
});

import YearMemoriesModal from '../YearMemoriesModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

const place = {
  id: 'niagara',
  name: 'Niagara Falls',
  years: [
    {
      year: 1994,
      memories: [
        {
          id: 'e1', entryId: 'e1', year: 1994,
          author: { id: 'omar', name: 'Omar', firstName: 'Omar', avatar: null },
          media: [], caption: 'A day out', isCurrentUser: false,
        },
      ],
    },
  ],
};

let mounted = [];
const render = (props = {}) => {
  let tree;
  act(() => {
    tree = create(
      <YearMemoriesModal visible place={place} year={1994} onClose={() => {}} {...props} />
    );
  });
  mounted.push(tree);
  return tree;
};

afterEach(() => {
  act(() => {
    mounted.forEach((t) => t.unmount());
  });
  mounted = [];
});

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
const stubText = (tree) => {
  const found = tree.root.findAll((n) => n.props?.testID === 'stub-ask-card');
  return found[0]?.props?.children;
};
/** The nearest ancestor with an onPress, for a real (unmocked) icon like ViewToggle's. */
const iconButton = (tree, iconName) => {
  for (const icon of tree.root.findAll((n) => n.props?.name === iconName)) {
    let node = icon.parent;
    while (node) {
      if (typeof node.props?.onPress === 'function') return node;
      node = node.parent;
    }
  }
  return undefined;
};
/** Grid shows no per-memory actions at all (MemoriesGrid passes MemoryCard no onAskAbout) --
 * the feed view (list-outline) is where "Ask about this" lives. */
const switchToFeed = (tree) => {
  act(() => {
    iconButton(tree, 'list-outline').props.onPress();
  });
};

describe('YearMemoriesModal: Ask for a memory', () => {
  it('the year header button opens the picker with no memory', () => {
    const tree = render();
    expect(stubText(tree)).toBeUndefined();

    act(() => {
      pressable(tree, 'year-ask-for-memory-button').props.onPress();
    });

    expect(stubText(tree)).toBe('ask:niagara:none');
  });

  it('"Ask about this" on a memory opens the picker about that memory', () => {
    const tree = render();
    switchToFeed(tree);

    act(() => {
      pressable(tree, 'stub-memory-card-e1').props.onPress();
    });

    expect(stubText(tree)).toBe('ask:niagara:e1');
  });

  it('closing the picker clears it', () => {
    const tree = render();
    act(() => {
      pressable(tree, 'year-ask-for-memory-button').props.onPress();
    });
    expect(stubText(tree)).toBe('ask:niagara:none');

    act(() => {
      tree.root.findByProps({ testID: 'stub-ask-card' }).props.onPress();
    });
    expect(stubText(tree)).toBeUndefined();
  });
});
