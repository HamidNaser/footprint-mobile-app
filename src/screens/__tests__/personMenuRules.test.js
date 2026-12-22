import { menuFor, familyPrivateReason } from '../personMenuRules';

/**
 * The ⋮ sheet's choices (FR-003, FR-004, SC-002; research R4/R6).
 *
 * Each limit case is pinned on its own, because the wrong answer here does not crash --
 * it quietly offers a button that should be greyed, or greys one that should work.
 */
describe('familyPrivateReason', () => {
  it('uses "his" for a male person', () => {
    expect(familyPrivateReason('Yusuf', 'male')).toBe('Yusuf keeps his family private');
  });

  it('uses "her" for a female person', () => {
    expect(familyPrivateReason('Lina', 'female')).toBe('Lina keeps her family private');
  });

  it('falls back to "their" when gender is unknown', () => {
    expect(familyPrivateReason('Sam', null)).toBe('Sam keeps their family private');
    expect(familyPrivateReason('Sam', undefined)).toBe('Sam keeps their family private');
  });
});

describe('menuFor', () => {
  const withAccount = { id: 'p1', name: 'Yusuf Haddad', linkedUserId: 'u-yusuf', gender: 'male' };
  const noAccount = { id: 'p2', name: 'Huda Haddad', linkedUserId: null, gender: 'female' };
  const okBoth = { status: 'ok', canViewProfile: true, canOpenFamily: true };

  it('offers nothing at all for the signed-in person', () => {
    const rows = menuFor({ person: withAccount, isCentre: false, isSignedIn: true, access: okBoth });
    expect(rows).toEqual([]);
  });

  it('offers View details, and greys Show family as not on FootPrint, for a person with no account', () => {
    const rows = menuFor({ person: noAccount, isCentre: false, isSignedIn: false, access: null });

    expect(rows).toEqual([
      { kind: 'viewDetails', enabled: true, reason: null },
      { kind: 'showFamily', enabled: false, reason: "Huda isn't on FootPrint" },
    ]);
  });

  it('greys View profile as not connected when access says canViewProfile is false', () => {
    const access = { status: 'ok', canViewProfile: false, canOpenFamily: true };
    const rows = menuFor({ person: withAccount, isCentre: false, isSignedIn: false, access });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: false, reason: "You're not connected to Yusuf" },
      { kind: 'showFamily', enabled: true, reason: null },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('greys Show family with the gendered reason when access says canOpenFamily is false', () => {
    const access = { status: 'ok', canViewProfile: true, canOpenFamily: false };
    const rows = menuFor({ person: withAccount, isCentre: false, isSignedIn: false, access });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: true, reason: null },
      { kind: 'showFamily', enabled: false, reason: 'Yusuf keeps his family private' },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('falls back to "their" in the Show family reason when gender is unknown', () => {
    const noGender = { ...withAccount, gender: null };
    const access = { status: 'ok', canViewProfile: true, canOpenFamily: false };
    const rows = menuFor({ person: noGender, isCentre: false, isSignedIn: false, access });

    expect(rows[1]).toEqual({
      kind: 'showFamily',
      enabled: false,
      reason: 'Yusuf keeps their family private',
    });
  });

  it('offers no Show family row at all for the centre person', () => {
    const rows = menuFor({ person: withAccount, isCentre: true, isSignedIn: false, access: okBoth });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: true, reason: null },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('a person with no account at the centre still gets no Show family row', () => {
    const rows = menuFor({ person: noAccount, isCentre: true, isSignedIn: false, access: null });

    expect(rows).toEqual([{ kind: 'viewDetails', enabled: true, reason: null }]);
  });

  it('disables both choices without a reason while access is loading', () => {
    const rows = menuFor({ person: withAccount, isCentre: false, isSignedIn: false, access: null });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: false, reason: null },
      { kind: 'showFamily', enabled: false, reason: null },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('keeps both choices enabled when access cannotCheck -- the real request decides', () => {
    const rows = menuFor({
      person: withAccount,
      isCentre: false,
      isSignedIn: false,
      access: { status: 'cannotCheck' },
    });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: true, reason: null },
      { kind: 'showFamily', enabled: true, reason: null },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('offers both choices enabled when access is ok and both permissions are true', () => {
    const rows = menuFor({ person: withAccount, isCentre: false, isSignedIn: false, access: okBoth });

    expect(rows).toEqual([
      { kind: 'viewProfile', enabled: true, reason: null },
      { kind: 'showFamily', enabled: true, reason: null },
      { kind: 'block', enabled: true, reason: null },
    ]);
  });

  it('tolerates a missing person without throwing', () => {
    expect(() => menuFor({ person: undefined, isCentre: false, isSignedIn: false, access: null }))
      .not.toThrow();
  });
});

describe('Block row (039 T034, FR-022)', () => {
  const rowsFor = (person) => menuFor({ person, isCentre: false, isSignedIn: false, access: { status: 'ok', canViewProfile: true, canOpenFamily: true } });
  it('a person with an account has Block last, enabled, no reason', () => {
    const rows = rowsFor({ name: 'Yusuf Haddad', linkedUserId: 'u1' });
    expect(rows[rows.length - 1]).toEqual({ kind: 'block', enabled: true, reason: null });
  });
  it('a person with no account has no Block', () => {
    expect(rowsFor({ name: 'Huda Haddad' }).map((r) => r.kind)).not.toContain('block');
  });
  it('the signed-in person has no menu at all', () => {
    expect(menuFor({ person: { linkedUserId: 'u1' }, isCentre: false, isSignedIn: true, access: null })).toEqual([]);
  });
});

describe('072 T024: joined row', () => {
  const person = { name: 'Yusuf Sample', linkedUserId: 'u-y' };
  it('is offered only for a joined person', () => {
    expect(menuFor({ person, isCentre: false, isSignedIn: false, access: 'ok', joined: true }).map((r) => r.kind)).toContain('joinedInto');
    expect(menuFor({ person, isCentre: false, isSignedIn: false, access: 'ok' }).map((r) => r.kind)).not.toContain('joinedInto');
  });
});
