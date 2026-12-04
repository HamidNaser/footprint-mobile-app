/**
 * 033 T007 -- the **read-only** form of the year caption (FR-006, following `029` FR-002-FR-005).
 *
 * Owner editing -- "Add a caption", "Edit caption", "Turn off caption", the 120-character
 * editor, the visibility hint, save/clear/turn-off and its error handling -- is **T020's job,
 * not this one**. This file tests only what every viewer, owner included at this stage, reads:
 *
 *   - the app's own line, marked as coming from the highlights ("From your highlights");
 *   - the owner's own words, unmarked, when a custom caption exists;
 *   - nothing at all, when there is no caption and no highlight line either.
 *
 * `caption` is the shape `029`'s contract (`contracts/lifeline-captions.md`) hands back:
 * `{ text?: string, source: 'auto'|'own'|'off' }`, with `text` omitted entirely (not `null`)
 * for `off` and for an `auto` year with nothing to summarise.
 *
 * Every case here also asserts there is **no write/edit affordance of any kind** -- no
 * `TouchableOpacity`, no "Add a caption"/"Edit caption"/"Turn off caption" text -- because this
 * form is read-only full stop, not "read-only for other viewers": FR-006's "no controls for
 * other viewers" is a floor, and this task builds nothing above it yet for anyone, the owner
 * included.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import YearCaption from '../YearCaption';
import { TIMELINE_CAPTION_FROM_HIGHLIGHTS_TEXT } from '../timelineWording';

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

describe('no write/edit affordance, for anyone, at this stage (T020 builds it later)', () => {
  it('never renders a touchable control', () => {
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

  it('never shows an editing label', () => {
    const tree = render({ caption: { text: 'The year we moved to Amman', source: 'own' } });

    const words = textsIn(tree.root).join(' | ');
    expect(words).not.toMatch(/add a caption/i);
    expect(words).not.toMatch(/edit caption/i);
    expect(words).not.toMatch(/turn off caption/i);
  });
});
