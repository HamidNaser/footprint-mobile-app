/** 048 T025 -- getFamilyTree passes the status and the server's error code through. */
import { getFamilyTree } from '../FamilyService';

afterEach(() => { delete global.fetch; });

it('503 relationships_unavailable carries status and code', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({ code: 'relationships_unavailable', message: 'nope' }) });
  await expect(getFamilyTree('t')).rejects.toMatchObject({ status: 503, code: 'relationships_unavailable' });
});

it('a failure with no body still has its status', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, json: async () => { throw new Error('no body'); } });
  await expect(getFamilyTree('t')).rejects.toMatchObject({ status: 500 });
});
