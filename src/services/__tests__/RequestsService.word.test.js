/** 039 T056 -- word changes: propose, confirm, decline, withdraw, and finding the link (contracts/users-requests-api.md, Word changes). */
import { proposeWord, confirmProposal, declineProposal, withdrawProposal, findFamilyLink, findFriendLinkId } from '../RequestsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});
beforeEach(() => { global.fetch = jest.fn(); });

it('proposeWord POSTs the word to family/{linkId}/propose', async () => {
  global.fetch.mockResolvedValue(reply(200, { status: 'proposed' }));
  await proposeWord('l 1', { relationship: 'StepParent' }, 'tok');
  const [url, opts] = global.fetch.mock.calls[0];
  expect(url).toMatch(/\/users\/me\/family\/l%201\/propose$/);
  expect(opts.method).toBe('POST');
  expect(JSON.parse(opts.body)).toEqual({ relationship: 'StepParent' });
  expect(opts.headers.Authorization).toBe('Bearer tok');
});

it('confirmProposal POSTs to proposal/confirm; a 400 word_required rejects with its code', async () => {
  global.fetch.mockResolvedValue(reply(200, {}));
  await confirmProposal('l1', {}, 'tok');
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/users\/me\/family\/l1\/proposal\/confirm$/);
  global.fetch.mockResolvedValue(reply(400, { code: 'word_required' }));
  await expect(confirmProposal('l1', {}, 'tok')).rejects.toMatchObject({ status: 400, code: 'word_required' });
});

it('declineProposal and withdrawProposal POST with no body needed and resolve on 204', async () => {
  global.fetch.mockResolvedValue(reply(204));
  await expect(declineProposal('l1', 'tok')).resolves.toBeUndefined();
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/family\/l1\/proposal\/decline$/);
  await expect(withdrawProposal('l1', 'tok')).resolves.toBeUndefined();
  expect(global.fetch.mock.calls[1][0]).toMatch(/\/family\/l1\/proposal\/withdraw$/);
});

it('findFamilyLink finds the confirmed link to a person with the own waiting proposal, or null', async () => {
  global.fetch.mockResolvedValue(reply(200, { links: [{ id: 'a', relatedUser: { id: 'u1' } }, { id: 'b', relatedUser: { id: 'u2' }, proposedRelationship: 'StepParent', proposedCustomLabel: null }] }));
  expect(await findFamilyLink('u2', 'tok')).toEqual({ id: 'b', proposedRelationship: 'StepParent', proposedCustomLabel: null });
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/users\/me\/family\?status=Accepted$/);
  expect(await findFamilyLink('u9', 'tok')).toBeNull();
});

it('findFamilyLink rejects when the links cannot be read (never a guess)', async () => {
  global.fetch.mockResolvedValue(reply(503, { code: 'relationships_unavailable' }));
  await expect(findFamilyLink('u2', 'tok')).rejects.toMatchObject({ status: 503 });
});

it('findFriendLinkId finds the confirmed friend link to a person, or null', async () => {
  global.fetch.mockResolvedValue(reply(200, { links: [{ id: 'f1', friend: { id: 'u1' } }, { id: 'f2', friend: { id: 'u2' } }] }));
  expect(await findFriendLinkId('u2', 'tok')).toBe('f2');
  expect(global.fetch.mock.calls[0][0]).toMatch(/\/users\/me\/friends\?status=Accepted$/);
  expect(await findFriendLinkId('u9', 'tok')).toBeNull();
});
