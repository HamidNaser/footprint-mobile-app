/**
 * 086 T011: Choose people's grid -- family + friends + past, without the reader, only people with
 * memories, newest first then name; first names; error with retry, never a partial grid.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../api/AuthorSummaryApi', () => ({ getAuthorSummaries: jest.fn() }));

const { getAuthorSummaries } = require('../../../api/AuthorSummaryApi');
const { usePeopleSummaries, displayNames } = require('../usePeopleSummaries');

let latest;
function Probe({ lists }) {
  latest = usePeopleSummaries(lists);
  return null;
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const mount = async (lists) => {
  let tree;
  await act(async () => { tree = renderer.create(<Probe lists={lists} />); });
  await flush();
  return tree;
};
const s = (count, newestDate, name) => ({
  count, newestDate, newestDatePrecision: 'day', name, avatarUrl: null,
});
const LISTS = { self: 'me', family: ['f1', 'me'], friends: ['g1', 'f1'], past: ['p1'] };

beforeEach(() => getAuthorSummaries.mockReset());

describe('usePeopleSummaries', () => {
  it('is loading, then ready with the union without self, asked once', async () => {
    getAuthorSummaries.mockResolvedValue({
      f1: s(2, '2026-12-01', 'Fay Fox'), g1: s(1, '2026-12-02', 'Gus Gray'), p1: s(3, '2026-11-01', 'Pat Poe'),
    });
    let tree;
    await act(async () => { tree = renderer.create(<Probe lists={LISTS} />); });
    expect(getAuthorSummaries).toHaveBeenCalledTimes(1);
    expect(getAuthorSummaries.mock.calls[0][0].sort()).toEqual(['f1', 'g1', 'p1']);
    await flush();
    expect(latest.status).toBe('ready');
    expect(latest.people.map((p) => p.id)).toEqual(['g1', 'f1', 'p1']);
    act(() => { tree.unmount(); });
  });

  it('is loading before the answer arrives', async () => {
    getAuthorSummaries.mockReturnValue(new Promise(() => {}));
    await mount(LISTS);
    expect(latest.status).toBe('loading');
    expect(latest.people).toBeNull();
  });

  it('drops people with no memories and anyone the summaries do not answer for', async () => {
    getAuthorSummaries.mockResolvedValue({ f1: s(0, null, 'Fay Fox'), g1: s(1, '2026-12-02', 'Gus Gray') });
    await mount(LISTS);
    expect(latest.status).toBe('ready');
    expect(latest.people.map((p) => p.id)).toEqual(['g1']);
  });

  it('orders newest first, then by name', async () => {
    getAuthorSummaries.mockResolvedValue({
      f1: s(1, '2026-12-01', 'Zed Zee'), g1: s(1, '2026-12-01', 'Amy Ash'), p1: s(1, '2026-12-05', 'Mid Moe'),
    });
    await mount(LISTS);
    expect(latest.people.map((p) => p.id)).toEqual(['p1', 'g1', 'f1']);
  });

  it('shows first names, adding the last initial only when two share a first name', async () => {
    getAuthorSummaries.mockResolvedValue({
      f1: s(1, '2026-12-03', 'Sam Lee'), g1: s(1, '2026-12-02', 'Sam Park'), p1: s(1, '2026-12-01', 'Ann Fox'),
    });
    await mount(LISTS);
    expect(latest.people.map((p) => p.label)).toEqual(['Sam L.', 'Sam P.', 'Ann']);
  });

  it('is an error with no grid when the call fails, and retry loads it again', async () => {
    getAuthorSummaries.mockRejectedValueOnce(new Error('404'));
    await mount(LISTS);
    expect(latest.status).toBe('error');
    expect(latest.people).toBeNull();
    getAuthorSummaries.mockResolvedValue({ g1: s(1, '2026-12-02', 'Gus Gray') });
    await act(async () => { latest.retry(); });
    await flush();
    expect(latest.status).toBe('ready');
    expect(latest.people.map((p) => p.id)).toEqual(['g1']);
  });

  it('is ready and empty, without a call, when nobody is connected', async () => {
    await mount({ self: 'me', family: ['me'], friends: [], past: [] });
    expect(getAuthorSummaries).not.toHaveBeenCalled();
    expect(latest.status).toBe('ready');
    expect(latest.people).toEqual([]);
  });

  it('does not reload for the same people in a new array', async () => {
    getAuthorSummaries.mockResolvedValue({ g1: s(1, '2026-12-02', 'Gus Gray') });
    const tree = await mount({ self: 'me', family: [], friends: ['g1'], past: [] });
    await act(async () => { tree.update(<Probe lists={{ self: 'me', family: [], friends: ['g1'], past: [] }} />); });
    expect(getAuthorSummaries).toHaveBeenCalledTimes(1);
  });
});

describe('displayNames', () => {
  it('uses the first name alone, and Unknown for no name', () => {
    expect(displayNames([{ id: 'a', name: null }, { id: 'b', name: 'Cy Dee' }])).toEqual(['Unknown', 'Cy']);
  });
});
