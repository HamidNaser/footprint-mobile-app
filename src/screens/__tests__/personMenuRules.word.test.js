/** 039 T056 -- Change my word and Remove from family join the Family ⋮ menu, for a confirmed link only. */
import { menuFor } from '../personMenuRules';

const person = { id: 'p1', name: 'Yusuf Haddad', linkedUserId: 'u-yusuf' };
const ok = { status: 'ok', canViewProfile: true, canOpenFamily: true };
const kinds = (rows) => rows.map((r) => r.kind);

it('with a confirmed link, Change my word and Remove from family sit before Block', () => {
  const rows = menuFor({ person, isCentre: false, isSignedIn: false, access: ok, link: { id: 'l1' } });
  expect(kinds(rows)).toEqual(['viewProfile', 'showFamily', 'changeWord', 'removeFamily', 'block']);
  expect(rows.filter((r) => r.kind === 'changeWord' || r.kind === 'removeFamily').every((r) => r.enabled && r.reason === null)).toBe(true);
});

it('with no confirmed link (or not yet known) neither is offered', () => {
  expect(kinds(menuFor({ person, isCentre: false, isSignedIn: false, access: ok }))).toEqual(['viewProfile', 'showFamily', 'block']);
  expect(kinds(menuFor({ person, isCentre: false, isSignedIn: false, access: ok, link: null }))).toEqual(['viewProfile', 'showFamily', 'block']);
});

it('never for the signed-in person or a person with no account', () => {
  expect(menuFor({ person, isCentre: true, isSignedIn: true, access: ok, link: { id: 'l1' } })).toEqual([]);
  const none = { ...person, linkedUserId: null };
  expect(kinds(menuFor({ person: none, isCentre: false, isSignedIn: false, access: null, link: { id: 'l1' } }))).not.toContain('changeWord');
});
