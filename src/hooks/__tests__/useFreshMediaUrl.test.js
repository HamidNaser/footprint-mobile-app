/** 049 T016 (FR-007, US2-AS4): the address a video or voice note plays. */
jest.mock('../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn() } }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { MediaApi } from '../../api/MediaApi';
import { useFreshMediaUrl } from '../useFreshMediaUrl';

global.IS_REACT_ACT_ENVIRONMENT = true;

const STORED = 'https://cdn/old.mp4?sig=dead';
const FRESH = 'https://cdn/new.mp4?sig=live';

function run(props) {
  const out = { current: undefined, renders: 0 };
  const Probe = (p) => { out.current = useFreshMediaUrl(p); out.renders += 1; return null; };
  let tree;
  act(() => { tree = renderer.create(<Probe {...props} />); });
  return { out, tree, Probe };
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => MediaApi.getMedia.mockReset());

it('plays the file on the phone, and asks nothing', async () => {
  const { out } = run({ mediaId: 'm1', storedUrl: STORED, localUri: 'file:///a.mp4', isOwn: true });
  await flush();
  expect(out.current).toBe('file:///a.mp4');
  expect(MediaApi.getMedia).not.toHaveBeenCalled();
});

it('own media with an id and no file: null while asking, then the fresh address', async () => {
  let resolve;
  MediaApi.getMedia.mockReturnValue(new Promise((r) => { resolve = r; }));
  const { out } = run({ mediaId: 'm1', storedUrl: STORED, isOwn: true });
  expect(out.current).toBeNull();
  await act(async () => { resolve({ id: 'm1', url: FRESH }); });
  await flush();
  expect(out.current).toBe(FRESH);
  expect(MediaApi.getMedia).toHaveBeenCalledTimes(1);
  expect(MediaApi.getMedia).toHaveBeenCalledWith('m1');
});

it('falls back to the stored address when the ask fails', async () => {
  MediaApi.getMedia.mockRejectedValue(new Error('offline'));
  const { out } = run({ mediaId: 'm1', storedUrl: STORED, isOwn: true });
  await flush();
  expect(out.current).toBe(STORED);
});

it('falls back to the stored address when the answer has no url', async () => {
  MediaApi.getMedia.mockResolvedValue({ id: 'm1' });
  const { out } = run({ mediaId: 'm1', storedUrl: STORED, isOwn: true });
  await flush();
  expect(out.current).toBe(STORED);
});

it('is the stored address for media that is not one\'s own, without asking', async () => {
  const { out } = run({ mediaId: 'm1', storedUrl: STORED, isOwn: false });
  await flush();
  expect(out.current).toBe(STORED);
  expect(MediaApi.getMedia).not.toHaveBeenCalled();
});

it('is the stored address when there is no media id, without asking', async () => {
  const { out } = run({ mediaId: null, storedUrl: STORED, isOwn: true });
  await flush();
  expect(out.current).toBe(STORED);
  expect(MediaApi.getMedia).not.toHaveBeenCalled();
});

it('does not set state when unmounted mid-fetch', async () => {
  let resolve;
  MediaApi.getMedia.mockReturnValue(new Promise((r) => { resolve = r; }));
  const err = jest.spyOn(console, 'error').mockImplementation(() => {});
  const { out, tree } = run({ mediaId: 'm1', storedUrl: STORED, isOwn: true });
  const rendersBefore = out.renders;
  act(() => { tree.unmount(); });
  await act(async () => { resolve({ url: FRESH }); });
  await flush();
  expect(out.renders).toBe(rendersBefore);
  expect(err).not.toHaveBeenCalled();
  err.mockRestore();
});

it('asks again for a different media id', async () => {
  MediaApi.getMedia.mockImplementation(async (id) => ({ url: `https://cdn/${id}` }));
  const { out, tree, Probe } = run({ mediaId: 'a', storedUrl: STORED, isOwn: true });
  await flush();
  expect(out.current).toBe('https://cdn/a');
  act(() => { tree.update(<Probe mediaId="b" storedUrl={STORED} isOwn />); });
  expect(out.current).toBeNull();
  await flush();
  expect(out.current).toBe('https://cdn/b');
});
