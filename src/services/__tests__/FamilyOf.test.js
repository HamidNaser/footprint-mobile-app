/**
 * 038 T002 -- FamilyService.getFamilyAccess and FamilyService.getFamilyOf
 * (contracts/phone-screens.md, hub-family-of.md, research R3/R6).
 *
 * `getFamilyAccess` is advisory (the menu's choices); `getFamilyOf` is the real request that
 * decides. Both must fail closed (FR-024): anything that is not a clean "yes" or a clean "no"
 * answers `cannotCheck`, distinguishable from `notFound` and (for `getFamilyOf`) `private`, so a
 * client never shows a partial or guessed answer. 404 is also checked so a client can tell "no
 * such person" apart from both.
 */
import { getFamilyAccess, getFamilyOf } from '../FamilyService';

const token = 'test-token';
const userId = 'user_salma';

function respondWith(status, payload = {}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  });
}

function throwOnFetch() {
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('getFamilyAccess', () => {
  it('200 -> ok, with the body passed through', async () => {
    respondWith(200, { canOpenFamily: true, canViewProfile: true, familyReason: 'family_private' });

    expect(await getFamilyAccess(token, userId)).toEqual({
      status: 'ok',
      canOpenFamily: true,
      canViewProfile: true,
      familyReason: 'family_private',
    });
  });

  it('200 with no familyReason in the body -> familyReason null, not absent', async () => {
    respondWith(200, { canOpenFamily: false, canViewProfile: true });

    const result = await getFamilyAccess(token, userId);

    expect(result.familyReason).toBeNull();
    expect(result).toEqual({
      status: 'ok',
      canOpenFamily: false,
      canViewProfile: true,
      familyReason: null,
    });
  });

  it('404 -> notFound', async () => {
    respondWith(404);

    expect(await getFamilyAccess(token, userId)).toEqual({ status: 'notFound' });
  });

  it('503 -> cannotCheck', async () => {
    respondWith(503, { reason: 'could_not_check' });

    expect(await getFamilyAccess(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('any other status -> cannotCheck', async () => {
    respondWith(500);

    expect(await getFamilyAccess(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('a thrown fetch (offline) -> cannotCheck', async () => {
    throwOnFetch();

    expect(await getFamilyAccess(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('requests GET family/access/{userId}', async () => {
    respondWith(200, { canOpenFamily: true, canViewProfile: true });

    await getFamilyAccess(token, userId);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain(`family/access/${userId}`);
    expect(options?.method ?? 'GET').toBe('GET');
  });
});

describe('getFamilyOf', () => {
  // The hub-family-of.md example: Ibrahim has no account (no linkedUserId key at all -- the
  // Hub omits null members) and is recorded with a deathYear.
  const ibrahim = {
    id: 'ibrahim',
    name: 'Ibrahim Khoury',
    birthYear: 1908,
    deathYear: 1979,
    gender: 'male',
  };
  const salma = {
    id: 'salma',
    ownerId: 'user_salma',
    name: 'Salma Nasser',
    birthYear: 1962,
    gender: 'female',
    avatarUrl: 'https://img.test/salma.jpg',
    isOwner: true,
    linkedUserId: 'user_salma',
  };

  it('200 -> ok, with ownerUserId, ownerName, sharedAs and members', async () => {
    respondWith(200, {
      ownerUserId: 'user_salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'CloseFamily',
      members: [salma, ibrahim],
    });

    const result = await getFamilyOf(token, userId);

    expect(result.status).toBe('ok');
    expect(result.ownerUserId).toBe('user_salma');
    expect(result.ownerName).toBe('Salma Nasser');
    expect(result.sharedAs).toBe('CloseFamily');
    expect(result.members).toHaveLength(2);
  });

  it('reads a member with no linkedUserId (Ibrahim) correctly: no account, not me', async () => {
    respondWith(200, {
      ownerUserId: 'user_salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'CloseFamily',
      members: [salma, ibrahim],
    });

    const { members } = await getFamilyOf(token, userId);
    const found = members.find((m) => m.id === 'ibrahim');

    expect(found.linkedUserId).toBeNull();
    expect(found.isMe).toBe(false);
    expect(found.name).toBe('Ibrahim Khoury');
  });

  it('reads an absent deathYear as null', async () => {
    respondWith(200, {
      ownerUserId: 'user_salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'CloseFamily',
      members: [salma],
    });

    const { members } = await getFamilyOf(token, userId);

    expect(members.find((m) => m.id === 'salma').deathYear).toBeNull();
  });

  it('reads a present deathYear (Ibrahim, 1979)', async () => {
    respondWith(200, {
      ownerUserId: 'user_salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'CloseFamily',
      members: [salma, ibrahim],
    });

    const { members } = await getFamilyOf(token, userId);

    expect(members.find((m) => m.id === 'ibrahim').deathYear).toBe(1979);
  });

  it('403 -> private', async () => {
    respondWith(403, { reason: 'family_private' });

    expect(await getFamilyOf(token, userId)).toEqual({ status: 'private' });
  });

  it('404 -> notFound', async () => {
    respondWith(404);

    expect(await getFamilyOf(token, userId)).toEqual({ status: 'notFound' });
  });

  it('503 -> cannotCheck', async () => {
    respondWith(503, { reason: 'could_not_check' });

    expect(await getFamilyOf(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('any other status -> cannotCheck', async () => {
    respondWith(500);

    expect(await getFamilyOf(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('a thrown fetch (offline) -> cannotCheck', async () => {
    throwOnFetch();

    expect(await getFamilyOf(token, userId)).toEqual({ status: 'cannotCheck' });
  });

  it('requests GET family/of/{userId}', async () => {
    respondWith(200, {
      ownerUserId: 'user_salma',
      ownerName: 'Salma Nasser',
      sharedAs: 'CloseFamily',
      members: [salma],
    });

    await getFamilyOf(token, userId);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain(`family/of/${userId}`);
    expect(options?.method ?? 'GET').toBe('GET');
  });
});

describe('getFamilyOf: branch/list/people are re-centred on the tree owner (038 T003, FR-008)', () => {
  // Salma's own tree, as she recorded it: her husband Karim beside her, their children
  // Hamid (who has an account and is the one asking to see her family) and Rana, then
  // Salma's father Yusuf, then his father Ibrahim.
  const salma = {
    id: 'salma',
    name: 'Salma Nasser',
    gender: 'female',
    isOwner: true,
    linkedUserId: 'user_salma',
    spouseId: 'karim',
    parentIds: ['yusuf'],
  };
  const karim = { id: 'karim', name: 'Karim Nasser', gender: 'male', spouseId: 'salma' };
  const hamid = {
    id: 'hamid',
    name: 'Hamid Nasser',
    gender: 'male',
    parentIds: ['salma', 'karim'],
    linkedUserId: 'user_hamid',
  };
  const rana = { id: 'rana', name: 'Rana Nasser', gender: 'female', parentIds: ['salma', 'karim'] };
  const yusuf = { id: 'yusuf', name: 'Yusuf Nasser', gender: 'male', parentIds: ['ibrahim'] };
  const ibrahim = { id: 'ibrahim', name: 'Ibrahim Nasser', gender: 'male' };

  const members = [salma, karim, hamid, rana, yusuf, ibrahim];

  it('branch: Salma heads her own card, Karim beside her, Hamid and Rana her children, then Yusuf, then Ibrahim', async () => {
    respondWith(200, { ownerUserId: 'user_salma', ownerName: 'Salma Nasser', sharedAs: 'CloseFamily', members });

    const { branch } = await getFamilyOf(token, 'user_salma', 'user_hamid');

    expect(branch.branches.map((b) => b.id)).toEqual(['salma', 'yusuf', 'ibrahim']);
    expect(branch.branches[0].spouse).toMatchObject({ id: 'karim', gender: 'male' });
    expect(branch.branches[0].children.map((c) => c.id)).toEqual(['hamid', 'rana']);
  });

  it('marks Hamid isMe (linkedUserId === signedInUserId) and nobody else, in branch, list and people', async () => {
    respondWith(200, { ownerUserId: 'user_salma', ownerName: 'Salma Nasser', sharedAs: 'CloseFamily', members });

    const { branch, list, people } = await getFamilyOf(token, 'user_salma', 'user_hamid');

    // Salma is the tree owner, not the signed-in user -- her card and her husband's are not "me".
    expect(branch.branches[0]).not.toHaveProperty('isMe');
    expect(branch.branches[0].spouse).not.toHaveProperty('isMe');
    expect(branch.branches[0].children.find((c) => c.id === 'hamid').isMe).toBe(true);
    expect(branch.branches[0].children.find((c) => c.id === 'rana')).not.toHaveProperty('isMe');

    // Hamid appears twice in the List tab (as his own unit, and as a child on Salma's card --
    // toListData doesn't de-duplicate across units, unlike toBranchData), so de-duplicate here.
    const listIsMeIds = list.families.flatMap((f) => [f, f.spouse, ...f.children]).filter(Boolean).filter((p) => p.isMe).map((p) => p.id);
    expect([...new Set(listIsMeIds)]).toEqual(['hamid']);

    expect(people.people.filter((p) => p.isMe).map((p) => p.id)).toEqual(['hamid']);
  });

  it('without a signedInUserId (the old 2-arg call), nobody is marked isMe -- no guess at who is asking', async () => {
    respondWith(200, { ownerUserId: 'user_salma', ownerName: 'Salma Nasser', sharedAs: 'CloseFamily', members });

    const { branch, people } = await getFamilyOf(token, 'user_salma');

    expect(branch.branches.every((b) => !b.isMe)).toBe(true);
    expect(people.people.some((p) => p.isMe)).toBe(false);
  });

  it('with signedInUserId explicitly null, nobody is marked isMe -- unclaimed members (linkedUserId null) must not all match null', async () => {
    respondWith(200, { ownerUserId: 'user_salma', ownerName: 'Salma Nasser', sharedAs: 'CloseFamily', members });

    const { branch, people } = await getFamilyOf(token, 'user_salma', null);

    // Karim, Rana, Yusuf and Ibrahim all have linkedUserId: null (no account of their own);
    // a naive `===` would have matched every one of them against a null signedInUserId.
    expect(branch.branches.every((b) => !b.isMe)).toBe(true);
    expect(branch.branches.every((b) => !b.spouse?.isMe)).toBe(true);
    expect(branch.branches.flatMap((b) => b.children).every((c) => !c.isMe)).toBe(true);
    expect(people.people.some((p) => p.isMe)).toBe(false);
  });
});
