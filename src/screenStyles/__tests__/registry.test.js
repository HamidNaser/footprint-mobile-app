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
  resetNewScreensForTests,
} from '../registry';
import realHome from '../screens/home';
import realJournal from '../screens/journal';
import realFamily from '../screens/family';
import realFriends from '../screens/friends';
import realTimeline from '../screens/timeline';
import realEvents from '../screens/events';

const realStubs = {
  home: realHome, journal: realJournal, family: realFamily, friends: realFriends, timeline: realTimeline, events: realEvents,
};
const isComponent = (c) => typeof c === 'function' || (c != null && typeof c === 'object' && '$$typeof' in c);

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

  it('lists the same screens, in the same order, as the service that saves the choice', () => {
    // The service is stubbed for every suite in jest.setup.js; this reads the real one.
    const { SCREEN_IDS: serviceIds } = jest.requireActual('../../services/ScreenStylesService');
    expect(serviceIds).toEqual(SCREEN_IDS);
  });

  it('each real stub is null or a { Screen, Preview } entry whose routes pass the route checks', () => {
    SCREEN_IDS.forEach((id) => {
      const stub = realStubs[id];
      if (stub === null) return;
      expect(typeof stub).toBe('object');
      expect(isComponent(stub.Screen)).toBe(true);
      expect(isComponent(stub.Preview)).toBe(true);
      if (stub.routes !== undefined) {
        expect(Array.isArray(stub.routes)).toBe(true);
        stub.routes.forEach((r) => {
          expect(typeof r.name).toBe('string');
          expect(isComponent(r.component)).toBe(true);
        });
      }
    });
    // Read through the registry with nothing overridden: a real stub's routes are checked here.
    SCREEN_IDS.forEach((id) => expect(() => getStackRoutes(id)).not.toThrow());
  });

  describe('with every screen reset to "none" (resetNewScreensForTests)', () => {
    let undoReset;
    beforeEach(() => { undoReset = resetNewScreensForTests(); });
    afterEach(() => { undoReset(); });

    it('has nothing registered, whatever the stubs hold', () => {
      SCREEN_IDS.forEach((id) => {
        expect(getNewScreen(id)).toBeNull();
        expect(getStackRoutes(id)).toEqual([]);
      });
      expect(hasAnyNewScreen()).toBe(false);
      expect(getNewScreen('nonsense')).toBeNull();
    });

    it('its undo puts back what the stubs hold', () => {
      undoReset();
      SCREEN_IDS.forEach((id) => expect(getNewScreen(id)).toBe(realStubs[id] ?? null));
      undoReset = resetNewScreensForTests();
    });
  });

  describe('test registrations (on top of a reset)', () => {
    let undoReset;
    beforeEach(() => { undoReset = resetNewScreensForTests(); });
    afterEach(() => { undoReset(); });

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

  describe('route checks on test registrations (on top of a reset)', () => {
    let undoReset;
    beforeEach(() => { undoReset = resetNewScreensForTests(); });
    afterEach(() => { undoReset(); });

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

  it('refuses a real stub whose route name is reserved, when the routes are read', () => {
    jest.isolateModules(() => {
      jest.doMock('../screens/home', () => ({
        __esModule: true,
        default: { Screen: () => null, Preview: () => null, routes: [{ name: 'Events', component: () => null }] },
      }));
      const isolated = require('../registry');
      expect(() => isolated.getStackRoutes('home')).toThrow(/reserved/i);
      expect(() => isolated.getStackRoutes('journal')).not.toThrow();
    });
    jest.dontMock('../screens/home');
  });

  it('refuses two real stubs that share a route name, unless Family and Friends share one component', () => {
    const shared = () => null;
    jest.isolateModules(() => {
      jest.doMock('../screens/family', () => ({
        __esModule: true, default: { Screen: () => null, Preview: () => null, routes: [{ name: 'NewInvite', component: shared }] },
      }));
      jest.doMock('../screens/friends', () => ({
        __esModule: true, default: { Screen: () => null, Preview: () => null, routes: [{ name: 'NewInvite', component: shared }] },
      }));
      jest.doMock('../screens/home', () => ({
        __esModule: true, default: { Screen: () => null, Preview: () => null, routes: [{ name: 'NewInvite', component: shared }] },
      }));
      const isolated = require('../registry');
      expect(() => isolated.getStackRoutes('home')).toThrow(/NewInvite/);
      expect(() => isolated.getStackRoutes('family')).toThrow(/NewInvite/);
    });
    jest.isolateModules(() => {
      jest.doMock('../screens/home', () => ({ __esModule: true, default: null }));
      const isolated = require('../registry');
      expect(isolated.getStackRoutes('family')).toEqual([expect.objectContaining({ name: 'NewInvite' })]);
      expect(isolated.getStackRoutes('friends')).toEqual([expect.objectContaining({ name: 'NewInvite' })]);
    });
    ['../screens/family', '../screens/friends', '../screens/home'].forEach((m) => jest.dontMock(m));
  });

});
