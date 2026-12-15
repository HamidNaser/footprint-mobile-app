/**
 * 038 T009/T018 -- `PersonSheet`.
 *
 * What is pinned down here (FR-002, contract `phone-screens.md`):
 *   - the sheet shows the person's name and photo, then the rows `menuFor` handed it, then
 *     **Cancel**, in that order;
 *   - a disabled row shows its `reason` underneath it, greyed;
 *   - **Cancel, the backdrop and `onRequestClose` (the phone's Back) all call `onClose` and
 *     nothing else** -- no `onViewProfile`, no `onShowFamily`;
 *   - only an **enabled** row calls its callback when tapped (`viewProfile` -> `onViewProfile`,
 *     `showFamily` -> `onShowFamily`); a disabled row calls neither, however its `onPress` is
 *     reached.
 *
 * T018 (FR-019, prototype `details-ibrahim`): an enabled `viewDetails` row's tap swaps the
 * sheet's own content for a details view built from the `details` prop -- name and photo (from
 * `person`), years, and "Recorded by …" -- never a callback (there is no `onViewDetails` in the
 * contract).
 *
 * Modelled on `src/components/capture/__tests__/SaveAudienceSheet.test.js`'s helpers and its
 * "every dismissal route, checked together" shape.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import PersonSheet from '../PersonSheet';
import Avatar from '../../Avatar';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PERSON = {
  name: 'Salma Haddad',
  avatar: 'https://example.com/salma.jpg',
  linkedUserId: 'user-1',
  gender: 'female',
};

const ENABLED_ROWS = [
  { kind: 'viewProfile', enabled: true, reason: null },
  { kind: 'showFamily', enabled: true, reason: null },
];

const DISABLED_ROWS = [
  { kind: 'viewProfile', enabled: false, reason: "You're not connected to Salma" },
  { kind: 'showFamily', enabled: false, reason: 'Salma keeps her family private' },
];

let trees = [];
let onViewProfile;
let onShowFamily;
let onClose;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <PersonSheet
        visible
        person={PERSON}
        rows={ENABLED_ROWS}
        onViewProfile={onViewProfile}
        onShowFamily={onShowFamily}
        onClose={onClose}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const nodeAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];

const has = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID).length > 0;

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};

const textIn = (node) => {
  const texts = [];
  node.findAll((n) => typeof n.type === 'string' || typeof n.type === 'function').forEach((n) => {
    const { children } = n.props ?? {};
    if (typeof children === 'string') texts.push(children);
    else if (Array.isArray(children)) children.forEach((c) => {
      if (typeof c === 'string') texts.push(c);
    });
  });
  return texts.join(' ');
};

/** Every testID in render order, first occurrence only (several nodes can share one testID). */
const testIdOrder = (tree) => {
  const ids = tree.root
    .findAll((n) => typeof n.props?.testID === 'string')
    .map((n) => n.props.testID);
  return ids.filter((id, index) => ids.indexOf(id) === index);
};

beforeEach(() => {
  onViewProfile = jest.fn();
  onShowFamily = jest.fn();
  onClose = jest.fn();
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  trees = [];
});

describe('PersonSheet: name, photo, rows, then Cancel (FR-002)', () => {
  it('shows the person\'s name and photo', async () => {
    const tree = await render();

    expect(textIn(nodeAt(tree, 'person-sheet-name'))).toContain('Salma Haddad');

    // `findByType(Avatar)` does not match a `memo`-wrapped component reliably through
    // react-test-renderer (the fiber's `type` is the inner render function, not the outer
    // memo object) -- `displayName`, which `Avatar.js` sets on the memo wrapper, does.
    const avatar = tree.root.findAll((n) => n.type?.displayName === Avatar.displayName)[0];
    expect(avatar).toBeDefined();
    expect(avatar.props.src).toBe(PERSON.avatar);
    expect(avatar.props.name).toBe(PERSON.name);
  });

  it('draws a row for each entry handed to it, labelled for its kind', async () => {
    const tree = await render({
      rows: [
        { kind: 'viewProfile', enabled: true, reason: null },
        { kind: 'showFamily', enabled: true, reason: null },
      ],
    });

    expect(textIn(nodeAt(tree, 'person-sheet-row-viewProfile'))).toContain('View profile');
    expect(textIn(nodeAt(tree, 'person-sheet-row-showFamily'))).toContain("Show Salma's family");
  });

  it('draws "View details" for a viewDetails row', async () => {
    const tree = await render({ rows: [{ kind: 'viewDetails', enabled: true, reason: null }] });

    expect(textIn(nodeAt(tree, 'person-sheet-row-viewDetails'))).toContain('View details');
  });

  it('shows a disabled row\'s reason underneath it, and no reason when there is none', async () => {
    const tree = await render({ rows: DISABLED_ROWS });

    expect(textIn(nodeAt(tree, 'person-sheet-row-viewProfile-reason'))).toContain(
      "You're not connected to Salma",
    );
    expect(textIn(nodeAt(tree, 'person-sheet-row-showFamily-reason'))).toContain(
      'Salma keeps her family private',
    );

    const enabledTree = await render({ rows: ENABLED_ROWS });
    expect(has(enabledTree, 'person-sheet-row-viewProfile-reason')).toBe(false);
    expect(has(enabledTree, 'person-sheet-row-showFamily-reason')).toBe(false);
  });

  it('marks a disabled row as disabled', async () => {
    const tree = await render({ rows: DISABLED_ROWS });

    expect(pressable(tree, 'person-sheet-row-viewProfile').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('orders the sheet as name/photo, then every row, then Cancel', async () => {
    const tree = await render({ rows: DISABLED_ROWS });

    const order = testIdOrder(tree);
    const at = (id) => order.indexOf(id);

    expect(at('person-sheet-name')).toBeGreaterThanOrEqual(0);
    expect(at('person-sheet-name')).toBeLessThan(at('person-sheet-row-viewProfile'));
    expect(at('person-sheet-row-viewProfile')).toBeLessThan(at('person-sheet-row-viewProfile-reason'));
    expect(at('person-sheet-row-viewProfile-reason')).toBeLessThan(at('person-sheet-row-showFamily'));
    expect(at('person-sheet-row-showFamily')).toBeLessThan(at('person-sheet-row-showFamily-reason'));
    expect(at('person-sheet-row-showFamily-reason')).toBeLessThan(at('person-sheet-cancel-button'));
  });

  it('renders nothing while it is not visible', async () => {
    const tree = await render({ visible: false });

    expect(has(tree, 'person-sheet')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('PersonSheet: an enabled row calls its own callback, and only its own', () => {
  it('"View profile" calls onViewProfile, and not onShowFamily or onClose', async () => {
    const tree = await render();

    await tap(tree, 'person-sheet-row-viewProfile');

    expect(onViewProfile).toHaveBeenCalledTimes(1);
    expect(onShowFamily).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Show First\'s family" calls onShowFamily, and not onViewProfile or onClose', async () => {
    const tree = await render();

    await tap(tree, 'person-sheet-row-showFamily');

    expect(onShowFamily).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a disabled "View profile" row never calls onViewProfile', async () => {
    const tree = await render({ rows: DISABLED_ROWS });

    const target = nodeAt(tree, 'person-sheet-row-viewProfile');
    await act(async () => {
      target.props.onPress();
    });

    expect(onViewProfile).not.toHaveBeenCalled();
  });

  it('a disabled "Show First\'s family" row never calls onShowFamily', async () => {
    const tree = await render({ rows: DISABLED_ROWS });

    const target = nodeAt(tree, 'person-sheet-row-showFamily');
    await act(async () => {
      target.props.onPress();
    });

    expect(onShowFamily).not.toHaveBeenCalled();
  });

  it('a "View details" row calls neither onViewProfile nor onShowFamily', async () => {
    const tree = await render({ rows: [{ kind: 'viewDetails', enabled: true, reason: null }] });

    await tap(tree, 'person-sheet-row-viewDetails');

    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });
});

describe('PersonSheet: View details renders in the same sheet (T018, FR-019, prototype details-ibrahim)', () => {
  const IBRAHIM = { name: 'Ibrahim Khoury', avatar: null, linkedUserId: null, gender: 'male' };
  const VIEW_DETAILS_ROWS = [{ kind: 'viewDetails', enabled: true, reason: null }];

  const openDetails = async (props) => {
    const tree = await render(props);
    await tap(tree, 'person-sheet-row-viewDetails');
    return tree;
  };

  it('shows the name, photo, "1908 – 1979" and "Recorded by Salma", replacing the menu', async () => {
    const tree = await openDetails({
      person: { ...IBRAHIM, avatar: 'https://example.com/ibrahim.jpg' },
      rows: VIEW_DETAILS_ROWS,
      details: { birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' },
    });

    expect(textIn(nodeAt(tree, 'person-sheet-details-name'))).toContain('Ibrahim Khoury');
    expect(textIn(nodeAt(tree, 'person-sheet-details-years'))).toContain('1908 – 1979');
    expect(textIn(nodeAt(tree, 'person-sheet-details-recorded-by'))).toContain('Recorded by Salma');

    const avatar = tree.root.findAll((n) => n.type?.displayName === Avatar.displayName)[0];
    expect(avatar.props.src).toBe('https://example.com/ibrahim.jpg');

    // The menu itself is gone -- the details view replaces it, per the prototype.
    expect(has(tree, 'person-sheet-row-viewDetails')).toBe(false);
    expect(has(tree, 'person-sheet-cancel-button')).toBe(false);
  });

  it('handles no photo gracefully (falls back to initials, like the menu header does)', async () => {
    const tree = await openDetails({
      person: IBRAHIM,
      rows: VIEW_DETAILS_ROWS,
      details: { birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' },
    });

    const avatar = tree.root.findAll((n) => n.type?.displayName === Avatar.displayName)[0];
    expect(avatar.props.src).toBeFalsy();
    expect(textIn(nodeAt(tree, 'person-sheet-details-name'))).toContain('Ibrahim Khoury');
  });

  it('shows "Died 1979" when only the death year is known', async () => {
    const tree = await openDetails({
      person: IBRAHIM,
      rows: VIEW_DETAILS_ROWS,
      details: { birthYear: null, deathYear: 1979, recordedByFirstName: 'Salma' },
    });

    expect(textIn(nodeAt(tree, 'person-sheet-details-years'))).toContain('Died 1979');
  });

  it('shows no years line when neither year is known', async () => {
    const tree = await openDetails({
      person: IBRAHIM,
      rows: VIEW_DETAILS_ROWS,
      details: { recordedByFirstName: 'Salma' },
    });

    expect(has(tree, 'person-sheet-details-years')).toBe(false);
    expect(textIn(nodeAt(tree, 'person-sheet-details-recorded-by'))).toContain('Recorded by Salma');
  });

  it('Close calls onClose, and nothing else', async () => {
    const tree = await openDetails({
      person: IBRAHIM,
      rows: VIEW_DETAILS_ROWS,
      details: { birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' },
    });

    await tap(tree, 'person-sheet-details-close-button');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });

  it('a disabled "View details" row never opens the details view', async () => {
    const tree = await render({
      person: IBRAHIM,
      rows: [{ kind: 'viewDetails', enabled: false, reason: null }],
      details: { birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' },
    });

    const target = nodeAt(tree, 'person-sheet-row-viewDetails');
    await act(async () => {
      target.props.onPress();
    });

    expect(has(tree, 'person-sheet-details')).toBe(false);
  });

  it('reopening the sheet starts at the menu again, not mid-details', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <PersonSheet
          visible
          person={IBRAHIM}
          rows={VIEW_DETAILS_ROWS}
          details={{ birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' }}
          onClose={onClose}
        />,
      );
    });
    trees.push(tree);

    await act(async () => {
      tree.root.findAll(
        (n) => n.props?.testID === 'person-sheet-row-viewDetails' && typeof n.props?.onPress === 'function',
      )[0].props.onPress();
    });
    expect(has(tree, 'person-sheet-details')).toBe(true);

    // Closed, then reopened -- same component instance, same as FamilyScreen reusing one sheet.
    await act(async () => {
      tree.update(
        <PersonSheet
          visible={false}
          person={IBRAHIM}
          rows={VIEW_DETAILS_ROWS}
          details={{ birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' }}
          onClose={onClose}
        />,
      );
    });
    await act(async () => {
      tree.update(
        <PersonSheet
          visible
          person={IBRAHIM}
          rows={VIEW_DETAILS_ROWS}
          details={{ birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Salma' }}
          onClose={onClose}
        />,
      );
    });

    expect(has(tree, 'person-sheet-details')).toBe(false);
    expect(has(tree, 'person-sheet-row-viewDetails')).toBe(true);
  });
});

describe('PersonSheet: Cancel, the backdrop and the phone\'s Back all close it with nothing changed (FR-002)', () => {
  it('reports Cancel as a close and changes nothing else', async () => {
    const tree = await render();

    await tap(tree, 'person-sheet-cancel-button');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });

  it('reports the backdrop as a close and changes nothing else', async () => {
    const tree = await render();

    await tap(tree, 'person-sheet-backdrop');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });

  it('reports the hardware back button as a close and changes nothing else', async () => {
    const tree = await render();

    const modal = nodeAt(tree, 'person-sheet-modal');
    expect(modal).toBeDefined();
    expect(typeof modal.props.onRequestClose).toBe('function');

    await act(async () => {
      modal.props.onRequestClose();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });

  it('never calls onViewProfile or onShowFamily on any close route', async () => {
    const tree = await render();
    const modal = nodeAt(tree, 'person-sheet-modal');

    await tap(tree, 'person-sheet-backdrop');
    await tap(tree, 'person-sheet-cancel-button');
    await act(async () => {
      modal.props.onRequestClose();
    });

    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onViewProfile).not.toHaveBeenCalled();
    expect(onShowFamily).not.toHaveBeenCalled();
  });
});

describe('Block row (039 T034)', () => {
  it('draws Block and calls onBlock, never the others', () => {
    const onBlock = jest.fn();
    const onViewProfile = jest.fn();
    let t;
    act(() => {
      t = renderer.create(
        <PersonSheet visible person={PERSON} rows={[{ kind: 'viewProfile', enabled: true, reason: null }, { kind: 'block', enabled: true, reason: null }]}
          onViewProfile={onViewProfile} onBlock={onBlock} onClose={jest.fn()} />,
      );
    });
    const row = t.root.findByProps({ testID: 'person-sheet-row-block' });
    expect(row.props.accessibilityLabel).toBe('Block');
    act(() => row.props.onPress());
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(onViewProfile).not.toHaveBeenCalled();
    act(() => t.unmount());
  });
});
