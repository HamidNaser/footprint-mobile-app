import React from 'react';
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
const render = (el) => { let r; act(() => { r = create(el); }); return r; };
import { TimelineVariantProvider, useTimelineVariant } from '../TimelineVariant';

const PARTS = {
  FaceRow: () => null,
  GenerationRow: () => null,
  CompareRow: () => null,
  MediaTabs: () => null,
  Header: () => null,
  Tabs: () => null,
  headingStyle: { fontSize: 1 },
  noticeStyle: { fontSize: 2 },
};

let latest;
function Probe() {
  latest = useTimelineVariant();
  return <Text style={{ color: 'black' }}>probe</Text>;
}

describe('TimelineVariant', () => {
  beforeEach(() => { latest = undefined; });

  it('is null without a provider (Classic)', () => {
    render(<Probe />);
    expect(latest).toBeNull();
  });

  it('gives the contract keys inside the provider', () => {
    render(<TimelineVariantProvider parts={PARTS}><Probe /></TimelineVariantProvider>);
    for (const k of Object.keys(PARTS)) expect(latest[k]).toBe(PARTS[k]);
    expect(typeof latest.lastOpened).toBe('function');
    expect(typeof latest.markOpened).toBe('function');
    expect(typeof latest.syncLine).toBe('function');
  });

  it('keeps nothing opened at first and marks per tab', () => {
    render(<TimelineVariantProvider parts={PARTS}><Probe /></TimelineVariantProvider>);
    expect(latest.lastOpened('generations')).toBeNull();
    act(() => latest.markOpened('generations', 1990));
    expect(latest.lastOpened('generations')).toBe(1990);
    expect(latest.lastOpened('sameYear')).toBeNull();
    expect(latest.lastOpened('sameAge')).toBeNull();
    act(() => latest.markOpened('sameAge', 7));
    expect(latest.lastOpened('sameAge')).toBe(7);
    expect(latest.lastOpened('generations')).toBe(1990);
  });

  it('syncLine clears only that tab when the key changes', () => {
    render(<TimelineVariantProvider parts={PARTS}><Probe /></TimelineVariantProvider>);
    act(() => { latest.markOpened('sameYear', 2001); latest.markOpened('sameAge', 5); });
    act(() => latest.syncLine('sameYear', 'a'));
    expect(latest.lastOpened('sameYear')).toBe(2001);
    act(() => latest.syncLine('sameYear', 'a'));
    expect(latest.lastOpened('sameYear')).toBe(2001);
    act(() => latest.syncLine('sameYear', 'b'));
    expect(latest.lastOpened('sameYear')).toBeNull();
    expect(latest.lastOpened('sameAge')).toBe(5);
  });

  it('ignores an empty key', () => {
    render(<TimelineVariantProvider parts={PARTS}><Probe /></TimelineVariantProvider>);
    act(() => latest.syncLine('generations', 'a'));
    act(() => latest.markOpened('generations', 1980));
    for (const empty of [null, undefined, '']) {
      act(() => latest.syncLine('generations', empty));
      expect(latest.lastOpened('generations')).toBe(1980);
    }
    act(() => latest.syncLine('generations', 'a'));
    expect(latest.lastOpened('generations')).toBe(1980);
  });

  it('keeps function identities stable across renders', () => {
    render(<TimelineVariantProvider parts={PARTS}><Probe /></TimelineVariantProvider>);
    const { markOpened, syncLine } = latest;
    act(() => latest.markOpened('sameAge', 3));
    expect(latest.markOpened).toBe(markOpened);
    expect(latest.syncLine).toBe(syncLine);
  });
});
