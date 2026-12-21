/** 072 T021: the "probably your uncle?" question on the branch, and the tick / cross request. */
import { adaptMember, toBranchData, answerProbable } from '../FamilyService';
import { subscribeFamilyChanged } from '../familyChanged';

const ok = (status, body) => ({ ok: true, status, json: async () => body });
const bad = (status, body) => ({ ok: false, status, json: async () => body });

const RAW = [
  { id: 'user:me', name: 'Mira Sample', isOwner: true, linkedUserId: 'me', hasAccount: true },
  { id: 'user:idris', name: 'Idris Sample', hasAccount: true, linkedUserId: 'idris', generation: -1, connectionKnown: true,
    probable: { word: 'Uncle', viaName: 'Omar Sample' } },
  { id: 'user:aunt', name: 'Zara Sample', hasAccount: true, generation: -1, relationWord: 'Aunt' },
];

describe('the branch keeps a "probably" and shows it apart from the lines', () => {
  it('adapts probable and lists the word-only people with it, oldest row first, never as a fact', () => {
    const members = RAW.map(adaptMember);
    expect(members[1].probable).toEqual({ word: 'Uncle', viaName: 'Omar Sample' });
    const { byWord } = toBranchData(members);
    expect(byWord.map((m) => m.id)).toEqual(['user:idris', 'user:aunt']);
    expect(byWord[0]).toMatchObject({ probable: { word: 'Uncle', viaName: 'Omar Sample' }, relationWord: null });
    expect(byWord[1]).toMatchObject({ relationWord: 'Aunt', probable: null });
  });

  it('has no byWord key when nobody is placed by a word', () => {
    expect(toBranchData([adaptMember(RAW[0])])).not.toHaveProperty('byWord');
  });
});

describe('answerProbable', () => {
  let heard; let unsub;
  beforeEach(() => { heard = jest.fn(); unsub = subscribeFamilyChanged(heard); global.fetch = jest.fn(); });
  afterEach(() => unsub());

  it('a tick posts confirmed (with the chosen word when given) and tells the tree', async () => {
    fetch.mockResolvedValue(ok(200, { personKey: 'user:idris', answer: 'confirmed' }));
    await answerProbable('tok', 'user:idris', 'confirmed', 'Aunt');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/family\/answers$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ personKey: 'user:idris', answer: 'confirmed', word: 'Aunt' });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('a cross posts dismissed with no word', async () => {
    fetch.mockResolvedValue(ok(200, {}));
    await answerProbable('tok', 'user:idris', 'dismissed');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ personKey: 'user:idris', answer: 'dismissed' });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('a refused answer rejects with status and tells nobody; no connection says offline', async () => {
    fetch.mockResolvedValue(bad(503, {}));
    await expect(answerProbable('tok', 'user:idris', 'confirmed')).rejects.toMatchObject({ status: 503 });
    fetch.mockRejectedValue(new Error('net'));
    await expect(answerProbable('tok', 'user:idris', 'confirmed')).rejects.toMatchObject({ offline: true });
    expect(heard).not.toHaveBeenCalled();
  });
});
