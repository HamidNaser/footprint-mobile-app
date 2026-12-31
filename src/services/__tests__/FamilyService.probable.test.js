/** 072 T021: the "probably your uncle?" question on the branch, and the tick / cross request. */
import { adaptMember, toBranchData, toListData, toMembersData, mergeEveryone, answerProbable } from '../FamilyService';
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

describe('a probable person is never a plain family member, even married to someone', () => {
  const me = { id: 'user:me', name: 'Mira Sample', isOwner: true, linkedUserId: 'me', hasAccount: true, parentIds: ['user:yusuf'] };
  const yusuf = { id: 'user:yusuf', name: 'Yusuf Sample', gender: 'male', hasAccount: true };
  const couple = [
    { id: 'user:gf', name: 'Hamid Sample', gender: 'male', hasAccount: true, spouseId: 'user:gm', generation: -2, probable: { word: 'Grandparent', viaName: 'Yusuf Sample' } },
    { id: 'user:gm', name: 'Hana Sample', gender: 'female', hasAccount: true, spouseId: 'user:gf', generation: -2, probable: { word: 'Grandparent', viaName: 'Yusuf Sample' } },
  ];
  const mixed = [
    { ...couple[0], probable: undefined, relationWord: 'Grandparent' }, // ticked
    couple[1],
  ];
  const idsOf = (rows) => rows.map((r) => r.id);

  it.each([['a probable couple', couple], ['a mixed couple', mixed]])('%s: question or word row on the branch, nowhere plain', (_n, pair) => {
    const members = [me, yusuf, ...pair].map(adaptMember);
    const b = toBranchData(members);
    const drawn = b.branches.flatMap((h) => [h.id, h.spouse?.id, ...h.children.map((c) => c.id)]);
    expect(drawn).not.toContain('user:gf');
    expect(drawn).not.toContain('user:gm');
    expect(idsOf(b.byWord).sort()).toEqual(['user:gf', 'user:gm']);
    const asked = pair.filter((m) => m.probable).map((m) => m.id);
    asked.forEach((id) => expect(b.byWord.find((m) => m.id === id).probable).toBeTruthy());
  });

  it('List, Members and Everyone leave a probable person out', () => {
    const members = [me, yusuf, ...couple].map(adaptMember);
    const inList = toListData(members).families.flatMap((f) => [f.id, f.spouse?.id, ...f.children.map((c) => c.id)]);
    expect(inList).not.toContain('user:gf');
    expect(inList).not.toContain('user:gm');
    expect(idsOf(toMembersData(members).people)).toEqual(expect.not.arrayContaining(['user:gf', 'user:gm']));
    expect(mergeEveryone(members, []).map((r) => r.name)).not.toContain('Hamid Sample');
  });

  it('a probable spouse of a real parent is not drawn as that parent spouse', () => {
    const members = [me, { ...yusuf, spouseId: 'user:gm' }, { ...couple[1], spouseId: 'user:yusuf' }].map(adaptMember);
    const b = toBranchData(members);
    expect(b.branches.every((h) => !h.spouse)).toBe(true);
    expect(idsOf(b.byWord)).toEqual(['user:gm']);
  });
});
