/**
 * 033 T007/T020: the year caption -- the read-only form every viewer sees (T007), plus owner
 * editing (T020: "Add a caption", "Edit caption", "Turn off caption", the 120-character editor,
 * the visibility hint, save/clear/turn-off and its error handling -- FR-006, FR-027).
 *
 * The read-only describe-blocks below are T007's, unchanged: the app's own line, marked as
 * coming from the highlights ("From your highlights"); the owner's own words, unmarked; nothing
 * at all when there is no caption and no highlight line either. They are run again here with no
 * `isOwnTimeline` prop at all -- the component's own default (`false`) -- as a regression check
 * that a relative, and the T007-era caller that never passed the prop, still get back exactly
 * what they did before T020: no write/edit affordance of any kind.
 *
 * `caption` is the shape `029`'s contract (`contracts/lifeline-captions.md`) hands back:
 * `{ text?: string, source: 'auto'|'own'|'off' }`, with `text` omitted entirely (not `null`)
 * for `off` and for an `auto` year with nothing to summarise.
 *
 * `LifelineApi` is mocked wholesale, the same way `MomentRow.test.js`/`YearList.test.js` already
 * do it -- importing the real module reaches `ApiClient.js` -> `@react-native-async-storage`,
 * which cannot load under jest.
 */
jest.mock('../../../api/LifelineApi', () => ({
  setYearCaption: jest.fn(),
  clearYearCaption: jest.fn(),
  turnOffYearCaption: jest.fn(),
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import YearCaption from '../YearCaption';
import { setYearCaption, clearYearCaption, turnOffYearCaption } from '../../../api/LifelineApi';
import {
  TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_ADD_CAPTION_TEXT,
  TIMELINE_EDIT_CAPTION_TEXT,
  TIMELINE_TURN_OFF_CAPTION_TEXT,
  TIMELINE_CAPTION_VISIBILITY_HINT_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
  timelineCaptionCounterText,
} from '../timelineWording';

const render = (props) => {
  let tree;
  act(() => {
    tree = create(<YearCaption {...props} />);
  });
  return tree;
};

const textsIn = (node) =>
  node.findAllByType(Text).flatMap((t) => {
    const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
    return children.filter((c) => typeof c === 'string' && c.trim() !== '');
  });

describe('the app\'s own line, marked as coming from the highlights', () => {
  it('shows the auto text with the "From your highlights" mark', () => {
    const tree = render({ caption: { text: 'Married · Moved to Amman · Trip to Lisbon', source: 'auto' } });

    const words = textsIn(tree.root);
    expect(words).toContain(TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT);
    expect(words).toContain('Married · Moved to Amman · Trip to Lisbon');
  });

  it('draws nothing for an auto year with no highlights to summarise', () => {
    // Contract: `{ "source": "auto" }` with no `text` member at all -- a year with no life
    // events or trips, which must read as "no caption", not as an empty, marked line.
    expect(render({ caption: { source: 'auto' } }).toJSON()).toBeNull();
  });
});

describe('the owner\'s own words', () => {
  it('shows the custom caption, unmarked', () => {
    const tree = render({ caption: { text: 'The year we moved to Amman', source: 'own' } });

    const words = textsIn(tree.root);
    expect(words).toContain('The year we moved to Amman');
    expect(words).not.toContain(TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT);
  });
});

describe('no caption at all', () => {
  it('draws nothing when the caption is turned off', () => {
    expect(render({ caption: { source: 'off' } }).toJSON()).toBeNull();
  });

  it('draws nothing when the caption is turned off, even if stray text is present', () => {
    // Defensive: `source` is authoritative. "Off" means off, regardless of what else travelled
    // with the answer.
    expect(render({ caption: { source: 'off', text: 'should never show' } }).toJSON()).toBeNull();
  });

  it('draws nothing when there is no caption prop at all', () => {
    expect(render({}).toJSON()).toBeNull();
    expect(render({ caption: null }).toJSON()).toBeNull();
    expect(render({ caption: undefined }).toJSON()).toBeNull();
  });

  it('draws nothing for a source it does not recognise, rather than guessing', () => {
    expect(render({ caption: { text: 'mystery', source: 'something-new' } }).toJSON()).toBeNull();
  });

  it('draws nothing for blank or whitespace-only text', () => {
    expect(render({ caption: { text: '   ', source: 'own' } }).toJSON()).toBeNull();
    expect(render({ caption: { text: '', source: 'auto' } }).toJSON()).toBeNull();
  });
});

describe('no write/edit affordance for a non-owner (033 T020 regression check on T007\'s floor)', () => {
  it('never renders a touchable control, isOwnTimeline omitted entirely', () => {
    const cases = [
      { text: 'Married · Moved to Amman', source: 'auto' },
      { text: 'The year we moved to Amman', source: 'own' },
      { source: 'off' },
    ];
    for (const caption of cases) {
      const tree = render({ caption });
      expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
    }
  });

  it('never shows an editing label, isOwnTimeline omitted entirely', () => {
    const tree = render({ caption: { text: 'The year we moved to Amman', source: 'own' } });

    const words = textsIn(tree.root).join(' | ');
    expect(words).not.toMatch(/add a caption/i);
    expect(words).not.toMatch(/edit caption/i);
    expect(words).not.toMatch(/turn off caption/i);
  });

  it('never renders a touchable control, isOwnTimeline explicitly false', () => {
    const tree = render({ caption: { text: 'The year we moved to Amman', source: 'own' }, isOwnTimeline: false });
    expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
  });

  it('shows no "Add a caption" offer for a relative\'s empty/off year, unlike the owner\'s', () => {
    expect(render({ caption: { source: 'off' }, isOwnTimeline: false }).toJSON()).toBeNull();
    expect(render({ caption: null, isOwnTimeline: false }).toJSON()).toBeNull();
  });
});

describe('033 T020: owner editing (FR-006, FR-027)', () => {
  const flushEffects = () => act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  beforeEach(() => {
    setYearCaption.mockReset();
    clearYearCaption.mockReset();
    turnOffYearCaption.mockReset();
  });

  it('shows "Add a caption" when the owner has no caption and no highlight line', () => {
    const tree = render({ caption: { source: 'off' }, isOwnTimeline: true, year: 2019 });

    const add = tree.root.findByProps({ testID: 'year-caption-add' });
    expect(add).toBeTruthy();
    expect(textsIn(tree.root)).toContain(TIMELINE_ADD_CAPTION_TEXT);
    // No "Edit"/"Turn off" when there is nothing currently shown to edit or turn off.
    expect(tree.root.findAllByProps({ testID: 'year-caption-edit' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'year-caption-turnoff' })).toHaveLength(0);
  });

  it('shows "Add a caption" (not "Edit") for the owner on an auto year with nothing to summarise', () => {
    const tree = render({ caption: { source: 'auto' }, isOwnTimeline: true, year: 2019 });
    expect(textsIn(tree.root)).toContain(TIMELINE_ADD_CAPTION_TEXT);
  });

  it('shows "Edit caption" and "Turn off caption" when the app\'s own highlight line is shown', () => {
    const tree = render({
      caption: { text: 'Married · Moved to Amman', source: 'auto' },
      isOwnTimeline: true,
      year: 2019,
    });

    expect(textsIn(tree.root)).toContain(TIMELINE_EDIT_CAPTION_TEXT);
    expect(textsIn(tree.root)).toContain(TIMELINE_TURN_OFF_CAPTION_TEXT);
    expect(tree.root.findAllByProps({ testID: 'year-caption-add' })).toHaveLength(0);
  });

  it('shows "Edit caption" and "Turn off caption" when the owner\'s own words are shown', () => {
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
    });

    expect(textsIn(tree.root)).toContain(TIMELINE_EDIT_CAPTION_TEXT);
    expect(textsIn(tree.root)).toContain(TIMELINE_TURN_OFF_CAPTION_TEXT);
  });

  it('opens the editor with a counter and the visibility hint, pre-filled with the current own caption', () => {
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
    });

    act(() => { tree.root.findByProps({ testID: 'year-caption-edit' }).props.onPress(); });

    const input = tree.root.findByProps({ testID: 'year-caption-input' });
    expect(input.props.value).toBe('The year we moved to Amman');
    expect(input.props.maxLength).toBe(120);
    expect(textsIn(tree.root)).toContain(TIMELINE_CAPTION_VISIBILITY_HINT_TEXT);
    expect(textsIn(tree.root)).toContain(timelineCaptionCounterText('The year we moved to Amman'.length));
  });

  it('opens the editor empty from "Add a caption"', () => {
    const tree = render({ caption: { source: 'off' }, isOwnTimeline: true, year: 2019 });

    act(() => { tree.root.findByProps({ testID: 'year-caption-add' }).props.onPress(); });

    const input = tree.root.findByProps({ testID: 'year-caption-input' });
    expect(input.props.value).toBe('');
  });

  it('the counter tracks typed text', () => {
    const tree = render({ caption: { source: 'off' }, isOwnTimeline: true, year: 2019 });
    act(() => { tree.root.findByProps({ testID: 'year-caption-add' }).props.onPress(); });

    act(() => {
      tree.root.findByProps({ testID: 'year-caption-input' }).props.onChangeText('Married in June');
    });

    expect(textsIn(tree.root)).toContain(timelineCaptionCounterText('Married in June'.length));
  });

  it('saves valid typed text and closes the editor, calling onAfterWrite', async () => {
    setYearCaption.mockResolvedValueOnce();
    const onAfterWrite = jest.fn();
    const tree = render({ caption: { source: 'off' }, isOwnTimeline: true, year: 2019, onAfterWrite });

    act(() => { tree.root.findByProps({ testID: 'year-caption-add' }).props.onPress(); });
    act(() => { tree.root.findByProps({ testID: 'year-caption-input' }).props.onChangeText('Married in June'); });
    await act(async () => { tree.root.findByProps({ testID: 'year-caption-save' }).props.onPress(); });
    await flushEffects();

    expect(setYearCaption).toHaveBeenCalledWith(2019, 'Married in June');
    expect(clearYearCaption).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'year-caption-input' })).toHaveLength(0);
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('saving empty text clears the caption instead (FR-006: brings the app\'s line back), not a 400 write', async () => {
    clearYearCaption.mockResolvedValueOnce();
    const onAfterWrite = jest.fn();
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
      onAfterWrite,
    });

    act(() => { tree.root.findByProps({ testID: 'year-caption-edit' }).props.onPress(); });
    act(() => { tree.root.findByProps({ testID: 'year-caption-input' }).props.onChangeText('   '); });
    await act(async () => { tree.root.findByProps({ testID: 'year-caption-save' }).props.onPress(); });
    await flushEffects();

    expect(clearYearCaption).toHaveBeenCalledWith(2019);
    expect(setYearCaption).not.toHaveBeenCalled();
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('"Turn off caption" calls the off API and calls onAfterWrite', async () => {
    turnOffYearCaption.mockResolvedValueOnce();
    const onAfterWrite = jest.fn();
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
      onAfterWrite,
    });

    await act(async () => { tree.root.findByProps({ testID: 'year-caption-turnoff' }).props.onPress(); });
    await flushEffects();

    expect(turnOffYearCaption).toHaveBeenCalledWith(2019);
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('a failed save keeps the editor open with the typed words still in it (FR-027)', async () => {
    setYearCaption.mockRejectedValueOnce(new Error('boom'));
    const onAfterWrite = jest.fn();
    const tree = render({ caption: { source: 'off' }, isOwnTimeline: true, year: 2019, onAfterWrite });

    act(() => { tree.root.findByProps({ testID: 'year-caption-add' }).props.onPress(); });
    act(() => { tree.root.findByProps({ testID: 'year-caption-input' }).props.onChangeText('Married in June'); });
    await act(async () => { tree.root.findByProps({ testID: 'year-caption-save' }).props.onPress(); });
    await flushEffects();

    // Still open, still carrying what was typed -- not closed, not reverted.
    const input = tree.root.findByProps({ testID: 'year-caption-input' });
    expect(input.props.value).toBe('Married in June');
    expect(textsIn(tree.root)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    expect(onAfterWrite).not.toHaveBeenCalled();
  });

  it('a failed "Turn off caption" says so and leaves the caption showing', async () => {
    turnOffYearCaption.mockRejectedValueOnce(new Error('boom'));
    const onAfterWrite = jest.fn();
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
      onAfterWrite,
    });

    await act(async () => { tree.root.findByProps({ testID: 'year-caption-turnoff' }).props.onPress(); });
    await flushEffects();

    expect(textsIn(tree.root)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    expect(textsIn(tree.root)).toContain('The year we moved to Amman');
    expect(onAfterWrite).not.toHaveBeenCalled();
  });

  it('cancelling the editor discards the draft and shows the previous caption unchanged', () => {
    const tree = render({
      caption: { text: 'The year we moved to Amman', source: 'own' },
      isOwnTimeline: true,
      year: 2019,
    });

    act(() => { tree.root.findByProps({ testID: 'year-caption-edit' }).props.onPress(); });
    act(() => { tree.root.findByProps({ testID: 'year-caption-input' }).props.onChangeText('Scribble'); });
    act(() => { tree.root.findByProps({ testID: 'year-caption-cancel' }).props.onPress(); });

    expect(tree.root.findAllByProps({ testID: 'year-caption-input' })).toHaveLength(0);
    expect(textsIn(tree.root)).toContain('The year we moved to Amman');
  });
});
