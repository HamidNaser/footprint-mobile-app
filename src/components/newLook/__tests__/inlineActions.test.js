// 088 T008: the three inline actions (remove, block, change my word). White and Dark.
import React from 'react';
import { Modal, Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { palettes } from '../../../theme/palettes';
import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));

const { NewInlineRemove } = require('../NewInlineRemove');
const { NewInlineBlock } = require('../NewInlineBlock');
const { NewInlineChangeWord } = require('../NewInlineChangeWord');
const { block, getSent, proposeWord, withdrawProposal } = require('../../../services/RequestsService');
const { clearFamilyTreeCache } = require('../../../hooks/useFamilyTree');
const { useBusyWhile } = require('../../../services/busyRegistry');

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const host = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const flat = (s) => Object.assign({}, ...[].concat(s).flat(Infinity).filter(Boolean));
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const press = (root, id) => act(() => { byId(root, id).props.onPress(); });
const pressAsync = async (root, id) => { await act(async () => { await byId(root, id).props.onPress(); }); await flush(); };

const TARGET = { linkId: 'l1', name: 'Karim Haddad', avatar: null };
const PERSON = { userId: 'u9', name: 'Karim Haddad', avatar: null };
let tree;
const mount = async (el) => { await act(async () => { tree = renderer.create(el); }); await flush(); return tree.root; };

describe.each(['white', 'dark'])('inline actions (%s)', (look) => {
  beforeEach(() => {
    mockLook = look;
    jest.clearAllMocks();
    getSent.mockResolvedValue([]);
    block.mockResolvedValue(undefined);
    proposeWord.mockResolvedValue({});
    withdrawProposal.mockResolvedValue(undefined);
  });
  afterEach(() => { act(() => tree.unmount()); });
  const panel = () => screenStyleColours(look, mockCover).panel;

  describe('NewInlineRemove', () => {
    it('shows both reasons with today\'s texts, no sheet', async () => {
      const root = await mount(<NewInlineRemove kind="family" target={TARGET} onRemove={jest.fn()} onClose={jest.fn()} />);
      const t = texts(root);
      expect(t).toContain('Remove Karim Haddad?');
      expect(t).toContain("Karim isn't told which you pick.");
      expect(t).toContain('I added the wrong person');
      expect(t).toContain('End the connection');
      expect(t).toContain('Cancel');
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('End the connection sends "ended" at once, then Done with the line', async () => {
      const onRemove = jest.fn().mockResolvedValue({});
      const onClose = jest.fn();
      const root = await mount(<NewInlineRemove kind="friend" target={TARGET} onRemove={onRemove} onClose={onClose} />);
      await pressAsync(root, 'inline-remove-ended');
      expect(onRemove).toHaveBeenCalledWith('ended');
      expect(texts(root)).toContain('Removed. You both keep what was already shared.');
      press(root, 'inline-remove-done-button');
      expect(onClose).toHaveBeenCalled();
    });

    it('wrong person asks "Are you sure", Back returns, Yes sends wrong_person', async () => {
      const onRemove = jest.fn().mockResolvedValue({});
      const root = await mount(<NewInlineRemove kind="family" target={TARGET} onRemove={onRemove} onClose={jest.fn()} />);
      press(root, 'inline-remove-wrong');
      expect(texts(root)).toContain('Are you sure it was the wrong person?');
      expect(texts(root)).toContain('Yes, wrong person');
      press(root, 'inline-remove-back');
      expect(texts(root)).toContain('Remove Karim Haddad?');
      press(root, 'inline-remove-wrong');
      await pressAsync(root, 'inline-remove-yes');
      expect(onRemove).toHaveBeenCalledWith('wrong_person');
      expect(texts(root)).toContain("Removed. You won't see each other's memories.");
    });

    it('a failure shows today\'s text and stays', async () => {
      const root = await mount(<NewInlineRemove kind="family" target={TARGET} onRemove={jest.fn().mockRejectedValue(new Error('x'))} onClose={jest.fn()} />);
      await pressAsync(root, 'inline-remove-ended');
      expect(texts(root)).toContain("Couldn't remove \u2014 try again");
      expect(has(root, 'inline-remove-done')).toBe(false);
    });

    it('Cancel closes; buttons use the New look (radius 19, strong fill, white text)', async () => {
      const onClose = jest.fn();
      const root = await mount(<NewInlineRemove kind="family" target={TARGET} onRemove={jest.fn()} onClose={onClose} />);
      press(root, 'inline-remove-cancel');
      expect(onClose).toHaveBeenCalled();
      press(root, 'inline-remove-wrong');
      const yes = host(root, 'inline-remove-yes');
      expect(flat(yes.props.style)).toMatchObject({ borderRadius: 19, paddingVertical: 8, paddingHorizontal: 18, backgroundColor: panel().strong });
      const label = yes.findByType(Text);
      expect(flat(label.props.style)).toMatchObject({ fontSize: 12.5, fontWeight: '600', color: palettes[look].onPrimary });
      expect(flat(host(root, 'inline-remove-back').props.style)).toMatchObject({ borderColor: panel().line });
    });
  });

  describe('NewInlineBlock', () => {
    it('shows the explanation and no reminder when nothing is waiting', async () => {
      const root = await mount(<NewInlineBlock person={PERSON} onClose={jest.fn()} onBlocked={jest.fn()} />);
      const t = texts(root);
      expect(t).toContain('Block Karim Haddad?');
      expect(t).toContain("You won't see each other's memories or comments, and Karim can't find you or send you requests. Karim isn't told.");
      expect(has(root, 'inline-block-reminder')).toBe(false);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('shows the Sent by you reminder when an invitation is waiting; Block is held until the check answers', async () => {
      getSent.mockResolvedValue([{ type: 'invitation' }]);
      let resolve;
      getSent.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
      const root = await mount(<NewInlineBlock person={PERSON} onClose={jest.fn()} onBlocked={jest.fn()} />);
      expect(byId(root, 'inline-block-confirm').props.disabled).toBe(true);
      await act(async () => { resolve([{ type: 'invitation' }]); await Promise.resolve(); });
      await flush();
      expect(texts(root)).toContain('Did you send them an invitation? Withdraw it in Sent by you.');
      expect(byId(root, 'inline-block-confirm').props.disabled).toBe(false);
    });

    it('Block sends the request, clears the tree cache, then closes and tells the screen', async () => {
      const onClose = jest.fn();
      const onBlocked = jest.fn();
      const root = await mount(<NewInlineBlock person={PERSON} onClose={onClose} onBlocked={onBlocked} />);
      await pressAsync(root, 'inline-block-confirm');
      expect(block).toHaveBeenCalledWith('u9', 'tok');
      expect(clearFamilyTreeCache).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
      expect(onBlocked).toHaveBeenCalledWith(PERSON);
    });

    it('a failure shows today\'s text and does not close', async () => {
      block.mockRejectedValue(new Error('x'));
      const onClose = jest.fn();
      const root = await mount(<NewInlineBlock person={PERSON} onClose={onClose} onBlocked={jest.fn()} />);
      await pressAsync(root, 'inline-block-confirm');
      expect(texts(root)).toContain("Couldn't block \u2014 try again");
      expect(onClose).not.toHaveBeenCalled();
    });

    it('Cancel only closes', async () => {
      const onClose = jest.fn();
      const root = await mount(<NewInlineBlock person={PERSON} onClose={onClose} onBlocked={jest.fn()} />);
      press(root, 'inline-block-cancel');
      expect(onClose).toHaveBeenCalled();
      expect(block).not.toHaveBeenCalled();
    });
  });

  describe('NewInlineChangeWord', () => {
    it('lists today\'s words, Ask is held until one is chosen', async () => {
      const root = await mount(<NewInlineChangeWord target={TARGET} onProposed={jest.fn()} onClose={jest.fn()} />);
      const t = texts(root);
      expect(t).toContain('Change my word for Karim');
      expect(t).toContain('Parent');
      expect(t).toContain('Something else\u2026');
      expect(byId(root, 'inline-word-ask').props.disabled).toBe(true);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('a chosen word is proposed, then shown waiting with Withdraw', async () => {
      const onProposed = jest.fn();
      const root = await mount(<NewInlineChangeWord target={TARGET} onProposed={onProposed} onClose={jest.fn()} />);
      press(root, 'inline-word-option-Parent');
      await pressAsync(root, 'inline-word-ask');
      expect(proposeWord).toHaveBeenCalledWith('l1', { relationship: 'Parent' }, 'tok');
      expect(onProposed).toHaveBeenCalled();
      expect(texts(root).join('|')).toContain('Waiting for Karim to confirm');
      expect(has(root, 'inline-word-withdraw')).toBe(true);
    });

    it('own word: max 50, trimmed, sent as Other, and the refresh is held while typing', async () => {
      const root = await mount(<NewInlineChangeWord target={TARGET} onProposed={jest.fn()} onClose={jest.fn()} />);
      press(root, 'inline-word-option-else');
      const input = byId(root, 'inline-word-own');
      expect(input.props.maxLength).toBe(50);
      expect(root.findAllByType(TextInput)).toHaveLength(1);
      expect(byId(root, 'inline-word-ask').props.disabled).toBe(true);
      act(() => { input.props.onChangeText('  Mentor '); });
      expect(useBusyWhile).toHaveBeenLastCalledWith(true, 'typing');
      await pressAsync(root, 'inline-word-ask');
      expect(proposeWord).toHaveBeenCalledWith('l1', { relationship: 'Other', customLabel: 'Mentor' }, 'tok');
    });

    it('opens waiting when a proposal is pending; Withdraw sends and closes', async () => {
      const onClose = jest.fn();
      const root = await mount(<NewInlineChangeWord target={TARGET} pendingWord="Mentor" onProposed={jest.fn()} onClose={onClose} />);
      expect(texts(root)).toContain("Waiting for Karim to confirm: \u201CYou're my Mentor.\u201D Until then, both words stay as they are.");
      await pressAsync(root, 'inline-word-withdraw');
      expect(withdrawProposal).toHaveBeenCalledWith('l1', 'tok');
      expect(onClose).toHaveBeenCalled();
    });

    it('a failure shows today\'s text', async () => {
      proposeWord.mockRejectedValue(new Error('x'));
      const root = await mount(<NewInlineChangeWord target={TARGET} onProposed={jest.fn()} onClose={jest.fn()} />);
      press(root, 'inline-word-option-Parent');
      await pressAsync(root, 'inline-word-ask');
      expect(texts(root)).toContain("Couldn't send that \u2014 try again");
    });

    // 088 final review: no nested keyboard-avoiding view; the host scroll view adjusts for the keyboard.
    it('nests no keyboard-avoiding view, with the New field style', async () => {
      const root = await mount(<NewInlineChangeWord target={TARGET} onProposed={jest.fn()} onClose={jest.fn()} />);
      expect(root.findAllByType(require('react-native').KeyboardAvoidingView)).toHaveLength(0);
      press(root, 'inline-word-option-else');
      expect(flat(host(root, 'inline-word-own').props.style)).toMatchObject({ borderRadius: 9, borderColor: panel().line, color: panel().text });
    });
  });
});
