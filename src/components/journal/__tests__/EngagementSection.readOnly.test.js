/** 048 T026: a read-only memory hides Like, Comment and the comment box; counts and comments stay. */
jest.mock('../ReactionPicker', () => ({ ReactionPicker: () => null, getReactionByKey: () => null, default: () => null }), { virtual: false });

jest.mock('../../../api/CommentsApi', () => ({
  __esModule: true,
  CommentsApi: {
    getComments: jest.fn(),
    editComment: jest.fn(),
    deleteComment: jest.fn(),
  },
}));

import React from 'react';
import { TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import { EngagementSection } from '../EngagementSection';
import { CommentsApi } from '../../../api/CommentsApi';

global.IS_REACT_ACT_ENVIRONMENT = true;

const responses = [{ id: 'r1', text: 'Lovely one', author: { id: 'u9', name: 'Ola' }, createdAt: Date.now() }];
const render = (props) => { let t; act(() => { t = create(<EngagementSection reactions={{}} responses={responses} commentsCount={1} {...props} />); }); return t; };
const icons = (tree, name) => tree.root.findAll((n) => n.props?.name === name && n.parent?.props?.name !== name);
const allText = (tree) => JSON.stringify(tree.toJSON());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

describe('EngagementSection readOnly (048 T026)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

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

  /**
   * 067 T031's deliberate decision, flagged by T030's review: the new pencil/trash/Reply
   * controls on a fetched (`entryId`-driven) comment are gated by `readOnly` the very same way
   * Like/Comment/the comment box already are above -- a shared, read-only memory still shows
   * comments and their author/text/time (an ordinary read), but never a control that would
   * write to a memory the viewer has no write access to (edit, delete, or post a reply).
   */
  it('readOnly with entryId: comments still fetch and render, but pencil/trash/Reply do not', async () => {
    const otherComment = { id: 'c2', author: { id: 'u-other', name: 'Sami' }, text: 'Congrats!', createdAt: Date.now() };
    CommentsApi.getComments.mockResolvedValue([otherComment]);

    let tree;
    await act(async () => {
      tree = create(
        <EngagementSection
          reactions={{}}
          isExpanded
          readOnly
          entryId="e1"
          currentUserId="u-me"
          isOwnMemory
        />,
      );
    });
    await flush();

    expect(CommentsApi.getComments).toHaveBeenCalledWith('e1');
    expect(allText(tree)).toContain('Congrats!');
    expect(icons(tree, 'create-outline')).toHaveLength(0);
    expect(icons(tree, 'trash-outline')).toHaveLength(0);
    expect(
      tree.root.findAll(
        (n) => typeof n.props.onPress === 'function'
          && n.findAllByType('Text').some((t) => t.props.children === 'Reply'),
      ),
    ).toHaveLength(0);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  });
});
