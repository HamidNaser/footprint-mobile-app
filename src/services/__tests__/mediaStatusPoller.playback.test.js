// 062 T019: a video item carries `playback`; a playback watcher stays while it is `preparing`.
jest.mock('../../api/MediaApi', () => ({ MediaApi: { status: jest.fn() } }));

import { createMediaStatusPoller } from '../mediaStatusPoller';

const ready = (id) => ({
  id,
  status: 'ready',
  updatedAt: 't1',
  gridUrl: `https://cdn/${id}/grid.webp`,
  displayUrl: `https://cdn/${id}/display.webp`,
});

describe('mediaStatusPoller video playback (062)', () => {
  let status;
  let poller;
  const video = (id, playback) => ({ ...ready(id), ...(playback ? { playback } : {}) });

  beforeEach(() => {
    jest.useFakeTimers();
    status = jest.fn();
    poller = createMediaStatusPoller({ status });
  });
  afterEach(() => {
    poller.stop();
    jest.useRealTimers();
  });

  it('keeps watching a ready video while its playback is preparing, and delivers each state', async () => {
    const cb = jest.fn();
    poller.watch('v1', cb, { playback: true });
    status
      .mockResolvedValueOnce({ items: [video('v1', { status: 'preparing' })], partial: false })
      .mockResolvedValueOnce({ items: [video('v1', { status: 'ready', url: 'https://cdn/v1/play.mp4' })], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0].playback).toEqual({ status: 'preparing' });
    await jest.advanceTimersByTimeAsync(3000);
    expect(status).toHaveBeenCalledTimes(2);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(cb.mock.calls[1][0].playback.url).toBe('https://cdn/v1/play.mp4');
    await jest.advanceTimersByTimeAsync(60000); // nothing left preparing: polling stops
    expect(status).toHaveBeenCalledTimes(2);
  });

  it('delivers an item with no playback once and stops', async () => {
    const cb = jest.fn();
    poller.watch('v1', cb, { playback: true });
    status.mockResolvedValue({ items: [video('v1', null)], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(60000);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it('delivers a failed playback and stops', async () => {
    const cb = jest.fn();
    poller.watch('v1', cb, { playback: true });
    status.mockResolvedValue({ items: [video('v1', { status: 'failed', failureReason: 'corrupt' })], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(cb.mock.calls[0][0].playback.status).toBe('failed');
    await jest.advanceTimersByTimeAsync(60000);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it('tells a picture watcher its poster is ready while the playback watcher keeps waiting', async () => {
    const pic = jest.fn();
    const play = jest.fn();
    poller.watch('v1', pic);
    poller.watch('v1', play, { playback: true });
    status.mockResolvedValue({ items: [video('v1', { status: 'preparing' })], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(pic).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(3000);
    expect(status).toHaveBeenCalledTimes(2);
    expect(pic).toHaveBeenCalledTimes(1);
  });

  it('tells a playback watcher the video is unavailable when the server omits it', async () => {
    const cb = jest.fn();
    poller.watch('v1', cb, { playback: true });
    status.mockResolvedValue({ items: [], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(cb).toHaveBeenCalledWith({ id: 'v1', status: 'unavailable' });
  });

  it('unwatch removes a playback watcher', async () => {
    const cb = jest.fn();
    poller.watch('v1', cb, { playback: true });
    poller.unwatch('v1', cb);
    await jest.advanceTimersByTimeAsync(60000);
    expect(status).not.toHaveBeenCalled();
  });

  it('a photo watcher (no playback option) is still told once and dropped', async () => {
    const cb = jest.fn();
    poller.watch('p1', cb);
    status.mockResolvedValue({ items: [ready('p1')], partial: false });
    await jest.advanceTimersByTimeAsync(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(60000);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it('after the playback watchers leave, the picture path does not see a phantom change', async () => {
    const pic = jest.fn();
    poller.watch('v1', pic);
    poller.watch('v1', jest.fn(), { playback: true });
    // pending: the picture watcher stays, the playback watcher leaves (nothing preparing)
    status.mockResolvedValue({ items: [{ id: 'v1', status: 'pending', updatedAt: 't1' }], partial: false });
    await jest.advanceTimersByTimeAsync(2000); // tick 1
    await jest.advanceTimersByTimeAsync(2000); // tick 2: nothing changed
    expect(status).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(2500); // a phantom change would call again at +2000
    expect(status).toHaveBeenCalledTimes(2);
  });
});
