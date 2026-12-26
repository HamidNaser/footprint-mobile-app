/**
 * 084 T010: Dancing Script, the website's own file, registered as 'DancingScript' (FR-011).
 * The file is copied unchanged from the planning repo, with its licence; loading never rejects;
 * until it has loaded the family is undefined (the system font); no fontWeight is ever set.
 */
jest.unmock('../scriptFont');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const ASSET_DIR = path.join(__dirname, '..', '..', '..', 'assets', 'fonts');
const SOURCE_DIR = path.join(__dirname, '..', '..', '..', '..', 'docs', 'sskit', 'screen-look', 'fonts');

let warnSpy;
beforeEach(() => { warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warnSpy.mockRestore(); });

function fresh({ loadAsync } = {}) {
  jest.resetModules();
  const load = loadAsync || jest.fn(async () => undefined);
  jest.doMock('expo-font', () => ({ loadAsync: load }));
  // eslint-disable-next-line global-require
  const R = require('react');
  const T = require('react-test-renderer');
  return { mod: require('../scriptFont'), load, R, T };
}

describe('the font files', () => {
  it.each(['DancingScript-SemiBold.ttf', 'OFL.txt'])('%s is shipped in assets/fonts', (name) => {
    expect(fs.existsSync(path.join(ASSET_DIR, name))).toBe(true);
  });

  const source = path.join(SOURCE_DIR, 'DancingScript-SemiBold.ttf');
  (fs.existsSync(source) ? it : it.skip).each(['DancingScript-SemiBold.ttf', 'OFL.txt'])(
    '%s is byte-identical to the website copy',
    (name) => {
      expect(sha(path.join(ASSET_DIR, name))).toBe(sha(path.join(SOURCE_DIR, name)));
    },
  );
});

describe('loadScriptFont', () => {
  it('registers the file under the family name DancingScript', async () => {
    const { mod, load } = fresh();
    await mod.loadScriptFont();
    expect(load).toHaveBeenCalledTimes(1);
    const arg = load.mock.calls[0][0];
    expect(Object.keys(arg)).toEqual(['DancingScript']);
  });

  it('never rejects when loading fails', async () => {
    const { mod } = fresh({ loadAsync: jest.fn(async () => { throw new Error('no file'); }) });
    await expect(mod.loadScriptFont()).resolves.toBeUndefined();
  });

  it('never rejects when expo-font throws synchronously', async () => {
    const { mod } = fresh({ loadAsync: jest.fn(() => { throw new Error('sync'); }) });
    await expect(mod.loadScriptFont()).resolves.toBeUndefined();
  });
});

describe('useScriptFont', () => {
  const mount = async ({ mod, R, T }, sink) => {
    const Probe = () => { sink.value = mod.useScriptFont(); return null; };
    let tree;
    await T.act(async () => { tree = T.create(R.createElement(Probe)); });
    return tree;
  };

  it('is undefined until the font has loaded, then DancingScript', async () => {
    let release;
    const f = fresh({ loadAsync: jest.fn(() => new Promise((r) => { release = r; })) });
    const sink = {};
    const pending = f.mod.loadScriptFont();
    await mount(f, sink);
    expect(sink.value).toBeUndefined();
    await f.T.act(async () => { release(); await pending; });
    expect(sink.value).toBe('DancingScript');
  });

  it('stays undefined when loading failed', async () => {
    const f = fresh({ loadAsync: jest.fn(async () => { throw new Error('x'); }) });
    const sink = {};
    await f.mod.loadScriptFont();
    await mount(f, sink);
    expect(sink.value).toBeUndefined();
  });

  it('is DancingScript for a component mounted after the load', async () => {
    const f = fresh();
    await f.mod.loadScriptFont();
    const sink = {};
    await mount(f, sink);
    expect(sink.value).toBe('DancingScript');
  });
});

describe('App.js', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'App.js'), 'utf8');
  it('calls loadScriptFont() beside loadJournalFonts(), not awaited', () => {
    expect(app).toMatch(/^loadScriptFont\(\);/m);
    expect(app).not.toMatch(/await\s+loadScriptFont/);
    expect(app).toMatch(/import \{ loadScriptFont \} from '\.\/src\/theme\/scriptFont'/);
  });
});

describe('the source never sets a fontWeight on the script family', () => {
  it('scriptFont.js has no fontWeight', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'scriptFont.js'), 'utf8');
    expect(src).not.toMatch(/fontWeight/);
  });
});
