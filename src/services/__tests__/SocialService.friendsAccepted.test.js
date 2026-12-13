/** 039 T038 -- the friends list asks for confirmed friends only. */
import { getFriends } from '../SocialService';

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({ links: [] }) });
});

it('asks for status=Accepted', async () => {
  await getFriends('tok');
  expect(global.fetch.mock.calls[0][0]).toContain('/users/me/friends?status=Accepted');
});
