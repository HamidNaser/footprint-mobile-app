/** 039 T065 -- confirmClaim and rejectClaim. */
global.fetch = jest.fn();
import { confirmClaim, rejectClaim } from '../RequestsService';

beforeEach(() => { fetch.mockReset(); });

it('confirmClaim POSTs the word to invitations/{id}/confirm', async () => {
  fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  await confirmClaim('k 1', { relationship: 'Parent' }, 'tok');
  const [url, opts] = fetch.mock.calls[0];
  expect(url).toMatch(/\/users\/me\/invitations\/k%201\/confirm$/);
  expect(opts.method).toBe('POST');
  expect(JSON.parse(opts.body)).toEqual({ relationship: 'Parent' });
});

it('rejectClaim POSTs to invitations/{id}/reject and resolves on 204', async () => {
  fetch.mockResolvedValue({ ok: true, status: 204 });
  await expect(rejectClaim('k1', 'tok')).resolves.toBeUndefined();
  expect(fetch.mock.calls[0][0]).toMatch(/\/users\/me\/invitations\/k1\/reject$/);
});

it('confirmClaim rejects with the code (word_required)', async () => {
  fetch.mockResolvedValue({ ok: false, status: 400, json: async () => ({ code: 'word_required' }) });
  await expect(confirmClaim('k1', {}, 'tok')).rejects.toMatchObject({ status: 400, code: 'word_required' });
});
