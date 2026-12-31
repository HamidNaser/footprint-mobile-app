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
// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = TestRenderer.create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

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
    r = createTracked(<Banner />);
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

  it('sits below the notch: the top safe-area inset is added to its top padding', async () => {
    setOnLine(false);
    const { SafeAreaProvider } = require('react-native-safe-area-context');
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    let r;
    await act(async () => {
      r = createTracked(
        <SafeAreaProvider initialMetrics={metrics}>
          <Banner />
        </SafeAreaProvider>,
      );
    });
    expect(JSON.stringify(r.toJSON())).toMatch(/"paddingTop":55/);
  });

  it('keeps its normal top padding when there is no inset', async () => {
    setOnLine(false);
    const r = await mount();
    expect(JSON.stringify(r.toJSON())).toMatch(/"paddingTop":8[,}]/);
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
