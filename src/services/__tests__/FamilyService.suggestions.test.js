/** 072 T027: suggested corrections -- the requests, the answers, the family-changed signal. */
import { suggestCorrection, getSuggestions, acceptSuggestion, declineSuggestion } from '../FamilyService';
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

describe('suggestCorrection', () => {
  it('posts the changes and the reason to the box, and changes nothing locally', async () => {
    fetch.mockResolvedValue(ok(201, { id: 's1', status: 'pending' }));
    const out = await suggestCorrection('tok', 'b/1', { changes: { birthYear: 1923 }, reason: 'Headstone' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/family\/b%2F1\/suggestions$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ changes: { birthYear: 1923 }, reason: 'Headstone' });
    expect(out.id).toBe('s1');
    expect(heard).not.toHaveBeenCalled();
  });

  it('leaves out an empty reason', async () => {
    fetch.mockResolvedValue(ok(201, { id: 's1' }));
    await suggestCorrection('tok', 'b1', { changes: { name: 'Hamza S' }, reason: '  ' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ changes: { name: 'Hamza S' } });
  });

  it('a 409 pending and a 400 message carry their words; offline is marked', async () => {
    fetch.mockResolvedValueOnce(bad(409, { error: 'pending', suggestionId: 's0' }));
    await expect(suggestCorrection('tok', 'b1', { changes: { name: 'X' } })).rejects.toMatchObject({ status: 409, reason: 'pending' });
    fetch.mockResolvedValueOnce(bad(400, { message: 'Nothing would change.' }));
    await expect(suggestCorrection('tok', 'b1', { changes: { name: 'X' } })).rejects.toMatchObject({ status: 400, detail: 'Nothing would change.' });
    fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(suggestCorrection('tok', 'b1', { changes: { name: 'X' } })).rejects.toMatchObject({ offline: true });
  });
});

describe('getSuggestions', () => {
  it('reads both lists, empty when absent', async () => {
    fetch.mockResolvedValueOnce(ok(200, { toAnswer: [{ id: 'a' }], sent: [{ id: 'b' }] }));
    expect(await getSuggestions('tok')).toEqual({ toAnswer: [{ id: 'a' }], sent: [{ id: 'b' }] });
    expect(fetch.mock.calls[0][0]).toMatch(/\/family\/suggestions$/);
    fetch.mockResolvedValueOnce(ok(200, {}));
    expect(await getSuggestions('tok')).toEqual({ toAnswer: [], sent: [] });
  });
  it('rejects with the status when unreadable', async () => {
    fetch.mockResolvedValueOnce(bad(503, {}));
    await expect(getSuggestions('tok')).rejects.toMatchObject({ status: 503 });
  });
});

describe('accept and decline', () => {
  it('accept posts, then tells the family tree', async () => {
    fetch.mockResolvedValue(ok(200, { id: 's1', status: 'accepted' }));
    const out = await acceptSuggestion('tok', 's1');
    expect(fetch.mock.calls[0][0]).toMatch(/\/family\/suggestions\/s1\/accept$/);
    expect(fetch.mock.calls[0][1].method).toBe('POST');
    expect(out.status).toBe('accepted');
    expect(heard).toHaveBeenCalledTimes(1);
  });
  it('a failed accept tells nobody and carries the 409 reason', async () => {
    fetch.mockResolvedValue(bad(409, { error: 'no_longer_fits', message: 'x' }));
    await expect(acceptSuggestion('tok', 's1')).rejects.toMatchObject({ status: 409, reason: 'no_longer_fits' });
    expect(heard).not.toHaveBeenCalled();
  });
  it('decline posts and does not change the tree', async () => {
    fetch.mockResolvedValue(ok(200, { id: 's1', status: 'declined' }));
    await declineSuggestion('tok', 's1');
    expect(fetch.mock.calls[0][0]).toMatch(/\/family\/suggestions\/s1\/decline$/);
    expect(heard).not.toHaveBeenCalled();
  });
});
