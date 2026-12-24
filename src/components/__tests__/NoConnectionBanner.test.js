/**
 * @jest-environment jsdom
 */
// Feature 076 T031 (FR-009, US4 acceptance 4): a small notice at the top of the phone browser
// version says plainly when there is no connection, or when the browser cannot keep what is
// written. On iOS and Android the plain file shows nothing.

jest.mock('../../web/abilities', () => ({
  checkAbility: jest.fn((name) =>
    name === 'connection'
      ? { ability: 'connection', available: false, message: "You're offline. Some things need a connection." }
      : { ability: name, available: true, message: '' },
  ),
}));
jest.mock('../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../theme/palettes').palettes.white }),
}));

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);
const texts = (r) => leaves(r.toJSON()).join(' ');
const setOnLine = (v) => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true });
const fire = (name) => act(() => { window.dispatchEvent(new Event(name)); });

let React;
let Text;
let TestRenderer;
let act;
let Banner;
let NativeBanner;
let dbWeb;
beforeEach(() => {
  jest.resetModules();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  setOnLine(true);
  React = require('react');
  Text = require('react-native').Text;
  TestRenderer = require('react-test-renderer');
  act = TestRenderer.act;
  Banner = require('../NoConnectionBanner.web').default;
  NativeBanner = require('../NoConnectionBanner').default;
  dbWeb = require('../../database/index.web');
});
afterEach(() => jest.restoreAllMocks());

const mount = async () => {
  let r;
  await act(async () => {
    r = TestRenderer.create(<Banner />);
  });
  return r;
};

describe('NoConnectionBanner (web)', () => {
  it('shows nothing while online and storage works', async () => {
    const r = await mount();
    expect(r.toJSON()).toBeNull();
  });

  it('shows the plain offline message straight away when the page opens with no connection', async () => {
    setOnLine(false);
    const r = await mount();
    expect(texts(r)).toMatch(/You're offline/);
  });

  it('follows the browser going offline and coming back', async () => {
    const r = await mount();
    setOnLine(false);
    fire('offline');
    expect(texts(r)).toMatch(/You're offline/);
    setOnLine(true);
    fire('online');
    expect(r.toJSON()).toBeNull();
  });

  it('shows the storage message when the browser cannot keep what is written', async () => {
    const r = await mount();
    await act(async () => {
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('full');
      });
      const abilities = require('../../web/abilities');
      abilities.checkAbility.mockImplementation((name) =>
        name === 'storage'
          ? { ability: 'storage', available: false, message: "Your browser can't keep things on this device right now." }
          : { ability: name, available: true, message: '' },
      );
      const db = await dbWeb.getDatabase();
      await db.runAsync('INSERT INTO journal_entries (local_id) VALUES (?)', ['entry_1']);
    });
    expect(texts(r)).toMatch(/can't keep things on this device/);
  });

  it('is announced to a screen reader as an alert', async () => {
    setOnLine(false);
    const r = await mount();
    const texts_ = r.root.findAllByType(Text);
    expect(texts_.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.toJSON())).toMatch(/alert/);
  });

  it('shows nothing at all on iOS and Android', () => {
    expect(NativeBanner()).toBeNull();
  });
});
