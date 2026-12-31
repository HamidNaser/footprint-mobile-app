/**
 * 068 T027 -- PhotosSheet: the phone's "Photos" bottom sheet (FR-010, FR-011).
 *
 * Opened from the Journal's photos control (prototype
 * `08-phone-photos-list-final.jpg`), it offers exactly two rows -- **Import photos** and
 * **Share photos** -- and, per FR-011, **never** a Themes row (the web app's Themes feature has
 * no phone equivalent in this release). US2.2 is the short list itself; US2.3 is each row opening
 * its own next step (Import photos -> the existing Import screen; Share photos -> step 1 of
 * sharing) -- which this component reports upward rather than performing itself, the same split
 * `CalendarSheet` uses for `onPick`/`onClose`.
 *
 * It is deliberately much simpler than `AddSomeoneSheet` (no form, nothing to type), but follows
 * that component's bottom-sheet shell: `Modal` + a backdrop `TouchableOpacity` that closes on
 * press + `SafeAreaView` + a sheet `View` with a handle.
 *
 * The one piece of behaviour: the Edge Case "No connection: Share photos says a connection is
 * needed." Offline detection follows the pattern already used for this exact wording in
 * `EngagementSection`/`JournalEntryCard` (`NetworkMonitor.isOffline()`/`isOnline()`, read through a
 * small hook subscribed via `NetworkMonitor.addListener`) rather than inventing a new mechanism.
 * The edge case names Share photos only, so Import photos is checked to still work offline.
 *
 * Assumed contract for the not-yet-written component (pinned here so T028's implementation has a
 * fixed target): `PhotosSheet({ visible, onClose, onImportPhotos, onSharePhotos })`, naming
 * consistent with `AddSomeoneSheet`'s `onClose`/`onSendInvitation`. testIDs: `photos-sheet`
 * (the sheet body, present only while `visible`), `photos-sheet-backdrop`, `photos-sheet-import`,
 * `photos-sheet-share`.
 */

jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('../../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import PhotosSheet from '../PhotosSheet';
import { NetworkMonitor } from '../../../sync/NetworkMonitor';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (t) => t.root.findAllByType(Text).map(textOf);
const allText = (t) => texts(t).join(' | ');
const byId = (t, id) => t.root.findByProps({ testID: id });
const has = (t, id) => t.root.findAllByProps({ testID: id }).length > 0;
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

async function mount(props = {}) {
  let t;
  await act(async () => {
    t = renderer.create(
      <PhotosSheet
        visible
        onClose={jest.fn()}
        onImportPhotos={jest.fn()}
        onSharePhotos={jest.fn()}
        {...props}
      />,
    );
  });
  return t;
}
const pressId = async (t, id) => { await act(async () => byId(t, id).props.onPress()); await flush(); };

beforeEach(() => {
  NetworkMonitor.isOffline.mockReturnValue(false);
  NetworkMonitor.isOnline.mockReturnValue(true);
});

describe('PhotosSheet content (FR-010, FR-011, US2.2): two rows, no Themes', () => {
  it('shows Import photos and Share photos', async () => {
    const t = await mount();
    const all = texts(t);
    expect(all).toContain('Import photos');
    expect(all).toContain('Share photos');
  });

  it('never shows a Themes row (FR-011 -- the web Themes feature has no phone equivalent here)', async () => {
    const t = await mount();
    expect(allText(t)).not.toMatch(/themes/i);
  });

  it('renders nothing when not visible', async () => {
    const t = await mount({ visible: false });
    expect(has(t, 'photos-sheet')).toBe(false);
  });
});

describe('each row calls its own handler (US2.3)', () => {
  it('Import photos calls onImportPhotos, not onSharePhotos', async () => {
    const onImportPhotos = jest.fn();
    const onSharePhotos = jest.fn();
    const t = await mount({ onImportPhotos, onSharePhotos });
    await pressId(t, 'photos-sheet-import');
    expect(onImportPhotos).toHaveBeenCalledTimes(1);
    expect(onSharePhotos).not.toHaveBeenCalled();
  });

  it('Share photos calls onSharePhotos, not onImportPhotos, while online', async () => {
    const onImportPhotos = jest.fn();
    const onSharePhotos = jest.fn();
    const t = await mount({ onImportPhotos, onSharePhotos });
    await pressId(t, 'photos-sheet-share');
    expect(onSharePhotos).toHaveBeenCalledTimes(1);
    expect(onImportPhotos).not.toHaveBeenCalled();
  });
});

describe('the sheet closes on the backdrop', () => {
  it('tapping the backdrop calls onClose', async () => {
    const onClose = jest.fn();
    const t = await mount({ onClose });
    await pressId(t, 'photos-sheet-backdrop');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('offline: Share photos says a connection is needed (Edge Case)', () => {
  beforeEach(() => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    NetworkMonitor.isOnline.mockReturnValue(false);
  });

  it('does not call onSharePhotos and shows a connection-needed note', async () => {
    const onSharePhotos = jest.fn();
    const t = await mount({ onSharePhotos });
    await pressId(t, 'photos-sheet-share');
    expect(onSharePhotos).not.toHaveBeenCalled();
    expect(allText(t)).toMatch(/connection is needed/i);
  });

  // The edge case names Share photos only -- Import photos (reading the device's own library)
  // needs no network and must keep working.
  it('Import photos still works offline', async () => {
    const onImportPhotos = jest.fn();
    const t = await mount({ onImportPhotos });
    await pressId(t, 'photos-sheet-import');
    expect(onImportPhotos).toHaveBeenCalledTimes(1);
  });

  it('does not show the connection-needed note while online', async () => {
    NetworkMonitor.isOffline.mockReturnValue(false);
    NetworkMonitor.isOnline.mockReturnValue(true);
    const t = await mount();
    expect(allText(t)).not.toMatch(/connection is needed/i);
  });
});
