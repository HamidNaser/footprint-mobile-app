/**
 * Feature 055 (specs/055-settings-and-account, User Story 2, T011, FR-009/FR-010): the phone's
 * Help screen, reached from Settings' About group.
 *
 * Same seven questions and answers as the web `HelpPage` (055 T006/T008) -- they must read
 * identically on both platforms. `config/support.js`'s `SUPPORT_EMAIL` is the one place the
 * support address lives; "Still stuck?" and "Email us" show only when it is a non-empty string
 * (Acceptance Scenario 1 of US2), never a button pointing at no address.
 */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

// A plain mutable object, mutated per-test below -- `SUPPORT_EMAIL` is read at render time
// (every call of HelpScreen()), so changing this property before each render is enough; no
// module reset is needed.
jest.mock('../../config/support', () => ({ SUPPORT_EMAIL: '' }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Linking } from 'react-native';

import HelpScreen from '../HelpScreen';
const supportConfig = require('../../config/support');

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const allText = (r) => leaves(r.toJSON()).join('');

const QA = [
  [
    'How do I add a memory?',
    'Open your Journal and add a memory for the day. On the phone, use the add button.',
  ],
  ['How do I bring in old photos?', 'Open Settings and choose "Import photos".'],
  [
    'Who can see my memories?',
    'Only the people you choose. Each memory shows who can see it. On the web, open Settings, ' +
      'then Sharing, to change it; on the phone, tap the small icon beside the pencil on the ' +
      "memory's card in your Journal. To make or manage groups on the phone, open Settings, " +
      'then Sharing, then Groups.',
  ],
  [
    'How do I add my family?',
    'Open Family and choose "Invite family." Add someone already on FootPrint by their email ' +
      "or FootPrint ID, or send them an invitation if they're not.",
  ],
  ['I forgot my password.', 'On the sign-in screen, choose "Forgot password?" and follow the email.'],
  ['How do I change my password?', 'Settings, then Security (on the phone: Change password).'],
  ['How do I delete my account?', 'Settings, then Privacy (on the phone: Delete my account).'],
];

async function mount(navigation = { goBack: jest.fn() }) {
  let r;
  await act(async () => {
    r = renderer.create(<HelpScreen navigation={navigation} />);
  });
  return r;
}

describe('HelpScreen (055 T011)', () => {
  beforeEach(() => {
    supportConfig.SUPPORT_EMAIL = '';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the title and all seven questions and answers verbatim', async () => {
    const r = await mount();
    const text = allText(r);

    expect(text).toContain('Help');
    for (const [question, answer] of QA) {
      expect(text).toContain(question);
      expect(text).toContain(answer);
    }
  });

  it('hides "Still stuck?" and "Email us" when no support address is set', async () => {
    const r = await mount();
    const text = allText(r);

    expect(text).not.toContain('Still stuck?');
    expect(text).not.toContain('Email us');
  });

  it('shows "Still stuck?" and an "Email us" button that opens a mailto link when set', async () => {
    supportConfig.SUPPORT_EMAIL = 'help@footprint.app';
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const r = await mount();
    const text = allText(r);

    expect(text).toContain('Still stuck?');
    expect(text).toContain('Email us');

    const emailUs = r.root.findByProps({ testID: 'email-us' });
    await act(async () => { emailUs.props.onPress(); });
    expect(Linking.openURL).toHaveBeenCalledWith('mailto:help@footprint.app');
  });

  it('goes back to Settings', async () => {
    const goBack = jest.fn();
    const r = await mount({ goBack });

    const back = r.root.findByProps({ testID: 'back' });
    await act(async () => { back.props.onPress(); });
    expect(goBack).toHaveBeenCalled();
  });
});
