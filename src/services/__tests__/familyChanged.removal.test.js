/** 072 T011 (US6) -- a removed, re-worded or re-added relationship tells the tree; the server's next answer decides who is shown. */
import { subscribeFamilyChanged } from '../familyChanged';
import { deleteFamilyLink, updateFamilyLink } from '../ProfileService';
import { sendFamily } from '../RequestsService';

const ok = (body = {}) => ({ ok: true, status: 200, json: async () => body });
const fail = (status = 500) => ({ ok: false, status, json: async () => ({}) });
let seen;
let unsubscribe;
beforeEach(() => { global.fetch = jest.fn(); seen = jest.fn(); unsubscribe = subscribeFamilyChanged(seen); });
afterEach(() => unsubscribe());

it.each([
  ['a word change', () => updateFamilyLink('t', 'L1', { relationship: 'Uncle' })],
  ['sending the request again (the add-back flow, AddSomeoneSheet)', () => sendFamily({ relatedUserIdentifier: 'u2', relationship: 'Uncle' }, 't')],
  ['removing', () => deleteFamilyLink('t', 'L1', 'wrong_person')],
])('%s tells the tree once', async (_n, run) => {
  global.fetch.mockResolvedValue(ok({}));
  await run();
  expect(seen).toHaveBeenCalledTimes(1);
});

it.each([
  ['a word change', () => updateFamilyLink('t', 'L1', { relationship: 'Uncle' })],
  ['sending the request again (the add-back flow, AddSomeoneSheet)', () => sendFamily({ relatedUserIdentifier: 'u2', relationship: 'Uncle' }, 't')],
])('a failed %s tells nobody', async (_n, run) => {
  global.fetch.mockResolvedValue(fail(500));
  await expect(run()).rejects.toBeDefined();
  expect(seen).not.toHaveBeenCalled();
});
