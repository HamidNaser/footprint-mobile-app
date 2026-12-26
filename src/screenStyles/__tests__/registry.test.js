import fs from 'fs';
import path from 'path';
import {
  SCREEN_IDS,
  SCREEN_LABELS,
  RESERVED_ROUTE_NAMES,
  getNewScreen,
  getStackRoutes,
  hasAnyNewScreen,
  registerNewScreenForTests,
} from '../registry';

const nav = (file) => fs.readFileSync(path.join(__dirname, '../../navigation', file), 'utf8');
const routeNames = (source) => [...source.matchAll(/<(?:Tab|Stack)\.Screen\s+name="([^"]+)"/g)].map((m) => m[1]);

const entry = (routes) => ({ Screen: () => null, Preview: () => null, ...(routes ? { routes } : {}) });

describe('screen registry (084 T003)', () => {
  it('lists the six screens and their labels', () => {
    expect(SCREEN_IDS).toEqual(['home', 'journal', 'family', 'friends', 'timeline', 'events']);
    expect(SCREEN_LABELS).toEqual({
      home: 'Home', journal: 'Journal', family: 'Family', friends: 'Friends', timeline: 'Timeline', events: 'Events',
    });
  });

  it('has nothing registered out of the box: the stubs are null', () => {
    SCREEN_IDS.forEach((id) => {
      expect(getNewScreen(id)).toBeNull();
      expect(getStackRoutes(id)).toEqual([]);
    });
    expect(hasAnyNewScreen()).toBe(false);
    expect(getNewScreen('nonsense')).toBeNull();
  });

  it('registers for a test and the undo function puts it back', () => {
    const e = entry([{ name: 'NewInvite', component: () => null }]);
    const undo = registerNewScreenForTests('family', e);
    expect(typeof undo).toBe('function');
    expect(getNewScreen('family')).toBe(e);
    expect(getStackRoutes('family')).toEqual(e.routes);
    expect(hasAnyNewScreen()).toBe(true);
    expect(getNewScreen('home')).toBeNull();
    undo();
    expect(getNewScreen('family')).toBeNull();
    expect(getStackRoutes('family')).toEqual([]);
    expect(hasAnyNewScreen()).toBe(false);
  });

  it('undo restores an earlier registration, not just null', () => {
    const a = entry();
    const b = entry();
    const undoA = registerNewScreenForTests('home', a);
    const undoB = registerNewScreenForTests('home', b);
    expect(getNewScreen('home')).toBe(b);
    undoB();
    expect(getNewScreen('home')).toBe(a);
    undoA();
    expect(getNewScreen('home')).toBeNull();
  });

  it('returns no stack routes when an entry has none', () => {
    const undo = registerNewScreenForTests('home', entry());
    expect(getStackRoutes('home')).toEqual([]);
    undo();
  });

  it('reserves every root, tab and built-in stack route name', () => {
    const app = nav('AppNavigator.js');
    const names = [...routeNames(app), ...routeNames(nav('FamilyStack.js')),
      ...routeNames(nav('HomeStack.js')), ...routeNames(nav('FriendsStack.js'))];
    expect(names).toEqual(expect.arrayContaining(['HomeMain', 'FriendsHome']));
    expect(names.length).toBeGreaterThan(40);
    ['Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline', 'MainTabs', 'Events', 'Requests', 'FamilyHome', 'FamilyOf', 'AddRelative'].forEach(
      (n) => expect(names).toContain(n),
    );
    const missing = names.filter((n) => !RESERVED_ROUTE_NAMES.includes(n));
    expect(missing).toEqual([]);
  });

  it('refuses a registered route whose name is reserved or repeated', () => {
    expect(() => registerNewScreenForTests('home', entry([{ name: 'Requests', component: () => null }]))).toThrow(/reserved/i);
    expect(() => registerNewScreenForTests('home', entry([
      { name: 'A', component: () => null }, { name: 'A', component: () => null },
    ]))).toThrow(/twice|duplicate|unique/i);
    expect(hasAnyNewScreen()).toBe(false);
  });

  it('lets Family and Friends register the same name, and refuses a clash with another screen', () => {
    const c = () => null;
    const undoF = registerNewScreenForTests('family', entry([{ name: 'NewInvite', component: c }]));
    const undoG = registerNewScreenForTests('friends', entry([{ name: 'NewInvite', component: c }]));
    expect(() => registerNewScreenForTests('home', entry([{ name: 'NewInvite', component: c }]))).toThrow(/NewInvite/);
    undoG();
    undoF();
  });
});
