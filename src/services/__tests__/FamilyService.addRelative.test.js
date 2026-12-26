/** 072 T015: adding and editing a relative by hand -- the request, the answers, the family-changed signal. */
import { addRelative, updateRelative } from '../FamilyService';
import { subscribeFamilyChanged } from '../familyChanged';

const ok = (status, body) => ({ ok: true, status, json: async () => body });
const bad = (status, body) => ({ ok: false, status, json: async () => body });

let heard;
let unsub;
beforeEach(() => {
  heard = jest.fn();
  unsub = subscribeFamilyChanged(heard);
  global.fetch = jest.fn();
});
afterEach(() => unsub());

describe('addRelative', () => {
  it('posts the typed relative with no account, then tells the family tree', async () => {
    fetch.mockResolvedValue(ok(201, { id: 'b1', name: 'Hamza' }));
    const out = await addRelative('tok', { name: 'Hamza', birthYear: 1921, hasDied: true, deathYear: 2019, relatedToId: 'y1', relationship: 'Parent' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/family$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Hamza', birthYear: 1921, hasAccount: false, hasDied: true, deathYear: 2019, relatedToId: 'y1', relationship: 'Parent',
    });
    expect(out.id).toBe('b1');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('leaves out what was not given (connection not known yet, no years)', async () => {
    fetch.mockResolvedValue(ok(201, { id: 'b2' }));
    await addRelative('tok', { name: 'Rana' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ name: 'Rana', hasAccount: false });
  });

  it("a 400 carries the server's reason and tells nobody", async () => {
    fetch.mockResolvedValue(bad(400, { error: 'Year of death cannot be before birth.' }));
    await expect(addRelative('tok', { name: 'X' })).rejects.toMatchObject({ status: 400, reason: 'Year of death cannot be before birth.' });
    expect(heard).not.toHaveBeenCalled();
  });

  it('a 503 is an error with its status; no connection is marked offline', async () => {
    fetch.mockResolvedValueOnce(bad(503, {}));
    await expect(addRelative('tok', { name: 'X' })).rejects.toMatchObject({ status: 503 });
    fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(addRelative('tok', { name: 'X' })).rejects.toMatchObject({ offline: true });
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('updateRelative', () => {
  it('patches the box and tells the family tree', async () => {
    fetch.mockResolvedValue(ok(200, { id: 'b1' }));
    await updateRelative('tok', 'b1', { name: 'Hamza S', birthYear: 1921, hasDied: false });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/family\/b1$/);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ name: 'Hamza S', birthYear: 1921, hasDied: false });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('a 403 is an error and tells nobody', async () => {
    fetch.mockResolvedValue(bad(403, {}));
    await expect(updateRelative('tok', 'b1', { name: 'A' })).rejects.toMatchObject({ status: 403 });
    expect(heard).not.toHaveBeenCalled();
  });
});
