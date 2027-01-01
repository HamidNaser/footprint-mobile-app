/**
 * ImportReview (feature 080, T037; FR-007, FR-010, FR-011, FR-012): the Review of the Import
 * screen, and the full "See all" page of the chosen photographs. Props in, taps out: the Import
 * screen owns the choice, the journal and the run (ImportScreen.test.js covers the wiring).
 */
import React from 'react';
import { Alert, Modal, Text } from 'react-native';
import { Image } from 'expo-image';
import renderer, { act } from 'react-test-renderer';
import ImportReview, { ChosenPhotosPage } from '../ImportReview';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mounted = [];
afterEach(() => { mounted.splice(0).forEach((tree) => act(() => tree.unmount())); });

const ROWS = {
  groups: [
    { id: 'year:2025', kind: 'year', label: '2025', count: 3310, total: 3310, loading: false },
    { id: 'album:lisbon', kind: 'album', label: 'Lisbon trip', count: 312, total: 312, loading: false },
    { id: 'month:2024-03', kind: 'month', label: 'March 2024', count: 40, total: 40, loading: false },
  ],
  singles: 5,
  total: 3667,
};

const loadAsset = jest.fn(async (id) => ({ id, uri: `ph://${id}` }));

async function render(props) {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <ImportReview
        rows={ROWS}
        journalName="My Journal"
        videos={0}
        previewIds={[]}
        loadAsset={loadAsset}
        onRemoveGroup={() => {}}
        onRemoveSingles={() => {}}
        onSeeAll={() => {}}
        onImport={() => {}}
        {...props}
      />,
    );
  });
  mounted.push(tree);
  return tree;
}

const texts = (tree) => (tree.root ?? tree).findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const has = (tree, pattern) => texts(tree).some((t) => pattern.test(t));
const byId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id && n.props.accessibilityRole === 'button')[0];
const importButton = (tree) => byId(tree, 'review-import');

beforeEach(() => { loadAsset.mockClear(); });

describe('ImportReview', () => {
  it('lists each group with its count, the single photographs, the total and the journal', async () => {
    const tree = await render();
    expect(has(tree, /^Year 2025$/)).toBe(true);
    expect(has(tree, /^3,310 photographs$/)).toBe(true);
    expect(has(tree, /^Lisbon trip$/)).toBe(true);
    expect(has(tree, /^Album · 312 photographs$/)).toBe(true);
    expect(has(tree, /^March 2024$/)).toBe(true);
    expect(has(tree, /^40 photographs$/)).toBe(true);
    expect(has(tree, /^5 single photographs$/)).toBe(true);
    expect(has(tree, /^3,667 photographs$/)).toBe(true);
    expect(has(tree, /will be imported into My Journal\./)).toBe(true);
  });

  it('says a journal will be created when there is none yet', async () => {
    const tree = await render({ journalName: null });
    expect(has(tree, /A journal will be created for these entries\./)).toBe(true);
  });

  it('the button states the number it will import, and pressing it calls onImport', async () => {
    const onImport = jest.fn();
    const tree = await render({ onImport });
    expect(texts(importButton(tree))).toContain('Import 3,667 photographs');
    act(() => { importButton(tree).props.onPress(); });
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it('a group\'s ✕ asks to remove that group; the singles\' ✕ asks to remove the singles', async () => {
    const onRemoveGroup = jest.fn();
    const onRemoveSingles = jest.fn();
    const tree = await render({ onRemoveGroup, onRemoveSingles });
    act(() => { byId(tree, 'review-remove-album:lisbon').props.onPress(); });
    expect(onRemoveGroup).toHaveBeenCalledWith('album:lisbon');
    act(() => { byId(tree, 'review-remove-singles').props.onPress(); });
    expect(onRemoveSingles).toHaveBeenCalledTimes(1);
  });

  it('with no single photographs there is no singles row', async () => {
    const tree = await render({ rows: { ...ROWS, singles: 0, total: 3662 } });
    expect(has(tree, /single photograph/)).toBe(false);
    expect(byId(tree, 'review-remove-singles')).toBeUndefined();
  });

  it('says how many videos will not be imported, and nothing when there are none (FR-007)', async () => {
    expect(has(await render({ videos: 1924 }), /^1,924 videos will not be imported\.$/)).toBe(true);
    expect(has(await render({ videos: 0 }), /videos? will not be imported/)).toBe(false);
    expect(has(await render({ videos: null }), /videos? will not be imported/)).toBe(false);
  });

  it('shows a few thumbnails, read from the library, and See all with the total', async () => {
    const onSeeAll = jest.fn();
    const tree = await render({ previewIds: ['a', 'b', 'c', 'd'], onSeeAll });
    await act(async () => {});
    expect(loadAsset.mock.calls.map(([id]) => id)).toEqual(['a', 'b', 'c', 'd']);
    const images = tree.root.findAllByType(Image).filter((n) => n.props.testID?.startsWith('review-thumb-'));
    expect(images.map((n) => n.props.source.uri)).toEqual(['ph://a', 'ph://b', 'ph://c', 'ph://d']);
    expect(texts(byId(tree, 'review-see-all'))).toContain('See all 3,667');
    act(() => { byId(tree, 'review-see-all').props.onPress(); });
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it('a thumbnail the library no longer has is left empty, not an error', async () => {
    const tree = await render({ previewIds: ['gone'], loadAsset: async () => null });
    await act(async () => {});
    expect(tree.root.findAllByType(Image).filter((n) => n.props.testID === 'review-thumb-gone')).toHaveLength(0);
  });

  it('holds the button while a Select all is still gathering, and says so', async () => {
    const onImport = jest.fn();
    const tree = await render({ collecting: true, onImport });
    expect(importButton(tree).props.disabled).toBe(true);
    expect(importButton(tree).props.onPress).toBeUndefined();
    expect(has(tree, /Still gathering your photographs/)).toBe(true);
    const ready = await render({ collecting: false });
    expect(importButton(ready).props.disabled).toBe(false);
    expect(has(ready, /Still gathering/)).toBe(false);
  });

  it('while importing, the button is held and the ✕ do nothing', async () => {
    const onRemoveGroup = jest.fn();
    const tree = await render({ busy: true, onRemoveGroup });
    expect(importButton(tree).props.disabled).toBe(true);
    expect(texts(importButton(tree))).toContain('Importing…');
    expect(byId(tree, 'review-remove-year:2025').props.disabled).toBe(true);
  });

  it('no big-import line at 999; from 1,000 the line is on the page, not a popup (FR-012)', async () => {
    const small = { groups: [], singles: 999, total: 999 };
    expect(has(await render({ rows: small }), /big import/)).toBe(false);

    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render({ rows: { groups: [], singles: 1000, total: 1000 } });
    const line = texts(tree).find((t) => /big import/.test(t));
    expect(line).toMatch(/may take a long time/);
    expect(line).toMatch(/Keep FootPrint open and your phone charged/);
    expect(line).toMatch(/stop any time or continue later/);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('ChosenPhotosPage', () => {
  const page = async (props) => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <ChosenPhotosPage
          ids={['a', 'b', 'c']}
          loadAsset={loadAsset}
          isChosen={() => true}
          onToggle={() => {}}
          onBack={() => {}}
          {...props}
        />,
      );
    });
    await act(async () => {});
    mounted.push(tree);
    return tree;
  };

  it('is a full page of every chosen photograph, not a popup', async () => {
    const tree = await page();
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    expect(has(tree, /^Chosen photos$/)).toBe(true);
    expect(has(tree, /^3 photographs$/)).toBe(true);
    ['a', 'b', 'c'].forEach((id) => {
      expect(tree.root.findAll((n) => n.props?.testID === `photo-${id}`).length).toBeGreaterThan(0);
    });
  });

  it('reads only the photographs it draws, and a tap ticks or unticks one', async () => {
    const onToggle = jest.fn();
    const tree = await page({ onToggle });
    expect(loadAsset.mock.calls.map(([id]) => id)).toEqual(['a', 'b', 'c']);
    const tile = tree.root.findAll((n) => n.props?.testID === 'photo-b' && typeof n.props.onPress === 'function')[0];
    act(() => { tile.props.onPress(); });
    expect(onToggle).toHaveBeenCalledWith('b');
  });

  it('Back returns to Review', async () => {
    const onBack = jest.fn();
    const tree = await page({ onBack });
    act(() => { byId(tree, 'chosen-back').props.onPress(); });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
