/**
 * EngagementSection comments (067 T030, US4, FR-013/FR-014/FR-007).
 *
 * RED ahead of T031, which implements in `src/components/journal/EngagementSection.js` and
 * `JournalEntryCard.js` (prototype 15 "final-phone", 16 "editing-your-own"). Today the phone
 * never shows comments at all: `responses`/`commentsCount` are plumbed in as props but nothing
 * populates `entry.responses`, and `ResponseItem` reads a `response.user` field that doesn't
 * exist on the Hub's comment shape (`CommentsApi` -- `{id, author: {id, name, avatarUrl}, text,
 * createdAt, updatedAt?}`, confirmed in `CommentsApi.test.js`). Confirmed by reading
 * `JournalEntryCard.js` and `JournalScreen.js`: nothing calls `CommentsApi.getComments`, and
 * `entry.responses` is never assigned anywhere outside this prop-drilling.
 *
 * The shapes this file assumes, for T031 to meet (new props on `EngagementSection`):
 *
 *   - `entryId` (string) -- when set and the section is expanded ("the memory is opened"),
 *     fetches the authoritative list via `CommentsApi.getComments(entryId)` and renders that,
 *     not the `responses` prop. Refetches each time the section goes from collapsed to expanded.
 *     Without `entryId`, nothing is fetched and `responses` renders exactly as it does today --
 *     keeps `EngagementSection.readOnly.test.js` green, which exercises the no-`entryId` path.
 *   - Each comment is `{id, author: {id, name, avatarUrl}, text, createdAt, updatedAt?}` --
 *     `ResponseItem` reads `response.author`, not `response.user`.
 *   - `isOwnMemory` (bool, default false) -- combined with the existing `currentUserId` prop and
 *     each comment's `author.id` to decide controls per FR-014:
 *       - comment.author.id === currentUserId         -> pencil + trash, no "Reply"
 *       - otherwise, isOwnMemory                        -> trash + "Reply", no pencil
 *       - otherwise (someone else's, someone else's memory) -> neither icon, "Reply" only
 *   - Each comment row carries `testID={`comment-row-${id}`}`; the pencil and trash controls
 *     carry `testID={`comment-edit-${id}`}` / `testID={`comment-delete-${id}`}`, so a test can
 *     find the right one without relying on render order.
 *   - Pencil swaps the row's text for an editable `TextInput`
 *     (`testID={`comment-edit-input-${id}`}`) pre-filled with the current text, plus "Save" and
 *     "Cancel" (plain `Text`, as prototype 16 draws them). Save calls
 *     `CommentsApi.editComment(entryId, id, text)` and, once it resolves, shows the result and
 *     closes edit mode; Cancel closes it without calling the API and keeps the original text.
 *   - Trash does not delete immediately -- it swaps the row to an in-place confirmation
 *     ("Delete this comment?" plus "Yes"/"No", not a native `Alert`, per FR-007 "always ask
 *     first" plus spec's "confirmation is asked in place"). "No" restores the row unchanged.
 *     "Yes" calls `CommentsApi.deleteComment(entryId, id)` and, once it resolves, removes the
 *     row.
 *   - "Reply" only ever appears under a comment that is not the viewer's own (regardless of
 *     `isOwnMemory`). Tapping it focuses the section's one, already-existing response box
 *     (`testID="response-input"`, `autoFocus` becomes true) -- there is deliberately no second,
 *     nested input under the tapped comment: what gets typed and sent goes through the same
 *     `onAddResponse` callback as any other new comment, with no reference back to the comment
 *     Reply was tapped under, so it never threads as a reply.
 *   - `isOffline` (bool, default false) -- per the spec's edge cases ("showing or changing
 *     comments say a connection is needed"), offline suppresses the fetch, hides the comment
 *     list, the response box and every per-comment control, and shows a note instead.
 */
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

const ME = 'u-me';
const OWNER = 'u-me'; // in "own memory" tests, the viewer is also the memory's owner
const OTHER = 'u-other';
const STRANGER = 'u-stranger';

const myComment = { id: 'c1', author: { id: ME, name: 'Mira Sample' }, text: 'So proud of him!', createdAt: Date.now() - 60000 };
const otherComment = { id: 'c2', author: { id: OTHER, name: 'Sami Sample' }, text: 'Thank you both!', createdAt: Date.now() - 30000 };
const strangerComment = { id: 'c3', author: { id: STRANGER, name: 'Random Person' }, text: 'Congrats!', createdAt: Date.now() - 10000 };

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

const mount = async (props) => {
  let tree;
  await act(async () => {
    tree = create(<EngagementSection reactions={{}} isExpanded {...props} />);
  });
  await flush();
  return tree;
};

const allText = (tree) => JSON.stringify(tree.toJSON());
const icons = (tree, name) => tree.root.findAll((n) => n.props?.name === name && n.parent?.props?.name !== name);
const row = (tree, id) => tree.root.findByProps({ testID: `comment-row-${id}` });
/**
 * The real `TextInput` host instance for a testID. `TextInput` is a composite wrapping a native
 * host node, and both forward the very same props (`testID`, `onChangeText`, `autoFocus`,
 * all of it) unchanged, so counting raw `findAllByProps` matches for any single on-screen input
 * always doubles -- not a defect of the component under test, a property of every
 * `<TextInput testID=.../>` under `react-test-renderer` in this codebase (confirmed against a
 * bare `<TextInput>` root). `ProfileScreen.test.js`'s `textInputFor` hits the same thing one
 * layer up and disambiguates by `onChangeText`, but that only works when the outer wrapper is a
 * *different* component with a different prop shape; here the composite *is* `TextInput`, which
 * forwards `onChangeText` itself, so only the host/composite type split (`isHost`, the same test
 * used in `JournalEntryCard.map.test.js`) actually tells the two apart.
 */
const isHost = (node) => typeof node.type === 'string';
const textInputsWithTestId = (tree, testID) => tree.root
  .findAllByProps({ testID })
  .filter(isHost);
const iconsIn = (node, name) => node.findAll((n) => n.props?.name === name && n.parent?.props?.name !== name);
const findPressableByText = (tree, label) => tree.root.findAll(
  (n) => typeof n.props.onPress === 'function' && n.findAllByType('Text').some((t) => t.props.children === label)
)[0];
const findPressableByTextIn = (node, label) => node.findAll(
  (n) => typeof n.props.onPress === 'function' && n.findAllByType('Text').some((t) => t.props.children === label)
)[0];
/** Walk up from an icon/text node to the nearest ancestor that is itself pressable. */
const pressableAncestor = (node) => {
  let n = node;
  while (n && typeof n.props?.onPress !== 'function') n = n.parent;
  if (!n) throw new Error('No pressable ancestor found');
  return n;
};
const tap = async (node) => { await act(async () => { pressableAncestor(node).props.onPress(); }); await flush(); };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Comments render when fetched (FR-013)', () => {
  it('fetches via CommentsApi.getComments when the memory is opened (expanded) and renders them', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment, otherComment]);

    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    expect(CommentsApi.getComments).toHaveBeenCalledWith('e1');
    expect(allText(tree)).toContain('So proud of him!');
    expect(allText(tree)).toContain('Mira Sample');
    expect(allText(tree)).toContain('Thank you both!');
    expect(allText(tree)).toContain('Sami Sample');
  });

  it('does not fetch while collapsed -- only once the section opens', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);

    const tree = await mount({ entryId: 'e1', currentUserId: ME, isExpanded: false });
    expect(CommentsApi.getComments).not.toHaveBeenCalled();

    await act(async () => { tree.update(<EngagementSection reactions={{}} entryId="e1" currentUserId={ME} isExpanded />); });
    await flush();
    expect(CommentsApi.getComments).toHaveBeenCalledWith('e1');
  });
});

describe("Own comment: pencil and trash, edits in place with Save and Cancel (scenario 3)", () => {
  it('shows pencil and trash on the viewer\'s own comment, and no "Reply" on it', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment, otherComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    const mine = row(tree, myComment.id);
    expect(iconsIn(mine, 'create-outline')).toHaveLength(1);
    expect(iconsIn(mine, 'trash-outline')).toHaveLength(1);
    expect(findPressableByTextIn(mine, 'Reply')).toBeUndefined();
  });

  it('Save edits in place and calls CommentsApi.editComment', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);
    CommentsApi.editComment.mockResolvedValue({ ...myComment, text: 'So very proud of him!!' });
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    const mine = row(tree, myComment.id);
    await tap(iconsIn(mine, 'create-outline')[0]);

    const input = tree.root.findByProps({ testID: `comment-edit-input-${myComment.id}` });
    expect(input.props.value).toBe('So proud of him!');
    await act(async () => { input.props.onChangeText('So very proud of him!!'); });

    await tap(findPressableByText(tree, 'Save'));

    expect(CommentsApi.editComment).toHaveBeenCalledWith('e1', myComment.id, 'So very proud of him!!');
    expect(allText(tree)).toContain('So very proud of him!!');
    expect(tree.root.findAllByProps({ testID: `comment-edit-input-${myComment.id}` })).toHaveLength(0);
  });

  it('Cancel discards the edit without calling the API', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    const mine = row(tree, myComment.id);
    await tap(iconsIn(mine, 'create-outline')[0]);

    const input = tree.root.findByProps({ testID: `comment-edit-input-${myComment.id}` });
    await act(async () => { input.props.onChangeText('something I regret'); });

    await tap(findPressableByText(tree, 'Cancel'));

    expect(CommentsApi.editComment).not.toHaveBeenCalled();
    expect(allText(tree)).toContain('So proud of him!');
    expect(allText(tree)).not.toContain('something I regret');
  });
});

describe('The memory owner sees a trash icon only on others\' comments (FR-014, scenarios 4-5)', () => {
  it("the owner viewing another's comment on their own memory: trash, no pencil, plus Reply", async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: OWNER, isOwnMemory: true });

    const other = row(tree, otherComment.id);
    expect(iconsIn(other, 'trash-outline')).toHaveLength(1);
    expect(iconsIn(other, 'create-outline')).toHaveLength(0);
    expect(findPressableByTextIn(other, 'Reply')).toBeDefined();
  });

  it("a stranger's comment on someone else's memory: neither icon, Reply only", async () => {
    CommentsApi.getComments.mockResolvedValue([strangerComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: OTHER, isOwnMemory: false });

    const stranger = row(tree, strangerComment.id);
    expect(iconsIn(stranger, 'trash-outline')).toHaveLength(0);
    expect(iconsIn(stranger, 'create-outline')).toHaveLength(0);
    expect(findPressableByTextIn(stranger, 'Reply')).toBeDefined();
  });

  it('not the memory owner: no trash even on another\'s comment', async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: STRANGER, isOwnMemory: false });

    const other = row(tree, otherComment.id);
    expect(iconsIn(other, 'trash-outline')).toHaveLength(0);
  });
});

describe('Trash asks for confirmation in place (FR-007, scenario 6)', () => {
  it('tapping trash asks first, in place, rather than calling the API immediately', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    const mine = row(tree, myComment.id);
    await tap(iconsIn(mine, 'trash-outline')[0]);

    expect(CommentsApi.deleteComment).not.toHaveBeenCalled();
    expect(allText(tree)).toMatch(/delete this comment/i);
    expect(findPressableByText(tree, 'Yes')).toBeDefined();
    expect(findPressableByText(tree, 'No')).toBeDefined();
  });

  it('"No" leaves the comment in place and never calls the API', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    const mine = row(tree, myComment.id);
    await tap(iconsIn(mine, 'trash-outline')[0]);
    await tap(findPressableByText(tree, 'No'));

    expect(CommentsApi.deleteComment).not.toHaveBeenCalled();
    expect(allText(tree)).toContain('So proud of him!');
  });

  it('"Yes" calls CommentsApi.deleteComment and removes the comment once it resolves', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment, otherComment]);
    CommentsApi.deleteComment.mockResolvedValue(undefined);
    const tree = await mount({ entryId: 'e1', currentUserId: ME, isOwnMemory: true });

    const mine = row(tree, myComment.id);
    await tap(iconsIn(mine, 'trash-outline')[0]);
    await tap(findPressableByText(tree, 'Yes'));

    expect(CommentsApi.deleteComment).toHaveBeenCalledWith('e1', myComment.id);
    expect(allText(tree)).not.toContain('So proud of him!');
    expect(allText(tree)).toContain('Thank you both!');
  });
});

describe('"Reply" opens the comment box; the text posts as an ordinary comment, not nested (scenario 2)', () => {
  it('shows "Reply" under someone else\'s comment, not under the viewer\'s own', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment, otherComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    expect(findPressableByTextIn(row(tree, otherComment.id), 'Reply')).toBeDefined();
    expect(findPressableByTextIn(row(tree, myComment.id), 'Reply')).toBeUndefined();
  });

  it('tapping Reply focuses the one response box (no second, nested input appears)', async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    const tree = await mount({ entryId: 'e1', currentUserId: ME });

    expect(textInputsWithTestId(tree, 'response-input')).toHaveLength(1);
    const before = textInputsWithTestId(tree, 'response-input')[0];
    expect(before.props.autoFocus).toBeFalsy();

    await tap(findPressableByTextIn(row(tree, otherComment.id), 'Reply'));

    expect(textInputsWithTestId(tree, 'response-input')).toHaveLength(1);
    const after = textInputsWithTestId(tree, 'response-input')[0];
    expect(after.props.autoFocus).toBe(true);
  });

  it('what is typed after Reply posts as a plain new comment, with no link back to the one tapped', async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    const onAddResponse = jest.fn();
    const tree = await mount({ entryId: 'e1', currentUserId: ME, onAddResponse });

    await tap(findPressableByTextIn(row(tree, otherComment.id), 'Reply'));

    const input = tree.root.findByProps({ testID: 'response-input' });
    await act(async () => { input.props.onChangeText('Congrats to Sami too!'); });

    const sendIcon = tree.root.findByProps({ name: 'send' });
    await tap(sendIcon);

    expect(onAddResponse).toHaveBeenCalledTimes(1);
    expect(onAddResponse).toHaveBeenCalledWith('Congrats to Sami too!');
  });
});

describe('No connection: a note says so (Edge Cases: "showing or changing comments")', () => {
  it('does not fetch, hides the comments and the response box, and shows a note', async () => {
    const tree = await mount({ entryId: 'e1', currentUserId: ME, isOffline: true, responses: [otherComment] });

    expect(CommentsApi.getComments).not.toHaveBeenCalled();
    expect(allText(tree)).not.toContain('Thank you both!');
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(allText(tree)).toMatch(/connection is needed/i);
  });

  it('hides every per-comment control while offline', async () => {
    const tree = await mount({ entryId: 'e1', currentUserId: ME, isOwnMemory: true, isOffline: true, responses: [myComment, otherComment] });

    expect(icons(tree, 'create-outline')).toHaveLength(0);
    expect(icons(tree, 'trash-outline')).toHaveLength(0);
    expect(findPressableByText(tree, 'Reply')).toBeUndefined();
  });
});

/**
 * 086 T005: optional `likeSummary {likes, likedByMe}` and `onSubmitComment(text)`.
 * The heart still calls `onReact('heart')` to add and `onReact(null)` to remove (unchanged).
 */
describe('likeSummary (086)', () => {
  it('shows "1 reaction" for one like and an empty heart when not liked by me', async () => {
    const tree = await mount({ likeSummary: { likes: 1, likedByMe: false } });
    expect(allText(tree)).toContain('1 reaction');
    expect(allText(tree)).not.toContain('1 reactions');
    expect(icons(tree, 'heart-outline').length).toBeGreaterThan(0);
  });

  it('shows "N reactions" and a filled heart when liked by me; tapping asks for removal', async () => {
    const onReact = jest.fn();
    const tree = await mount({ likeSummary: { likes: 3, likedByMe: true }, onReact });
    expect(allText(tree)).toContain('3 reactions');
    expect(icons(tree, 'heart').length).toBeGreaterThan(0);
    expect(icons(tree, 'heart-outline')).toHaveLength(0);
    await tap(icons(tree, 'heart')[0]);
    expect(onReact).toHaveBeenCalledWith(null);
  });

  it('an empty heart tap adds a heart', async () => {
    const onReact = jest.fn();
    const tree = await mount({ likeSummary: { likes: 0, likedByMe: false }, onReact });
    await tap(icons(tree, 'heart-outline')[0]);
    expect(onReact).toHaveBeenCalledWith('heart');
  });
});

describe('onSubmitComment (086)', () => {
  const viewAllCount = (tree) => {
    const m = /"View all ","(\d+)"," responses"/.exec(allText(tree));
    return m ? Number(m[1]) : null;
  };
  const type = async (tree, text) => {
    const input = tree.root.findByProps({ testID: 'response-input' });
    await act(async () => { input.props.onChangeText(text); });
  };
  const send = (tree) => tap(tree.root.findByProps({ name: 'send' }));

  it('appends the returned comment and clears the box on success', async () => {
    const saved = { id: 'n1', author: { id: ME, name: 'Mira Sample' }, text: 'Lovely day', createdAt: Date.now() };
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const tree = await mount({ onSubmitComment, responses: [otherComment] });
    await type(tree, 'Lovely day');
    await send(tree);
    expect(onSubmitComment).toHaveBeenCalledWith('Lovely day');
    expect(allText(tree)).toContain('Thank you both!');
    expect(allText(tree)).toContain('Lovely day');
    expect(tree.root.findByProps({ testID: 'response-input' }).props.value).toBe('');
  });

  it('keeps the typed words on failure', async () => {
    const onSubmitComment = jest.fn().mockRejectedValue(new Error('offline'));
    const tree = await mount({ onSubmitComment });
    await type(tree, 'Do not lose me');
    await send(tree);
    expect(tree.root.findByProps({ testID: 'response-input' }).props.value).toBe('Do not lose me');
  });

  it('shows the new comment and raises the count when there are already 5 comments', async () => {
    const existing = [1, 2, 3, 4, 5].map((i) => ({ id: `e${i}`, author: { id: OTHER, name: 'Sami Sample' }, text: `Old ${i}`, createdAt: Date.now() - i * 1000 }));
    const saved = { id: 'n1', author: { id: ME, name: 'Mira Sample' }, text: 'Brand new words', createdAt: Date.now() };
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const tree = await mount({ onSubmitComment, responses: existing });
    expect(viewAllCount(tree)).toBe(5);
    await type(tree, 'Brand new words');
    await send(tree);
    expect(allText(tree)).toContain('Brand new words');
    expect(viewAllCount(tree)).toBe(6);
  });

  it('with an entryId, shows the new comment and counts it with 5 fetched comments', async () => {
    const fetched = [1, 2, 3, 4, 5].map((i) => ({ id: `f${i}`, author: { id: OTHER, name: 'Sami Sample' }, text: `Fetched ${i}`, createdAt: Date.now() - i * 1000 }));
    CommentsApi.getComments.mockResolvedValue(fetched);
    const saved = { id: 'n2', author: { id: ME, name: 'Mira Sample' }, text: 'Saved via entry', createdAt: Date.now() };
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const tree = await mount({ onSubmitComment, entryId: 'entry-1', currentUserId: ME });
    await type(tree, 'Saved via entry');
    await send(tree);
    expect(allText(tree)).toContain('Saved via entry');
    expect(viewAllCount(tree)).toBe(6);
  });

  it('shows a comment once when its id also arrives in the fetched list', async () => {
    const saved = { id: 'n3', author: { id: ME, name: 'Mira Sample' }, text: 'Only once please', createdAt: Date.now() };
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const tree = await mount({ onSubmitComment, entryId: 'entry-1', currentUserId: ME });
    await type(tree, 'Only once please');
    await send(tree);
    CommentsApi.getComments.mockResolvedValue([otherComment, saved]);
    await act(async () => { tree.update(<EngagementSection reactions={{}} isExpanded={false} onSubmitComment={onSubmitComment} entryId="entry-1" currentUserId={ME} />); });
    await act(async () => { tree.update(<EngagementSection reactions={{}} isExpanded onSubmitComment={onSubmitComment} entryId="entry-1" currentUserId={ME} />); });
    await flush();
    expect(allText(tree).split('Only once please').length - 1).toBe(1);
    expect(tree.root.findAllByProps({ testID: 'comment-row-n3' }).length).toBeGreaterThan(0);
  });

  it('ignores a second tap while the first comment is still being saved', async () => {
    let resolveIt;
    const onSubmitComment = jest.fn().mockImplementation(() => new Promise((r) => { resolveIt = r; }));
    const tree = await mount({ onSubmitComment });
    await type(tree, 'Once only');
    const sendIcon = tree.root.findByProps({ name: 'send' });
    await tap(sendIcon);
    await tap(sendIcon);
    expect(onSubmitComment).toHaveBeenCalledTimes(1);
    await act(async () => { resolveIt({ id: 'n4', author: { id: ME, name: 'Mira Sample' }, text: 'Once only', createdAt: Date.now() }); });
    await flush();
  });

  it('without onSubmitComment still uses onAddResponse and clears at once (as before)', async () => {
    const onAddResponse = jest.fn();
    const tree = await mount({ onAddResponse });
    await type(tree, 'hi');
    await send(tree);
    expect(onAddResponse).toHaveBeenCalledWith('hi');
    expect(tree.root.findByProps({ testID: 'response-input' }).props.value).toBe('');
  });
  it('counts a saved comment once when the parent owns the count (commentsCount N -> N+1)', async () => {
    const saved = { id: 'n9', author: { id: ME, name: 'Mira Sample' }, text: 'Counted once', createdAt: Date.now() };
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const existing = [1, 2, 3, 4, 5].map((i) => ({ id: `e${i}`, author: { id: OTHER, name: 'Sami Sample' }, text: `Old ${i}`, createdAt: Date.now() - i * 1000 }));
    const el = (n) => <EngagementSection reactions={{}} isExpanded responses={existing} commentsCount={n} onSubmitComment={onSubmitComment} currentUserId={ME} />;
    let tree;
    await act(async () => { tree = create(el(5)); });
    await flush();
    expect(viewAllCount(tree)).toBe(5);
    await type(tree, 'Counted once');
    await send(tree);
    await act(async () => { tree.update(el(6)); });
    await flush();
    expect(viewAllCount(tree)).toBe(6);
  });
});

/**
 * 086 final review, Important 1: a comment just saved through `onSubmitComment` is drawn as the
 * reader's own row with trash and pencil, so both must act on it: a delete takes it off and lowers
 * the count (and tells the parent through `onCommentDeleted`), an edit shows the new words.
 */
describe('a just-posted comment can be deleted and edited (086)', () => {
  const viewAllCount = (tree) => {
    const m = /"View all ","(\d+)"," responses"/.exec(allText(tree));
    return m ? Number(m[1]) : null;
  };
  const type = async (tree, text) => {
    const input = tree.root.findByProps({ testID: 'response-input' });
    await act(async () => { input.props.onChangeText(text); });
  };
  const send = (tree) => tap(tree.root.findByProps({ name: 'send' }));
  const fetched = () => [1, 2, 3, 4, 5].map((i) => ({ id: `f${i}`, author: { id: OTHER, name: 'Sami Sample' }, text: `Fetched ${i}`, createdAt: Date.now() - i * 1000 }));
  const saved = { id: 'p1', author: { id: ME, name: 'Mira Sample' }, text: 'Posted words', createdAt: Date.now() };

  const post = async (props) => {
    const onSubmitComment = jest.fn().mockResolvedValue(saved);
    const tree = await mount({ onSubmitComment, entryId: 'entry-1', currentUserId: ME, ...props });
    await type(tree, 'Posted words');
    await send(tree);
    return tree;
  };
  const deleteRow = async (tree, id) => {
    await tap(tree.root.findByProps({ testID: `comment-delete-${id}` }));
    await tap(findPressableByTextIn(row(tree, id), 'Yes'));
  };

  it('post, then delete: the comment is gone, the count drops and the parent is told', async () => {
    CommentsApi.getComments.mockResolvedValue(fetched());
    CommentsApi.deleteComment.mockResolvedValue(undefined);
    const onCommentDeleted = jest.fn();
    const tree = await post({ onCommentDeleted });
    expect(viewAllCount(tree)).toBe(6);
    await deleteRow(tree, 'p1');
    expect(CommentsApi.deleteComment).toHaveBeenCalledWith('entry-1', 'p1');
    expect(allText(tree)).not.toContain('Posted words');
    expect(tree.root.findAllByProps({ testID: 'comment-row-p1' })).toHaveLength(0);
    expect(viewAllCount(tree)).toBe(5);
    expect(onCommentDeleted).toHaveBeenCalledTimes(1);
    expect(onCommentDeleted).toHaveBeenCalledWith('p1');
  });

  it('post, then edit: the new words are shown', async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    CommentsApi.editComment.mockResolvedValue({ ...saved, text: 'Better words' });
    const tree = await post();
    await tap(tree.root.findByProps({ testID: 'comment-edit-p1' }));
    const input = textInputsWithTestId(tree, 'comment-edit-input-p1')[0];
    await act(async () => { input.props.onChangeText('Better words'); });
    await tap(findPressableByTextIn(row(tree, 'p1'), 'Save'));
    expect(allText(tree)).toContain('Better words');
    expect(allText(tree)).not.toContain('Posted words');
  });

  it('while the list is still loading, a posted comment can still be deleted', async () => {
    CommentsApi.getComments.mockReturnValue(new Promise(() => {}));
    CommentsApi.deleteComment.mockResolvedValue(undefined);
    const tree = await post();
    expect(allText(tree)).toContain('Posted words');
    await deleteRow(tree, 'p1');
    expect(allText(tree)).not.toContain('Posted words');
    expect(tree.root.findAllByProps({ testID: 'comment-row-p1' })).toHaveLength(0);
  });

  it('deleting a fetched comment tells the parent too', async () => {
    CommentsApi.getComments.mockResolvedValue([otherComment]);
    CommentsApi.deleteComment.mockResolvedValue(undefined);
    const onCommentDeleted = jest.fn();
    const tree = await mount({ entryId: 'entry-1', currentUserId: ME, isOwnMemory: true, onCommentDeleted });
    await deleteRow(tree, 'c2');
    expect(onCommentDeleted).toHaveBeenCalledWith('c2');
  });
});

/**
 * 086 final review, Important 2 (FR-044) and 3 (FR-039): with `likeSummary` (the New Home card)
 * the row is the heart and comment icons, then "N reactions" at 11, in the colours the card hands
 * down (`panelColours`), and every icon button has a name and a touch area of at least 44.
 */
describe('the New engagement row (086 FR-039, FR-044)', () => {
  const PANEL = { text: '#123456', strong: '#654321' };
  const flatStyle = (style) => {
    if (!style) return {};
    if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatStyle(s) }), {});
    return style;
  };
  const isTouchable = (n) => typeof n.props?.onPress === 'function' && typeof n.type !== 'string';
  /** Width/height a touchable reaches, with its hitSlop. */
  const reach = (n) => {
    const st = flatStyle(n.props.style);
    const pad = st.padding || 0;
    const slop = n.props.hitSlop || {};
    const w = (st.minWidth || st.width || 0) || (20 + 2 * pad);
    const h = (st.minHeight || st.height || 0) || (20 + 2 * pad);
    return {
      w: Math.max(w, st.minWidth || 0) + (slop.left || 0) + (slop.right || 0),
      h: Math.max(h, st.minHeight || 0) + (slop.top || 0) + (slop.bottom || 0),
    };
  };
  const reactionsText = (tree) => tree.root.findAll((n) => n.type === 'Text' && [].concat(n.props.children).join('') === '3 reactions')[0];

  it('draws the heart and comment icons first, then "N reactions"', async () => {
    const tree = await mount({ likeSummary: { likes: 3, likedByMe: false }, isExpanded: false, panelColours: PANEL });
    const json = allText(tree);
    const heartAt = tree.root.findAll((n) => n.props?.name === 'heart-outline')[0];
    const words = reactionsText(tree);
    expect(heartAt).toBeTruthy();
    expect(words).toBeTruthy();
    // Document order: the heart (and the comment icon) come before the words.
    const order = [];
    const walk = (n) => {
      if (!n || typeof n === 'string') return;
      if (n.props?.name === 'heart-outline' || n.props?.name === 'chatbubble-outline') order.push(n.props.name);
      if (n === words) order.push('words');
      (n.children || []).forEach(walk);
    };
    walk(tree.root);
    expect(order.indexOf('heart-outline')).toBeLessThan(order.indexOf('words'));
    expect(order.indexOf('chatbubble-outline')).toBeLessThan(order.indexOf('words'));
    expect(json).toContain('3 reactions');
  });

  it('"N reactions" is 11px in the panel text colour', async () => {
    const tree = await mount({ likeSummary: { likes: 3, likedByMe: false }, isExpanded: false, panelColours: PANEL });
    const style = flatStyle(reactionsText(tree).props.style);
    expect(style.fontSize).toBe(11);
    expect(style.color).toBe(PANEL.text);
    const outline = tree.root.findAll((n) => n.props?.name === 'heart-outline' && typeof n.type !== 'string')[0];
    expect(outline.props.color).toBe(PANEL.text);
  });

  it('the heart and comment buttons have names and reach 44', async () => {
    const tree = await mount({ likeSummary: { likes: 3, likedByMe: false }, isExpanded: false, panelColours: PANEL });
    const heart = pressableAncestor(icons(tree, 'heart-outline')[0]);
    const comment = pressableAncestor(icons(tree, 'chatbubble-outline')[0]);
    expect(heart.props.accessibilityLabel).toBe('Heart');
    expect(comment.props.accessibilityLabel).toBe('Comments');
    for (const b of [heart, comment]) {
      expect(b.props.accessibilityRole).toBe('button');
      expect(reach(b).w).toBeGreaterThanOrEqual(44);
      expect(reach(b).h).toBeGreaterThanOrEqual(44);
    }
  });

  it('a filled heart is named for removing it', async () => {
    const tree = await mount({ likeSummary: { likes: 3, likedByMe: true }, isExpanded: false, panelColours: PANEL });
    expect(pressableAncestor(icons(tree, 'heart')[0]).props.accessibilityLabel).toBe('Remove heart');
  });

  it('with onSubmitComment, the send, pencil and trash buttons have names and reach 44', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment]);
    const onSubmitComment = jest.fn();
    const tree = await mount({ likeSummary: { likes: 0, likedByMe: false }, onSubmitComment, entryId: 'entry-1', currentUserId: ME });
    const input = tree.root.findByProps({ testID: 'response-input' });
    await act(async () => { input.props.onChangeText('words'); });
    const send = pressableAncestor(tree.root.findByProps({ name: 'send' }));
    const pencil = tree.root.findAll((n) => n.props.testID === 'comment-edit-c1' && isTouchable(n))[0];
    const trash = tree.root.findAll((n) => n.props.testID === 'comment-delete-c1' && isTouchable(n))[0];
    expect(send.props.accessibilityLabel).toBe('Send');
    expect(pencil.props.accessibilityLabel).toBe('Edit comment');
    expect(trash.props.accessibilityLabel).toBe('Delete comment');
    expect(reach(send).w).toBeGreaterThanOrEqual(44);
    expect(reach(send).h).toBeGreaterThanOrEqual(44);
    for (const b of [pencil, trash]) {
      const st = flatStyle(b.props.style);
      const slop = b.props.hitSlop || {};
      expect(14 + (slop.left || 0) + (slop.right || 0)).toBeGreaterThanOrEqual(44);
      expect(14 + (slop.top || 0) + (slop.bottom || 0)).toBeGreaterThanOrEqual(44);
      expect(st).toBeTruthy();
    }
  });

  it('without likeSummary the row is today\'s (counts first, 14px)', async () => {
    const tree = await mount({ reactions: { heart: [{ id: 'x', name: 'X' }] }, isExpanded: false });
    const count = tree.root.findAll((n) => n.type === 'Text' && [].concat(n.props.children).join('') === '1')[0];
    expect(flatStyle(count.props.style).fontSize).toBe(14);
    const heart = pressableAncestor(icons(tree, 'heart-outline')[0]);
    expect(heart.props.accessibilityLabel).toBeUndefined();
  });
});

/**
 * 102 T020 (FR-017, FR-021; US4 scenarios 1, 2, 4): `journalFooter={ text, quiet, onOpenGallery? }`,
 * given only by the New Journal's premium card. Today's arrangement -- the summary on the left
 * (emojis and total, comment count, the arrow only with counts), the heart and comment on the
 * right -- with an outlined Gallery icon first on the right when `onOpenGallery` is given, the
 * cover's colours, named buttons that reach 44, and no pictures of people while collapsed.
 */
describe('the premium Journal footer (102 T020)', () => {
  const FOOT = { text: '#222222', quiet: '#555555' };
  const flatStyle = (style) => {
    if (!style) return {};
    if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatStyle(s) }), {});
    return style;
  };
  const reach = (n) => {
    const st = flatStyle(n.props.style);
    const slop = n.props.hitSlop || {};
    return {
      w: (st.minWidth || st.width || 0) + (slop.left || 0) + (slop.right || 0),
      h: (st.minHeight || st.height || 0) + (slop.top || 0) + (slop.bottom || 0),
    };
  };
  const named = (tree, label) => tree.root.findAll(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function' && typeof n.type !== 'string',
  )[0];
  const REACTIONS = { heart: [{ id: 'a', name: 'A', avatarUrl: 'https://x/a.jpg' }, { id: 'b', name: 'B' }] };
  const collapsed = (props) => mount({ isExpanded: false, journalFooter: FOOT, ...props });

  it('shows an outlined Gallery icon, spoken "Open gallery", that opens the Gallery', async () => {
    const onOpenGallery = jest.fn();
    const tree = await collapsed({ journalFooter: { ...FOOT, onOpenGallery } });
    const gallery = named(tree, 'Open gallery');
    expect(gallery).toBeDefined();
    expect(gallery.props.accessibilityRole).toBe('button');
    expect(iconsIn(gallery, 'images-outline')).toHaveLength(1);
    expect(iconsIn(gallery, 'images-outline')[0].props.color).toBe(FOOT.quiet);
    await act(async () => { gallery.props.onPress(); });
    expect(onOpenGallery).toHaveBeenCalledTimes(1);
  });

  it('has no Gallery icon without onOpenGallery', async () => {
    const tree = await collapsed();
    expect(named(tree, 'Open gallery')).toBeUndefined();
    expect(icons(tree, 'images-outline')).toHaveLength(0);
  });

  it('puts the Gallery icon first on the right, then the heart and the comment button', async () => {
    const tree = await collapsed({ journalFooter: { ...FOOT, onOpenGallery: jest.fn() } });
    const order = tree.root
      .findAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.props.onPress === 'function' && typeof n.type !== 'string')
      .map((n) => n.props.accessibilityLabel)
      // The composite TouchableOpacity and its inner Animated view both carry the props.
      .filter((label, i, all) => all[i - 1] !== label);
    expect(order).toEqual(['Open gallery', 'Heart', 'Comments']);
  });

  it('the Gallery, heart and comment buttons reach 44', async () => {
    const tree = await collapsed({ journalFooter: { ...FOOT, onOpenGallery: jest.fn() } });
    ['Open gallery', 'Heart', 'Comments'].forEach((label) => {
      const r = reach(named(tree, label));
      expect(r.w).toBeGreaterThanOrEqual(44);
      expect(r.h).toBeGreaterThanOrEqual(44);
    });
  });

  it('the heart is named for removing it when I hearted the memory; long-press still opens the picker', async () => {
    const tree = await collapsed({ reactions: REACTIONS, userReaction: 'heart' });
    const heart = named(tree, 'Remove heart');
    expect(heart).toBeDefined();
    expect(typeof heart.props.onLongPress).toBe('function');
  });

  it('tapping the heart and the comment button do what they do today', async () => {
    const onReact = jest.fn();
    const onToggleExpand = jest.fn();
    const tree = await mount({ isExpanded: false, journalFooter: FOOT, onReact, onToggleExpand });
    await act(async () => { named(tree, 'Heart').props.onPress(); });
    expect(onReact).toHaveBeenCalledWith('heart');
    await act(async () => { named(tree, 'Comments').props.onPress(); });
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it('on the left: the reaction total and the comment count in the cover\'s text colour, and the arrow', async () => {
    const tree = await collapsed({ reactions: REACTIONS, commentsCount: 4 });
    const count = (value) => tree.root.findAll((n) => n.type === 'Text' && [].concat(n.props.children).join('') === value)[0];
    expect(flatStyle(count('2').props.style).color).toBe(FOOT.text);
    expect(flatStyle(count('4').props.style).color).toBe(FOOT.text);
    expect(icons(tree, 'chevron-down')).toHaveLength(1);
    expect(icons(tree, 'chevron-down')[0].props.color).toBe(FOOT.quiet);
  });

  it('shows no arrow when there are no counts', async () => {
    const tree = await collapsed();
    expect(icons(tree, 'chevron-down')).toHaveLength(0);
    expect(icons(tree, 'chevron-up')).toHaveLength(0);
  });

  it('collapsed, shows no pictures of people', async () => {
    const Avatar = require('../../Avatar').default;
    const tree = await collapsed({ reactions: REACTIONS, commentsCount: 2, responses: [otherComment] });
    expect(tree.root.findAll((n) => n.type === Avatar || n.type === Avatar.type)).toHaveLength(0);
    expect(tree.root.findAll((n) => n.type === 'Image')).toHaveLength(0);
  });

  it('read-only: no heart or comment button, the Gallery icon stays', async () => {
    const tree = await collapsed({ readOnly: true, journalFooter: { ...FOOT, onOpenGallery: jest.fn() } });
    expect(named(tree, 'Open gallery')).toBeDefined();
    expect(named(tree, 'Heart')).toBeUndefined();
    expect(named(tree, 'Comments')).toBeUndefined();
  });

  it('expanded, offline: today\'s note, unchanged', async () => {
    CommentsApi.getComments.mockClear();
    const tree = await mount({ journalFooter: FOOT, entryId: 'entry-1', isOffline: true });
    expect(CommentsApi.getComments).not.toHaveBeenCalled();
    expect(allText(tree)).toContain('A connection is needed to show or change comments.');
  });

  it('expanded: comments keep their Reply, pencil and trash as today', async () => {
    CommentsApi.getComments.mockResolvedValue([myComment, otherComment]);
    const tree = await mount({ journalFooter: FOOT, entryId: 'entry-1', currentUserId: ME, isOwnMemory: true });
    expect(row(tree, 'c1')).toBeDefined();
    expect(tree.root.findAll((n) => n.props.testID === 'comment-edit-c1').length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => n.props.testID === 'comment-delete-c2').length).toBeGreaterThan(0);
    expect(findPressableByTextIn(row(tree, 'c2'), 'Reply')).toBeDefined();
  });

  // 110 T003 (FR-009; research R2): with `journalFooter` AND Home's `likeSummary`, the Journal's
  // one-row footer is drawn, fed by Home's like summary.
  describe('with Home\'s likeSummary too (110 T003)', () => {
    const SUMMARY = { likes: 12, likedByMe: false };
    const count = (tree, value) => tree.root.findAll((n) => n.type === 'Text' && [].concat(n.props.children).join('') === value)[0];

    it('draws the Journal row: count, comment count and arrow on the left, Gallery, heart, comment on the right', async () => {
      const tree = await collapsed({ likeSummary: SUMMARY, commentsCount: 4, journalFooter: { ...FOOT, onOpenGallery: jest.fn() } });
      expect(count(tree, '12')).toBeDefined();
      expect(count(tree, '4')).toBeDefined();
      expect(icons(tree, 'chevron-down')).toHaveLength(1);
      expect(named(tree, 'Open gallery')).toBeDefined();
      expect(named(tree, 'Heart')).toBeDefined();
      expect(named(tree, 'Comments')).toBeDefined();
      expect(allText(tree)).not.toContain('reactions');
    });

    it('hides zero counts and the Gallery without photos or video', async () => {
      const tree = await collapsed({ likeSummary: { likes: 0, likedByMe: false } });
      expect(count(tree, '0')).toBeUndefined();
      expect(icons(tree, 'chevron-down')).toHaveLength(0);
      expect(named(tree, 'Open gallery')).toBeUndefined();
      expect(named(tree, 'Heart')).toBeDefined();
      expect(named(tree, 'Comments')).toBeDefined();
    });

    it('takes "liked by me" from the like summary: named for removing, filled heart, tap removes it, long press opens the picker', async () => {
      const onReact = jest.fn();
      const tree = await collapsed({ likeSummary: { likes: 3, likedByMe: true }, onReact });
      const heart = named(tree, 'Remove heart');
      expect(heart).toBeDefined();
      expect(typeof heart.props.onLongPress).toBe('function');
      expect(iconsIn(heart, 'heart')).toHaveLength(1);
      await act(async () => { heart.props.onPress(); });
      expect(onReact).toHaveBeenCalledWith(null);
    });

    it('tapping the heart when not liked reacts with heart; the comment button toggles', async () => {
      const onReact = jest.fn();
      const onToggleExpand = jest.fn();
      const tree = await mount({ isExpanded: false, journalFooter: FOOT, likeSummary: SUMMARY, onReact, onToggleExpand });
      await act(async () => { named(tree, 'Heart').props.onPress(); });
      expect(onReact).toHaveBeenCalledWith('heart');
      await act(async () => { named(tree, 'Comments').props.onPress(); });
      expect(onToggleExpand).toHaveBeenCalledTimes(1);
    });

    it('comments are added through onSubmitComment', async () => {
      CommentsApi.getComments.mockResolvedValue([]);
      const onSubmitComment = jest.fn().mockResolvedValue({ id: 'n1', author: { id: ME, name: 'Mira Sample' }, text: 'Hi', createdAt: Date.now() });
      const tree = await mount({ journalFooter: FOOT, likeSummary: SUMMARY, onSubmitComment, entryId: 'entry-1', currentUserId: ME });
      const input = tree.root.findAll((n) => n.type === 'TextInput')[0];
      await act(async () => { input.props.onChangeText('Hi'); });
      const send = tree.root.findAll((n) => typeof n.props.onPress === 'function' && /send|post/i.test(String(n.props.accessibilityLabel || n.props.testID || '')))[0];
      expect(send).toBeDefined();
      await act(async () => { send.props.onPress(); });
      await flush();
      expect(onSubmitComment).toHaveBeenCalledWith('Hi');
    });

    // 110 final review fix 3: on Home's premium card `primaryColor` falls back to the iOS blue, so
    // the filled heart and the send button take the footer's own accent (the card's strong colour).
    const ACCENT = '#8a5a2b';
    const sendButton = (tree) => tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Send' && typeof n.type !== 'string')[0];

    it('a liked memory\'s filled heart is in the footer\'s accent, not primaryColor', async () => {
      const tree = await collapsed({ likeSummary: { likes: 3, likedByMe: true }, primaryColor: '#007aff', journalFooter: { ...FOOT, accent: ACCENT } });
      const [heart] = iconsIn(named(tree, 'Remove heart'), 'heart');
      expect(heart.props.color).toBe(ACCENT);
    });

    it('the comment send button is filled with the footer\'s accent, not primaryColor', async () => {
      CommentsApi.getComments.mockResolvedValue([]);
      const tree = await mount({ journalFooter: { ...FOOT, accent: ACCENT }, primaryColor: '#007aff', likeSummary: SUMMARY, onSubmitComment: jest.fn(), entryId: 'entry-1', currentUserId: ME });
      const input = tree.root.findAll((n) => n.type === 'TextInput')[0];
      await act(async () => { input.props.onChangeText('Hi'); });
      const send = sendButton(tree);
      expect(send).toBeDefined();
      expect(flatStyle(send.props.style).backgroundColor).toBe(ACCENT);
    });

    it('with no footer accent both keep primaryColor', async () => {
      CommentsApi.getComments.mockResolvedValue([]);
      const liked = await collapsed({ likeSummary: { likes: 3, likedByMe: true }, primaryColor: '#123456' });
      expect(iconsIn(named(liked, 'Remove heart'), 'heart')[0].props.color).toBe('#123456');
      const tree = await mount({ journalFooter: FOOT, primaryColor: '#123456', likeSummary: SUMMARY, onSubmitComment: jest.fn(), entryId: 'entry-1', currentUserId: ME });
      const input = tree.root.findAll((n) => n.type === 'TextInput')[0];
      await act(async () => { input.props.onChangeText('Hi'); });
      expect(flatStyle(sendButton(tree).props.style).backgroundColor).toBe('#123456');
    });
  });

  it('without journalFooter the row is today\'s: no names on the heart and comment, no Gallery icon', async () => {
    const tree = await mount({ reactions: REACTIONS, isExpanded: false });
    expect(named(tree, 'Open gallery')).toBeUndefined();
    expect(pressableAncestor(icons(tree, 'heart-outline')[0]).props.accessibilityLabel).toBeUndefined();
  });
});
