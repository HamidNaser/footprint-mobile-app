/** 072 T024: the join notice's requests: list, undo, keep. */
import { getJoins, undoJoin, keepJoin } from '../FamilyService';
import { subscribeFamilyChanged } from '../familyChanged';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const bad = (status, body) => ({ ok: false, status, json: async () => body });

describe('family joins', () => {
  let heard; let unsub;
  beforeEach(() => { heard = jest.fn(); unsub = subscribeFamilyChanged(heard); global.fetch = jest.fn(); });
  afterEach(() => unsub());

  it('getJoins reads GET family/joins and returns the list (empty when absent)', async () => {
    fetch.mockResolvedValue(ok({ joins: [{ id: 'j1', kept: false, keep: { id: 'a' }, absorbed: { id: 'b' }, result: { id: 'a' } }] }));
    const joins = await getJoins('tok');
    expect(fetch.mock.calls[0][0]).toMatch(/\/family\/joins$/);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(joins).toHaveLength(1);
    fetch.mockResolvedValue(ok({}));
    expect(await getJoins('tok')).toEqual([]);
  });

  it('getJoins rejects with status on failure and offline when nothing arrived', async () => {
    fetch.mockResolvedValue(bad(503, {}));
    await expect(getJoins('tok')).rejects.toMatchObject({ status: 503 });
    fetch.mockRejectedValue(new Error('net'));
    await expect(getJoins('tok')).rejects.toMatchObject({ offline: true });
  });

  it('undo and keep POST to their route and tell the tree after success only', async () => {
    fetch.mockResolvedValue(ok({ id: 'j 1', undone: true }));
    await undoJoin('tok', 'j 1');
    expect(fetch.mock.calls[0][0]).toMatch(/\/family\/joins\/j%201\/undo$/);
    expect(fetch.mock.calls[0][1].method).toBe('POST');
    expect(heard).toHaveBeenCalledTimes(1);
    fetch.mockResolvedValue(ok({ id: 'j1', kept: true }));
    await keepJoin('tok', 'j1');
    expect(fetch.mock.calls[1][0]).toMatch(/\/family\/joins\/j1\/keep$/);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('a refused undo or keep rejects with status and does not tell the tree', async () => {
    fetch.mockResolvedValue(bad(409, { error: 'undone' }));
    await expect(keepJoin('tok', 'j1')).rejects.toMatchObject({ status: 409 });
    fetch.mockResolvedValue(bad(500, {}));
    await expect(undoJoin('tok', 'j1')).rejects.toMatchObject({ status: 500 });
    fetch.mockRejectedValue(new Error('net'));
    await expect(undoJoin('tok', 'j1')).rejects.toMatchObject({ offline: true });
    expect(heard).not.toHaveBeenCalled();
  });
});
