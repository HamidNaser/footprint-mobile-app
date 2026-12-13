/**
 * 039 final review items 5 and 6: on a 390x844 phone the word list must never push the sheet's buttons off screen.
 * The sheet is bounded (the safe-area wrapper and the list may shrink inside the sheet's maxHeight) and the list
 * scrolls, with the buttons kept below it, outside the scrolling part. The invite-link sheet says how a link works.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, { ...r, testID: r.testID ?? 'safe-area' }, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../services/RequestsService', () => ({ createLink: jest.fn(), sendFamily: jest.fn(), sendFriend: jest.fn() }));

import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import InviteLinkSheet from '../InviteLinkSheet';
import AddSomeoneSheet from '../AddSomeoneSheet';
import { INVITE_LINK_RULES_TEXT } from '../requestsWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
let t;
const mount = async (el) => { await act(async () => { t = renderer.create(el); }); return t; };
afterEach(() => { act(() => t.unmount()); });

const scroller = () => t.root.findByType(ScrollView);
const insideScroll = (id) => scroller().findAll((n) => n.props?.testID === id).length > 0;
const onScreen = (id) => t.root.findAll((n) => n.props?.testID === id).length > 0;
const flat = (style) => StyleSheet.flatten(style) || {};

describe('InviteLinkSheet', () => {
  it.each(['family', 'friend'])('%s: Send invitation, Skip and Cancel stay below the scrolling list', async (kind) => {
    await mount(<InviteLinkSheet visible kind={kind} accessToken="tok" senderName="Lina" onClose={jest.fn()} />);
    ['invite-link-send', 'invite-link-skip', 'invite-link-cancel'].forEach((id) => {
      expect(onScreen(id)).toBe(true);
      expect(insideScroll(id)).toBe(false);
    });
    expect(insideScroll('invite-link-word-Parent') || insideScroll('invite-link-category-Close')).toBe(true);
  });

  it('the list may shrink inside the bounded sheet', async () => {
    await mount(<InviteLinkSheet visible kind="family" accessToken="tok" senderName="Lina" onClose={jest.fn()} />);
    expect(flat(t.root.findByProps({ testID: 'invite-link-sheet' }).props.style).maxHeight).toBe('90%');
    expect(flat(t.root.findAll((n) => n.props?.testID === 'safe-area')[0].props.style).flexShrink).toBe(1);
    expect(flat(scroller().props.style).flexShrink).toBe(1);
  });

  it('says how the link works (prototype invite-link)', async () => {
    await mount(<InviteLinkSheet visible kind="family" accessToken="tok" senderName="Lina" onClose={jest.fn()} />);
    expect(INVITE_LINK_RULES_TEXT).toBe('It works once and lasts 7 days. You confirm who opened it.');
    expect(t.root.findAllByType(Text).map(textOf)).toContain(INVITE_LINK_RULES_TEXT);
  });
});

describe('AddSomeoneSheet', () => {
  it('with the word list open, Send request and Cancel stay below the scrolling part', async () => {
    await mount(<AddSomeoneSheet visible kind="family" accessToken="tok" senderName="Lina" onClose={jest.fn()} onSendInvitation={jest.fn()} />);
    await act(async () => t.root.findByProps({ testID: 'add-someone-word' }).props.onPress());
    expect(insideScroll('add-someone-word-Parent')).toBe(true);
    ['add-someone-send', 'add-someone-cancel'].forEach((id) => {
      expect(onScreen(id)).toBe(true);
      expect(insideScroll(id)).toBe(false);
    });
    expect(flat(t.root.findAll((n) => n.props?.testID === 'safe-area')[0].props.style).flexShrink).toBe(1);
    expect(flat(scroller().props.style).flexShrink).toBe(1);
  });
});
