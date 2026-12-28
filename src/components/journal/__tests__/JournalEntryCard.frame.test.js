/**
 * 090 T002 (FR-019): the optional `frame={{ colors: [top, bottom], border }}` on the Journal's entry
 * card. Present: a 1px line, 10px corners, the frame's gradient, the 5% shadow (colour from the
 * theme) and 6px between cards. Absent: today's card exactly.
 */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../EngagementSection', () => ({ EngagementSection: jest.fn(() => null) }));
jest.mock('../../../services/LookService', () => {
  const svc = { getCachedLookSync: jest.fn(), addListener: jest.fn(() => () => {}) };
  return { LookService: svc, default: svc };
});
jest.mock('../../../theme/fonts', () => ({
  isFontAvailable: jest.fn(() => true),
  useFontsReady: () => 0,
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import { JournalEntryCard } from '../JournalEntryCard';
import { Gradient } from '../../../screenStyles/frame/Gradient';
import { LookProvider } from '../../../theme/LookProvider';
import { palettes } from '../../../theme/palettes';
import { LookService } from '../../../services/LookService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const NEVER_CHOSEN = Object.freeze({
  journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
});
const entry = {
  localId: 'local-1', id: 'local-1', serverId: 'server-1', userId: 'u1',
  visibility: 'family', syncStatus: 'synced', createdAt: Date.UTC(2019, 5, 3, 12, 0, 0),
  contentBlocks: [{ type: 'text', content: 'Picnic at the lake' }],
};
const FRAME = { colors: ['#111111', '#222222'], border: '#333333' };

const render = async (props = {}, theme = 'white') => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={theme}>
        <JournalEntryCard entry={entry} user={{ id: 'u1', name: 'Mira' }} currentUserId="u1" {...props} />
      </LookProvider>,
    );
  });
  return tree;
};

beforeEach(() => LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN));

const rootStyle = (tree) => StyleSheet.flatten(tree.toJSON().props.style) || {};
describe('JournalEntryCard frame', () => {
  it('draws the line, corners, shadow and spacing from the frame', async () => {
    const tree = await render({ frame: FRAME });
    const s = rootStyle(tree);
    expect(s.borderWidth).toBe(1);
    expect(s.borderColor).toBe('#333333');
    expect(s.borderRadius).toBe(10);
    expect(s.shadowColor).toBe(palettes.white.shadow);
    expect(s.shadowOpacity).toBeCloseTo(13 / 255);
    expect(s.shadowOffset).toEqual({ width: 0, height: 1 });
    expect(s.shadowRadius).toBe(3);
    expect(s.marginBottom).toBe(6);
  });

  it('draws the gradient from frame.colors, and no flat surface', async () => {
    const tree = await render({ frame: FRAME });
    const gradients = tree.root.findAllByType(Gradient);
    expect(gradients).toHaveLength(1);
    expect(gradients[0].props.colors).toEqual(['#111111', '#222222']);
    expect(rootStyle(tree).backgroundColor).toBeUndefined();
  });

  it('leaves the contents unchanged', async () => {
    const tree = await render({ frame: FRAME });
    expect(JSON.stringify(tree.toJSON())).toContain('Picnic at the lake');
  });

  it('absent, is today: no border, no gradient', async () => {
    const tree = await render();
    const s = rootStyle(tree);
    expect(s.borderWidth).toBeUndefined();
    expect(s.borderRadius).toBeUndefined();
    expect(s.marginBottom).toBeUndefined();
    expect(tree.root.findAll((n) => n.props.testID === 'frame-gradient')).toHaveLength(0);
  });
});
