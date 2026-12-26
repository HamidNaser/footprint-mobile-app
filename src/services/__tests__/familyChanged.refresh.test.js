/** 072 T008 (US1.4) -- the family tree is told to re-read after a relationship is accepted, changed or removed; never after a failure. */
import { subscribeFamilyChanged } from '../familyChanged';
import {
  respondFamily, confirmProposal, declineProposal, changeMyWord, letGo, confirmClaim, rejectClaim, acceptLater,
} from '../RequestsService';
import { respondToFamilyInvitation, deleteFamilyLink } from '../ProfileService';

const ok = (body = {}) => ({ ok: true, status: 200, json: async () => body });
const fail = (status = 500) => ({ ok: false, status, json: async () => ({}) });
let seen;
let unsubscribe;
beforeEach(() => {
  global.fetch = jest.fn();
  seen = jest.fn();
  unsubscribe = subscribeFamilyChanged(seen);
});
afterEach(() => unsubscribe());

describe('a successful change tells the tree', () => {
  it.each([
    ['accepting a request', () => respondFamily('i1', { accept: true, relationship: 'Parent' }, 't')],
    ['confirming a proposed word', () => confirmProposal('L1', { relationship: 'Parent' }, 't')],
    ['confirming a claim', () => confirmClaim('c1', {}, 't')],
    ['changing the word', () => changeMyWord('r1', { relationship: 'Parent' }, 't')],
    ['letting go', () => letGo('r1', 't')],
    ['accepting later', () => acceptLater('r1', { relationship: 'Parent' }, 't')],
    ['accepting an invitation', () => respondToFamilyInvitation('t', 'i1', true)],
    ['removing a relationship', () => deleteFamilyLink('t', 'L1', 'ended')],
  ])('%s', async (_name, run) => {
    global.fetch.mockResolvedValue(ok({ status: 'connected' }));
    await run();
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

describe('nothing changed, nobody told', () => {
  it.each([
    ['declining a request', () => respondFamily('i1', { accept: false }, 't')],
    ['declining a proposal', () => declineProposal('L1', 't')],
    ['rejecting a claim', () => rejectClaim('c1', 't')],
    ['declining an invitation', () => respondToFamilyInvitation('t', 'i1', false)],
  ])('%s', async (_name, run) => {
    global.fetch.mockResolvedValue(ok({ status: 'declined' }));
    await run();
    expect(seen).not.toHaveBeenCalled();
  });

  it.each([
    ['accepting', () => respondFamily('i1', { accept: true, relationship: 'Parent' }, 't')],
    ['confirming a proposal', () => confirmProposal('L1', {}, 't')],
    ['letting go', () => letGo('r1', 't')],
    ['removing', () => deleteFamilyLink('t', 'L1')],
    ['accepting an invitation', () => respondToFamilyInvitation('t', 'i1', true)],
  ])('a failed call: %s', async (_name, run) => {
    global.fetch.mockResolvedValue(fail(500));
    await expect(run()).rejects.toBeDefined();
    expect(seen).not.toHaveBeenCalled();
  });
});
