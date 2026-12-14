/** 048 T024 -- removing a family member or friend takes an optional reason; omitted, the call is today's. */
import ProfileService from '../ProfileService';

const respond = (status, body) => {
  global.fetch = jest.fn(async () => ({ ok: true, status, json: async () => body }));
};
const url = () => global.fetch.mock.calls[0][0];
const method = () => global.fetch.mock.calls[0][1].method;

describe('ProfileService remove with a reason (048)', () => {
  beforeEach(() => respond(204));

  it('deleteFamilyLink without a reason is unchanged', async () => {
    expect(await ProfileService.deleteFamilyLink('t', 'L1')).toBeNull();
    expect(url()).toMatch(/\/users\/me\/family\/L1$/);
    expect(method()).toBe('DELETE');
  });

  it('removeFriend without a reason is unchanged', async () => {
    await ProfileService.removeFriend('t', 'F1');
    expect(url()).toMatch(/\/users\/me\/friends\/F1$/);
  });

  it.each(['wrong_person', 'ended'])('deleteFamilyLink sends reason=%s', async (reason) => {
    await ProfileService.deleteFamilyLink('t', 'L1', reason);
    expect(url().endsWith(`/users/me/family/L1?reason=${reason}`)).toBe(true);
  });

  it.each(['wrong_person', 'ended'])('removeFriend sends reason=%s', async (reason) => {
    await ProfileService.removeFriend('t', 'F1', reason);
    expect(url().endsWith(`/users/me/friends/F1?reason=${reason}`)).toBe(true);
  });

  it('returns the stillConnected body of a 200', async () => {
    respond(200, { stillConnected: 'friend' });
    expect(await ProfileService.deleteFamilyLink('t', 'L1', 'ended')).toEqual({ stillConnected: 'friend' });
    respond(200, { stillConnected: 'family' });
    expect(await ProfileService.removeFriend('t', 'F1', 'ended')).toEqual({ stillConnected: 'family' });
  });
});
