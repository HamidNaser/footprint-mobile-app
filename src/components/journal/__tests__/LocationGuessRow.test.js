/**
 * 098 T024 (FR-007, FR-010, US3 Acceptance Scenarios 1/5/6; edge case "not shown offline"):
 * failing tests for `LocationGuessRow`, written first per TDD.
 *
 * Confirm/change/remove's actual wiring (API calls) is Task 14's job (T025/T026) -- this suite
 * only checks that the three icons are present, directly on the row, and call whatever handler
 * props are passed, not that they do anything to the server.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import LocationGuessRow, {
  LOCATION_GUESS_WORD,
  LOCATION_GUESS_ONLY_YOU_TEXT,
} from '../LocationGuessRow';

const GUESS = {
  lat: 41.8781,
  lng: -87.6298,
  name: 'Near Chicago, IL',
  fromEntryId: 'entry-1',
  minutesApart: 12,
};

function render(props) {
  let tree;
  act(() => {
    tree = create(<LocationGuessRow {...props} />);
  });
  return tree;
}

const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

// Several RN wrapper layers (TouchableOpacity -> Pressable -> View) all forward `testID`, so a
// composite-aware `findAllByProps` over-counts; this codebase's own convention
// (`JournalEntryCard.map.test.js`'s own `isHost`/`withTestId`) counts only the host node.
const isHost = (node) => typeof node.type === 'string';
const withTestId = (tree, testID) =>
  tree.root.findAll((node) => isHost(node) && node.props?.testID === testID);

describe('LocationGuessRow', () => {
  it('shows nothing when there is no guess (Acceptance Scenario 6, FR-007)', () => {
    const tree = render({ guess: null });
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
  });

  it('shows nothing when guess is undefined (not shown offline: a cached entry has no field at all)', () => {
    const tree = render({});
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
  });

  it('shows the place and the word "guess" when a guess is present (Acceptance Scenario 1)', () => {
    const tree = render({ guess: GUESS });
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
    expect(texts(tree).join(' | ')).toContain(`Near Chicago, IL · ${LOCATION_GUESS_WORD}`);
  });

  it('shows a line saying only the author sees it (FR-007)', () => {
    const tree = render({ guess: GUESS });
    expect(texts(tree)).toContain(LOCATION_GUESS_ONLY_YOU_TEXT);
  });

  it('says where the guess came from, then who sees it, in one note (approved drawing)', () => {
    const source = { time: { hour: 10, minute: 20 }, minutesApart: 80, direction: 'earlier' };
    const tree = render({ guess: GUESS, source });
    expect(texts(tree)).toContain(
      'Placed from your entry at 10:20 am (about 1 h 20 min earlier). '
      + 'Only you see this. Others see the note with no place.',
    );
  });

  it('shows three icons directly on the row: confirm, change, remove (FR-007)', () => {
    const tree = render({ guess: GUESS });
    expect(withTestId(tree, 'location-guess-confirm')).toHaveLength(1);
    expect(withTestId(tree, 'location-guess-change')).toHaveLength(1);
    expect(withTestId(tree, 'location-guess-remove')).toHaveLength(1);
  });

  it('renders no menu and no pop-up surface (FR-007 "No menu and no pop-up")', () => {
    const tree = render({ guess: GUESS });
    expect(tree.root.findAllByType(require('react-native').Modal)).toHaveLength(0);
  });

  it('calls onConfirm when the confirm icon is pressed', () => {
    const onConfirm = jest.fn();
    const tree = render({ guess: GUESS, onConfirm });
    act(() => {
      tree.root.findByProps({ testID: 'location-guess-confirm' }).props.onPress();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onChange when the change icon is pressed', () => {
    const onChange = jest.fn();
    const tree = render({ guess: GUESS, onChange });
    act(() => {
      tree.root.findByProps({ testID: 'location-guess-change' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('calls onRemove when the remove icon is pressed', () => {
    const onRemove = jest.fn();
    const tree = render({ guess: GUESS, onRemove });
    act(() => {
      tree.root.findByProps({ testID: 'location-guess-remove' }).props.onPress();
    });
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('does not throw when pressed with no handler props wired (Task 14 not landed yet)', () => {
    const tree = render({ guess: GUESS });
    expect(() => {
      act(() => {
        tree.root.findByProps({ testID: 'location-guess-confirm' }).props.onPress();
        tree.root.findByProps({ testID: 'location-guess-change' }).props.onPress();
        tree.root.findByProps({ testID: 'location-guess-remove' }).props.onPress();
      });
    }).not.toThrow();
  });

  it('shows no "guess" word when there is a real place and no guess is passed at all (Acceptance Scenario 6)', () => {
    // The caller (JournalComposeModal) is what decides "real place wins" by never passing a
    // guess down in that case -- this just confirms the row itself has nothing to show then.
    const tree = render({ guess: undefined });
    expect(texts(tree).some((t) => t.includes(LOCATION_GUESS_WORD))).toBe(false);
  });
});
