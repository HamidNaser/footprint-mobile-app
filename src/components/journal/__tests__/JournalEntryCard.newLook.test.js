/**
 * 086 T006 (FR-007, FR-008, FR-009, FR-039, research R1): the card's new optional props for the
 * New phone Home -- `onHeart(entry, key)`, `onComment(entry, text)`, `likeSummary`, `timeText`
 * and `newLook`.
 *
 * - Absent (or `newLook={false}`), the rendered tree is exactly today's.
 * - `onHeart` / `onComment` receive the WHOLE entry, never `entry.id` (R1); without them the
 *   Journal's `onReact(entryId, key)` / `onAddResponse(entryId, text)` paths are untouched.
 * - `newLook` styles only the card's inner parts from the frame's panel colours: the frame's
 *   Card (given by the list) draws the surface, so the card draws no surface or border itself.
 */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../EngagementSection', () => {
  const EngagementSection = jest.fn(() => null);
  return { EngagementSection };
});
jest.mock('../../../services/LookService', () => {
  const svc = { getCachedLookSync: jest.fn(), addListener: jest.fn(() => () => {}) };
  return { LookService: svc, default: svc };
});
jest.mock('../../../theme/fonts', () => ({
  isFontAvailable: jest.fn(() => true),
  useFontsReady: () => 0,
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';
import { EngagementSection } from '../EngagementSection';
import { LookProvider } from '../../../theme/LookProvider';
import { palettes } from '../../../theme/palettes';
import { getJournalTextStyle } from '../../../theme/journalLook';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { LookService } from '../../../services/LookService';
import { isFontAvailable } from '../../../theme/fonts';

global.IS_REACT_ACT_ENVIRONMENT = true;

const NEVER_CHOSEN = Object.freeze({
  journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
});

const user = { id: 'u1', name: 'Mira Sample' };
const CONTENT = 'Picnic at the lake';
// A fixed instant years ago, so today's time text is a stable locale date in every render.
const CREATED = Date.UTC(2019, 5, 3, 12, 0, 0);

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  serverId: 'server-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: CREATED,
  contentBlocks: [{ type: 'text', content: CONTENT }],
  ...overrides,
});

const trees = [];
const render = async (props = {}, { theme = 'white' } = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={theme}>
        <JournalEntryCard entry={entryWith()} user={user} currentUserId="u1" {...props} />
      </LookProvider>,
    );
  });
  trees.push(tree);
  return tree;
};

beforeEach(() => {
  LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN);
  isFontAvailable.mockImplementation(() => true);
});

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try { act(() => tree.unmount()); } catch { /* already gone */ }
  }
  jest.clearAllMocks();
});

function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.children);
}

/** The innermost host Text whose words include `needle`. */
function findText(tree, needle) {
  let found = null;
  const walk = (node) => {
    if (node == null || typeof node === 'string') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'Text' && textOf(node.children).includes(needle)) found = node;
    (node.children || []).forEach(walk);
  };
  walk(tree.toJSON());
  return found;
}

const lastEngagementProps = () => {
  const calls = EngagementSection.mock.calls;
  return calls[calls.length - 1][0];
};

/** Flattens a style (arrays, falsy entries) into one object. */
const flat = (style) => {
  if (!style) return {};
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style;
};

const panelOf = (look = 'white') => screenStyleColours(look, '#0066ad').panel;

describe('absent props: today, byte for byte', () => {
  it('renders the same tree with newLook false/undefined and no new props as with nothing', async () => {
    const plain = JSON.stringify((await render()).toJSON());
    const off = JSON.stringify((await render({
      newLook: false, onHeart: undefined, onComment: undefined, likeSummary: undefined, timeText: undefined,
    })).toJSON());
    expect(off).toBe(plain);
  });

  it('keeps today\'s surface, avatar size and relative time when absent', async () => {
    const tree = await render();
    const card = tree.toJSON();
    expect(flat(card.props.style).backgroundColor).toBe(palettes.white.surface);
    expect(findText(tree, 'Mira Sample')).toBeTruthy();
    expect(flat(findText(tree, 'Mira Sample').props.style).fontSize).toBe(15);
  });

  it('keeps the Journal\'s onReact(entryId, key) and onAddResponse(entryId, text)', async () => {
    const onReact = jest.fn();
    const onAddResponse = jest.fn();
    await render({ onReact, onAddResponse });
    const props = lastEngagementProps();
    act(() => props.onReact('heart'));
    act(() => props.onAddResponse('hello'));
    expect(onReact).toHaveBeenCalledWith('local-1', 'heart');
    expect(onAddResponse).toHaveBeenCalledWith('local-1', 'hello');
    expect(props.onSubmitComment).toBeUndefined();
    expect(props.likeSummary).toBeUndefined();
  });
});

describe('onHeart and onComment receive the whole entry (R1)', () => {
  it('wires the heart to onHeart(entry, key), not onReact', async () => {
    const onHeart = jest.fn();
    const onReact = jest.fn();
    const entry = entryWith({ id: undefined });
    await render({ entry, onHeart, onReact });
    const props = lastEngagementProps();
    act(() => props.onReact('heart'));
    act(() => props.onReact(null));
    expect(onHeart).toHaveBeenNthCalledWith(1, entry, 'heart');
    expect(onHeart).toHaveBeenNthCalledWith(2, entry, null);
    expect(onReact).not.toHaveBeenCalled();
  });

  it('gives the comment box onSubmitComment(text) => onComment(entry, text), returning its promise', async () => {
    const saved = { id: 'c1', text: 'lovely' };
    const onComment = jest.fn(() => Promise.resolve(saved));
    const entry = entryWith();
    await render({ entry, onComment });
    const props = lastEngagementProps();
    let result;
    await act(async () => { result = await props.onSubmitComment('lovely'); });
    expect(onComment).toHaveBeenCalledWith(entry, 'lovely');
    expect(result).toBe(saved);
  });

  it('passes likeSummary through to the engagement row', async () => {
    const likeSummary = { likes: 3, likedByMe: true };
    await render({ likeSummary });
    expect(lastEngagementProps().likeSummary).toBe(likeSummary);
  });
});

describe('timeText (FR-009)', () => {
  it('replaces the time since saving with the given text', async () => {
    const tree = await render({ timeText: 'Jun 3, 2019' });
    expect(findText(tree, 'Jun 3, 2019')).toBeTruthy();
    expect(findText(tree, new Date(CREATED).toLocaleDateString())).toBeNull();
  });
});

describe('newLook (FR-039)', () => {
  const photoEntry = () => entryWith({
    contentBlocks: [
      { type: 'text', content: CONTENT },
      { type: 'photos', media: [{ localId: 'p1', uri: 'file:///p1.jpg' }] },
    ],
  });

  it('draws no card surface or border of its own (the frame Card does)', async () => {
    const tree = await render({ newLook: true });
    const style = flat(tree.toJSON().props.style);
    expect(style.backgroundColor).toBeUndefined();
    expect(style.borderBottomWidth).toBeUndefined();
    expect(style.borderWidth).toBeUndefined();
  });

  it('draws a 26px picture with a 1.5px line border', async () => {
    const tree = await render({ newLook: true });
    const panel = panelOf();
    const circles = tree.root.findAll((n) => {
      if (typeof n.type !== 'string' && n.type !== 'View') return false;
      const s = flat(n.props.style) || {};
      return s.width === 26 && s.height === 26 && s.borderWidth === 1.5;
    });
    expect(circles.length).toBeGreaterThan(0);
    const s = flat(circles[0].props.style);
    expect(s.borderRadius).toBe(13);
    expect(s.borderColor).toBe(panel.line);
  });

  it('name 13 semibold and second line 11 at 75%, in the panel text colour', async () => {
    const tree = await render({ newLook: true, timeText: 'Jun 3, 2019', relationLabel: 'Family' });
    const panel = panelOf();
    const name = flat(findText(tree, 'Mira Sample').props.style);
    expect(name).toMatchObject({ fontSize: 13, fontWeight: '600', color: panel.text });

    const time = flat(findText(tree, 'Jun 3, 2019').props.style);
    expect(time.fontSize).toBe(11);
    expect(time.color).toBe(panel.text);

    // Relation · time · audience on one line, at 75%.
    const relation = tree.root.findByProps({ testID: 'memory-relation-label' });
    expect(flat(relation.props.style)).toMatchObject({ fontSize: 11, color: panel.text });
    const line = findText(tree, 'Jun 3, 2019');
    const secondLine = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'memory-second-line');
    expect(secondLine.length).toBe(1);
    expect(flat(secondLine[0].props.style).opacity).toBe(0.75);
    expect(textOf(line.children)).toBe('Jun 3, 2019');
    const lineWords = secondLine[0].findAll((n) => n.type === 'Text')
      .map((n) => (typeof n.props.children === 'string' ? n.props.children : '')).join(' ');
    expect(lineWords).toContain('Family');
    expect(lineWords).toContain('Jun 3, 2019');
    expect(lineWords).toContain('All family');
  });

  it('base text 12, still scaled by the account\'s text size and font', async () => {
    const look = { ...NEVER_CHOSEN, textSize: 'large', font: 'elegant' };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render({ newLook: true });
    const panel = panelOf();
    const expected = getJournalTextStyle(look, 'white', palettes.white, {
      fontAvailable: isFontAvailable,
      baseFontSize: 12,
      baseLineHeight: (12 * 22) / 15,
      themeColour: panel.text,
      backgroundColour: panel.card[0],
    });
    const text = flat(findText(tree, CONTENT).props.style);
    expect(text.fontSize).toBeCloseTo(expected.fontSize);
    expect(text.fontSize).not.toBe(12); // large is applied
    expect(text.fontFamily).toBe(expected.fontFamily);
    expect(text.lineHeight).toBeCloseTo(expected.lineHeight);
  });

  it('photo about 110 high with 8px corners', async () => {
    const tree = await render({ newLook: true, entry: photoEntry() });
    const tiles = tree.root.findAll((n) => {
      if (typeof n.type !== 'string') return false;
      const s = flat(n.props.style) || {};
      return s.height === 110 && s.borderRadius === 8;
    });
    expect(tiles.length).toBeGreaterThan(0);
  });

  it('keeps today\'s photo height without newLook', async () => {
    const tree = await render({ entry: photoEntry() });
    const tall = tree.root.findAll((n) => {
      if (typeof n.type !== 'string') return false;
      const s = flat(n.props.style) || {};
      return s.height === 200 && s.borderRadius === 12;
    });
    expect(tall.length).toBeGreaterThan(0);
  });

  it('uses the Dark panel colours on Dark', async () => {
    const tree = await render({ newLook: true }, { theme: 'dark' });
    const name = flat(findText(tree, 'Mira Sample').props.style);
    expect(name.color).toBe(panelOf('dark').text);
  });
});

describe('callback identity (T006 fix)', () => {
  it('keeps the Journal heart callback identity when the entry object is replaced', async () => {
    const onReact = jest.fn();
    const tree = await render({ entry: entryWith(), onReact });
    const first = lastEngagementProps().onReact;
    await act(async () => {
      tree.update(
        <LookProvider initialLook="white">
          <JournalEntryCard entry={entryWith({ updatedAt: 2 })} user={user} currentUserId="u1" onReact={onReact} />
        </LookProvider>,
      );
    });
    expect(lastEngagementProps().onReact).toBe(first);
  });
});

describe('onCommentDeleted (086 final review, Important 1)', () => {
  it('tells the screen which memory lost a comment, with the whole entry', async () => {
    const onCommentDeleted = jest.fn();
    const entry = entryWith();
    await render({ entry, onCommentDeleted, newLook: true });
    act(() => lastEngagementProps().onCommentDeleted('c9'));
    expect(onCommentDeleted).toHaveBeenCalledWith(entry, 'c9');
  });

  it('gives the engagement row nothing without it (the Journal)', async () => {
    await render();
    expect('onCommentDeleted' in lastEngagementProps()).toBe(false);
  });
});

describe('New look icon buttons and row colours (086 final review, Important 2 and 3)', () => {
  const photoEntry = () => entryWith({
    contentBlocks: [
      { type: 'text', content: CONTENT },
      { type: 'photos', media: [{ id: 'p1', uri: 'https://example.test/p1.jpg' }] },
    ],
  });
  const touchableWith = (tree, iconName) => {
    let n = tree.root.findAll((x) => x.props?.name === iconName)[0];
    while (n && typeof n.props?.onPress !== 'function') n = n.parent;
    return n;
  };
  const reaches44 = (n) => {
    const st = flat(n.props.style);
    const slop = n.props.hitSlop || {};
    const w = st.width ?? (20 + 2 * (st.padding || 0));
    const h = st.height ?? (20 + 2 * (st.padding || 0));
    return w + (slop.left || 0) + (slop.right || 0) >= 44 && h + (slop.top || 0) + (slop.bottom || 0) >= 44;
  };

  it('the edit pencil and the gallery button have names and reach 44', async () => {
    const tree = await render({ entry: photoEntry(), onEdit: jest.fn(), onGalleryPress: jest.fn(), newLook: true });
    const pencil = touchableWith(tree, 'create-outline');
    const gallery = touchableWith(tree, 'images-outline');
    expect(pencil.props.accessibilityLabel).toBe('Edit memory');
    expect(gallery.props.accessibilityLabel).toBe('Photos and videos');
    expect(pencil.props.accessibilityRole).toBe('button');
    expect(gallery.props.accessibilityRole).toBe('button');
    expect(reaches44(pencil)).toBe(true);
    expect(reaches44(gallery)).toBe(true);
  });

  it('without newLook the pencil and gallery button are today\'s', async () => {
    const tree = await render({ entry: photoEntry(), onEdit: jest.fn(), onGalleryPress: jest.fn() });
    expect(touchableWith(tree, 'create-outline').props.accessibilityLabel).toBeUndefined();
    expect(touchableWith(tree, 'images-outline').props.accessibilityLabel).toBeUndefined();
    expect(touchableWith(tree, 'images-outline').props.hitSlop).toBeUndefined();
  });

  it('hands the panel colours to the engagement row only with newLook', async () => {
    await render({ newLook: true });
    expect(lastEngagementProps().panelColours).toEqual(expect.objectContaining({ text: panelOf().text }));
    await render();
    expect('panelColours' in lastEngagementProps()).toBe(false);
  });
});
