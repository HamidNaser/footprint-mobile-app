/**
 * `FullScreenMediaViewer` -- review fix for 033 (prototype comparison): the approved prototype's
 * full-screen state shows a caption/place line under the photo ("Lisbon, day one · 1 / 7"),
 * alongside the position counter this viewer already had. The fix is a new, optional
 * `captionOf` prop (a function deriving a caption string from the current item) -- additive
 * only, since this component is shared with `JournalScreen.js` and `PersonJournalScreen.js`,
 * neither of which pass it.
 *
 * `DerivativeImage` is stood in for, the same way `YearMedia.test.js` already does for this
 * same reason: no media hook or display-copy lifecycle needs to run for these tests, which are
 * about the caption/counter, not the image tile itself.
 */

import React from 'react';
import { FlatList, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import { FullScreenMediaViewer } from '../FullScreenMediaViewer';

global.IS_REACT_ACT_ENVIRONMENT = true;

// The component's own `visible` effect schedules a real `setTimeout(..., 100)` to call the
// FlatList's `scrollToIndex` -- with real timers that fires *after* a test (and this file's
// whole suite) tears down, and `scrollToIndex` crashes outside a real native environment
// (`I18nManager` is undefined under jest), taking the whole process down with it. Fake timers
// mean that `setTimeout` is simply never advanced far enough to fire, which is enough: these
// tests are about the caption, not the initial-scroll behaviour.
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<FullScreenMediaViewer {...props} />);
  });
  return tree;
};

const photo = (id) => ({ id, url: `https://cdn/${id}.jpg`, kind: 'photo' });

// `{ deep: false }` the same way `YearMedia.test.js`'s own `allWith` does: a `testID`'d node is
// both a composite instance and the host instance it renders to, and the default deep search
// would count both.
const captionNode = (tree) => tree.root.findAll(
  (n) => n.props.testID === 'full-screen-media-viewer-caption',
  { deep: false },
);
const counter = (tree) => tree.root.findAll(
  (n) => n.props.testID === 'full-screen-media-viewer-counter',
  { deep: false },
)[0];

describe('FullScreenMediaViewer', () => {
  describe('existing behaviour (no `captionOf` passed -- every caller before this fix)', () => {
    it('renders the bare position counter and nothing else, exactly as before', () => {
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
      });

      expect(counter(tree).props.children).toEqual([1, ' / ', 2]);
      expect(captionNode(tree)).toHaveLength(0);
    });

    it('still renders nothing extra even if the current item happens to carry a `location`', () => {
      // Guards against an implicit read of `item.location` -- the new behaviour must be gated
      // on the `captionOf` prop itself, not on what a media item happens to contain, since an
      // existing caller's media objects are outside this fix's control.
      const tree = render({
        visible: true,
        media: [{ ...photo('p1'), location: { name: 'Lisbon' } }],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
      });

      expect(captionNode(tree)).toHaveLength(0);
    });
  });

  describe('`captionOf` (opt-in)', () => {
    it('renders the caption line it derives from the current item, alongside the counter', () => {
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        captionOf: (item) => `Caption for ${item.id}`,
      });

      expect(captionNode(tree)).toHaveLength(1);
      expect(captionNode(tree)[0].findByType(Text).props.children).toBe('Caption for p1');
      // The existing counter is unaffected.
      expect(counter(tree).props.children).toEqual([1, ' / ', 2]);
    });

    it('renders nothing extra when `captionOf` returns a falsy value for the current item', () => {
      const tree = render({
        visible: true,
        media: [photo('p1')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        captionOf: () => null,
      });

      expect(captionNode(tree)).toHaveLength(0);
    });

    it('follows the current item as the viewer steps through the carousel', () => {
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        captionOf: (item) => (item.id === 'p2' ? 'Second place' : null),
      });

      expect(captionNode(tree)).toHaveLength(0);

      // Drive the FlatList's own viewability callback directly, the same way the component
      // itself wires `onViewableItemsChanged` to `currentIndex`.
      const flatList = tree.root.findByType(FlatList);
      act(() => {
        flatList.props.onViewableItemsChanged({ viewableItems: [{ index: 1 }] });
      });

      expect(captionNode(tree)).toHaveLength(1);
      expect(captionNode(tree)[0].findByType(Text).props.children).toBe('Second place');
    });
  });

  // 036 T013 (research.md R5, FR-011): optional, additive -- every caller before this fix
  // (`JournalScreen.js`, `PersonJournalScreen.js`, `YearMedia.js`) does not pass it and must keep
  // working unchanged.
  describe('`onIndexChange` (opt-in)', () => {
    it('is not called on the initial render', () => {
      const onIndexChange = jest.fn();
      render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        onIndexChange,
      });

      expect(onIndexChange).not.toHaveBeenCalled();
    });

    it('fires with the new index as the reader moves to a different item', () => {
      const onIndexChange = jest.fn();
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2'), photo('p3')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        onIndexChange,
      });

      const flatList = tree.root.findByType(FlatList);
      act(() => {
        flatList.props.onViewableItemsChanged({ viewableItems: [{ index: 1 }] });
      });
      expect(onIndexChange).toHaveBeenCalledTimes(1);
      expect(onIndexChange).toHaveBeenLastCalledWith(1);

      act(() => {
        flatList.props.onViewableItemsChanged({ viewableItems: [{ index: 2 }] });
      });
      expect(onIndexChange).toHaveBeenCalledTimes(2);
      expect(onIndexChange).toHaveBeenLastCalledWith(2);
    });

    it('does not fire again when the viewable item reports the same index', () => {
      const onIndexChange = jest.fn();
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
        onIndexChange,
      });

      const flatList = tree.root.findByType(FlatList);
      act(() => {
        flatList.props.onViewableItemsChanged({ viewableItems: [{ index: 0 }] });
      });
      expect(onIndexChange).not.toHaveBeenCalled();
    });

    it('is safe to omit -- every existing caller without it keeps working unchanged', () => {
      const tree = render({
        visible: true,
        media: [photo('p1'), photo('p2')],
        initialIndex: 0,
        mediaType: 'photo',
        onClose: jest.fn(),
      });

      const flatList = tree.root.findByType(FlatList);
      expect(() => {
        act(() => {
          flatList.props.onViewableItemsChanged({ viewableItems: [{ index: 1 }] });
        });
      }).not.toThrow();
      expect(counter(tree).props.children).toEqual([2, ' / ', 2]);
    });
  });
});
