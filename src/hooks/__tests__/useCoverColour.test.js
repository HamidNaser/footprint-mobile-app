// 084 T007: the cover colour a frame draws with. Always a hex; never blocks drawing; makes no
// request by itself (the colour is refreshed by the screens that need it, not by reading it).
import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { CoverColourService } from '../../services/CoverColourService';
import { FALLBACK_COVER_COLOUR } from '../../theme/coverColour';
import { useCoverColour } from '../useCoverColour';

let mockUser = { id: 'u-1' };
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const HEX = /^#[0-9a-f]{6}$/i;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

let cached;
let listeners;
let resolveLoad;

const Probe = ({ sink }) => {
  sink.value = useCoverColour();
  sink.renders = (sink.renders || 0) + 1;
  return null;
};
const mount = async (sink) => {
  let tree;
  await act(async () => { tree = renderer.create(<Probe sink={sink} />); });
  return tree;
};

beforeEach(() => {
  mockUser = { id: 'u-1' };
  cached = { owner: 'u-1', colour: null };
  listeners = new Set();
  resolveLoad = null;
  Object.values(CoverColourService).forEach((fn) => fn.mockReset?.());
  CoverColourService.getCachedColour.mockImplementation((owner) => (owner && owner === cached.owner ? cached.colour : null));
  CoverColourService.addListener.mockImplementation((cb) => { listeners.add(cb); return () => listeners.delete(cb); });
  CoverColourService.loadCached.mockImplementation(async () => {});
  CoverColourService.refresh.mockImplementation(async () => null);
});

describe('useCoverColour (084 T007)', () => {
  it('the fallback hex when nothing is cached', async () => {
    const sink = {};
    await mount(sink);
    expect(sink.value).toBe(FALLBACK_COVER_COLOUR);
    expect(sink.value).toMatch(HEX);
    expect(FALLBACK_COVER_COLOUR).toBe('#2874d9'); // lookColours('#2B7DE9').button
  });

  it('the cached colour for the signed-in account', async () => {
    cached.colour = '#6a2c09';
    const sink = {};
    await mount(sink);
    expect(sink.value).toBe('#6a2c09');
  });

  it('the fallback for another account\'s cache, and when nobody is signed in', async () => {
    cached = { owner: 'someone-else', colour: '#6a2c09' };
    const sink = {};
    await mount(sink);
    expect(sink.value).toBe(FALLBACK_COVER_COLOUR);
    mockUser = null;
    const sink2 = {};
    await mount(sink2);
    expect(sink2.value).toBe(FALLBACK_COVER_COLOUR);
  });

  it('never blocks drawing: a colour at the first render while the local read is still pending', async () => {
    CoverColourService.loadCached.mockImplementation(() => new Promise((r) => { resolveLoad = r; }));
    const sink = {};
    await mount(sink);
    expect(sink.value).toMatch(HEX);
    cached.colour = '#98582c';
    await act(async () => { resolveLoad(); });
    expect(sink.value).toBe('#98582c');
  });

  it('updates when the colour changes, and again when it is wiped', async () => {
    const sink = {};
    await mount(sink);
    cached.colour = '#1f4ba0';
    await act(async () => { listeners.forEach((l) => l('#1f4ba0')); });
    expect(sink.value).toBe('#1f4ba0');
    cached.colour = null;
    await act(async () => { listeners.forEach((l) => l(null)); });
    expect(sink.value).toBe(FALLBACK_COVER_COLOUR);
  });

  it('makes no request by itself: only the local read, never a refresh', async () => {
    const sink = {};
    await mount(sink);
    await flush();
    expect(CoverColourService.loadCached).toHaveBeenCalled();
    expect(CoverColourService.refresh).not.toHaveBeenCalled();
  });

  it('survives a failed local read', async () => {
    CoverColourService.loadCached.mockRejectedValue(new Error('disk'));
    const sink = {};
    await mount(sink);
    await flush();
    expect(sink.value).toBe(FALLBACK_COVER_COLOUR);
  });

  it('stops listening when unmounted', async () => {
    const tree = await mount({});
    expect(listeners.size).toBe(1);
    act(() => tree.unmount());
    expect(listeners.size).toBe(0);
  });
});
