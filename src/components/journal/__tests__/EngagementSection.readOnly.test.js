/** 048 T026: a read-only memory hides Like, Comment and the comment box; counts and comments stay. */
jest.mock('../ReactionPicker', () => ({ ReactionPicker: () => null, getReactionByKey: () => null, default: () => null }), { virtual: false });

import React from 'react';
import { TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import { EngagementSection } from '../EngagementSection';

global.IS_REACT_ACT_ENVIRONMENT = true;

const responses = [{ id: 'r1', text: 'Lovely one', author: { id: 'u9', name: 'Ola' }, createdAt: Date.now() }];
const render = (props) => { let t; act(() => { t = create(<EngagementSection reactions={{}} responses={responses} commentsCount={1} {...props} />); }); return t; };
const icons = (tree, name) => tree.root.findAll((n) => n.props?.name === name && n.parent?.props?.name !== name);
const allText = (tree) => JSON.stringify(tree.toJSON());

describe('EngagementSection readOnly (048 T026)', () => {
  it('true: no heart, no comment button, no comment box; the count and comments stay', () => {
    const tree = render({ readOnly: true, isExpanded: true });
    expect(icons(tree, 'heart-outline')).toHaveLength(0);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    // only the count icon remains, not a second comment button
    expect(icons(tree, 'chatbubble-outline')).toHaveLength(1);
    expect(allText(tree)).toContain('Lovely one');
  });
  it.each([['false', { readOnly: false }], ['absent', {}]])('%s: Like, Comment and the box are offered', (_l, extra) => {
    const tree = render({ ...extra, isExpanded: true });
    expect(icons(tree, 'heart-outline')).toHaveLength(1);
    expect(icons(tree, 'chatbubble-outline')).toHaveLength(2);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(1);
  });
});
