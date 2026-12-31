// 059 T004: the look a person chose (White or Dark), kept on this phone under `@footprint/theme`.
// FR-005 a change repaints at once; FR-006 it is kept and read before the first screen;
// FR-007 a person who never chose sees White -- also when the old `system` value is stored, or
// when storage cannot be read.
import React from 'react';
import { Text, Modal } from 'react-native';
import { create, act } from 'react-test-renderer';

const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => {
      mockStore[key] = value;
    }),
    removeItem: jest.fn(async (key) => {
      delete mockStore[key];
    }),
    multiRemove: jest.fn(async () => {}),
  },
}));

// eslint-disable-next-line import/first
import AsyncStorage from '@react-native-async-storage/async-storage';
// eslint-disable-next-line import/first
import { LookProvider, PaletteOverride, useLook, readLook } from '../LookProvider';
// eslint-disable-next-line import/first
import { makeStyles } from '../makeStyles';
// eslint-disable-next-line import/first
import { palettes } from '../palettes';
// eslint-disable-next-line import/first
import SettingsService from '../../services/SettingsService';

const KEY = '@footprint/theme';

let seen;
function Probe() {
  seen = useLook();
  return <Text>{seen.look}</Text>;
}

async function render(element) {
  let tree;
  await act(async () => {
    tree = create(element);
  });
  return tree;
}

async function unmount(tree) {
  await act(async () => {
    tree.unmount();
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
  // An unreadable store is expected in some cases here; SettingsService warns about it.
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  seen = undefined;
});

describe('useLook', () => {
  it('outside a provider is White, so a component tested on its own keeps today\'s colours', async () => {
    const tree = await render(<Probe />);
    expect(seen.look).toBe('white');
    expect(seen.palette).toBe(palettes.white);
    expect(typeof seen.setLook).toBe('function');
    await unmount(tree);
  });
});

describe('LookProvider', () => {
  it('is White by default when nothing is stored (FR-007)', async () => {
    const tree = await render(
      <LookProvider>
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('white');
    expect(seen.palette).toBe(palettes.white);
    await unmount(tree);
  });

  it('reads the old stored `system` as White', async () => {
    mockStore[KEY] = 'system';
    const tree = await render(
      <LookProvider>
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('white');
    await unmount(tree);
  });

  it('reads a stored `dark` as Dark', async () => {
    mockStore[KEY] = 'dark';
    const tree = await render(
      <LookProvider>
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('dark');
    expect(seen.palette).toBe(palettes.dark);
    await unmount(tree);
  });

  it('is White when storage cannot be read', async () => {
    AsyncStorage.getItem.mockImplementationOnce(async () => {
      throw new Error('disk unreadable');
    });
    const tree = await render(
      <LookProvider>
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('white');
    await unmount(tree);
  });

  it('uses `initialLook` on the very first render, without reading storage again (FR-006)', () => {
    const looks = [];
    function FirstFrame() {
      looks.push(useLook().look);
      return null;
    }
    let tree;
    act(() => {
      tree = create(
        <LookProvider initialLook="dark">
          <FirstFrame />
        </LookProvider>,
      );
    });
    expect(looks[0]).toBe('dark');
    expect(new Set(looks)).toEqual(new Set(['dark']));
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('treats an unknown `initialLook` as White', async () => {
    const tree = await render(
      <LookProvider initialLook="system">
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('white');
    await unmount(tree);
  });

  it('repaints at once and saves the change (FR-005, US1 acceptance 1)', async () => {
    const tree = await render(
      <LookProvider initialLook="white">
        <Probe />
      </LookProvider>,
    );
    expect(seen.look).toBe('white');

    await act(async () => {
      seen.setLook('dark');
    });
    expect(seen.look).toBe('dark');
    expect(seen.palette).toBe(palettes.dark);
    expect(tree.root.findByType(Text).props.children).toBe('dark');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(KEY, 'dark');

    await act(async () => {
      seen.setLook('white');
    });
    expect(seen.look).toBe('white');
    expect(mockStore[KEY]).toBe('white');
    await unmount(tree);
  });

  it('keeps the new look on screen even if saving it fails', async () => {
    AsyncStorage.setItem.mockImplementationOnce(async () => {
      throw new Error('disk full');
    });
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const tree = await render(
      <LookProvider initialLook="white">
        <Probe />
      </LookProvider>,
    );
    await act(async () => {
      seen.setLook('dark');
    });
    expect(seen.look).toBe('dark');
    spy.mockRestore();
    await unmount(tree);
  });

  it('repaints when the setting is changed through SettingsService', async () => {
    const tree = await render(
      <LookProvider initialLook="white">
        <Probe />
      </LookProvider>,
    );
    await act(async () => {
      await SettingsService.setTheme('dark');
    });
    expect(seen.look).toBe('dark');
    await unmount(tree);
  });

  it('a stored read finishing late never overrides a choice already made', async () => {
    let release;
    AsyncStorage.getItem.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve('white');
        }),
    );
    const tree = await render(
      <LookProvider>
        <Probe />
      </LookProvider>,
    );
    await act(async () => {
      seen.setLook('dark');
    });
    await act(async () => {
      release();
    });
    expect(seen.look).toBe('dark');
    await unmount(tree);
  });
});

describe('readLook (App.js reads it before the first render)', () => {
  it.each([
    [null, 'white'],
    ['system', 'white'],
    ['light', 'white'],
    ['white', 'white'],
    ['dark', 'dark'],
  ])('stored %p reads as %p', async (stored, expected) => {
    if (stored !== null) mockStore[KEY] = stored;
    await expect(readLook()).resolves.toBe(expected);
  });

  it('is White when storage cannot be read', async () => {
    AsyncStorage.getItem.mockImplementationOnce(async () => {
      throw new Error('disk unreadable');
    });
    await expect(readLook()).resolves.toBe('white');
  });
});

describe('makeStyles', () => {
  const useStyles = makeStyles((p) => ({
    page: { backgroundColor: p.surface },
    label: { color: p.text },
  }));

  let styles;
  function Styled() {
    styles = useStyles();
    return null;
  }

  it('builds styles from the White palette outside a provider', async () => {
    const tree = await render(<Styled />);
    expect(styles.page.backgroundColor).toBe(palettes.white.surface);
    expect(styles.label.color).toBe(palettes.white.text);
    await unmount(tree);
  });

  it('rebuilds them when the look changes, and keeps one object per look', async () => {
    const tree = await render(
      <LookProvider initialLook="white">
        <Styled />
        <Probe />
      </LookProvider>,
    );
    const whiteStyles = styles;
    expect(styles.page.backgroundColor).toBe(palettes.white.surface);

    await act(async () => {
      seen.setLook('dark');
    });
    expect(styles.page.backgroundColor).toBe(palettes.dark.surface);
    expect(styles.label.color).toBe(palettes.dark.text);
    const darkStyles = styles;

    await act(async () => {
      seen.setLook('white');
    });
    expect(styles).toBe(whiteStyles);
    await act(async () => {
      seen.setLook('dark');
    });
    expect(styles).toBe(darkStyles);
    await unmount(tree);
  });
});

describe('makeStyles per palette (094 T002)', () => {
  const useStyles = makeStyles((p) => ({ page: { backgroundColor: p.surface } }));
  let styles;
  function Styled() {
    styles = useStyles();
    return null;
  }
  const other = { ...palettes.white, surface: '#123456' };

  it('two palettes under one look get different styles; the same palette object gets the same styles', async () => {
    const tree = await render(
      <LookProvider initialLook="white">
        <PaletteOverride palette={other}>
          <Styled />
        </PaletteOverride>
      </LookProvider>,
    );
    const overridden = styles;
    expect(overridden.page.backgroundColor).toBe('#123456');
    await act(async () => {
      tree.update(
        <LookProvider initialLook="white">
          <Styled />
        </LookProvider>,
      );
    });
    expect(styles).not.toBe(overridden);
    expect(styles.page.backgroundColor).toBe(palettes.white.surface);
    await act(async () => {
      tree.update(
        <LookProvider initialLook="white">
          <PaletteOverride palette={other}>
            <Styled />
          </PaletteOverride>
        </LookProvider>,
      );
    });
    expect(styles).toBe(overridden);
    await unmount(tree);
  });
});

describe('PaletteOverride (094 T002)', () => {
  const other = { ...palettes.white, surface: '#123456' };
  let inside;
  let outside;
  function Inside() {
    inside = useLook();
    return null;
  }
  function Outside() {
    outside = useLook();
    return null;
  }

  it('gives the parent look and setLook with the given palette, stable across renders', async () => {
    const tree = await render(
      <LookProvider initialLook="dark">
        <PaletteOverride palette={other}>
          <Inside />
        </PaletteOverride>
        <Outside />
      </LookProvider>,
    );
    expect(inside.look).toBe('dark');
    expect(inside.palette).toBe(other);
    expect(inside.setLook).toBe(outside.setLook);
    expect(outside.palette).toBe(palettes.dark);
    const first = inside;
    await act(async () => {
      tree.update(
        <LookProvider initialLook="dark">
          <PaletteOverride palette={other}>
            <Inside />
          </PaletteOverride>
          <Outside />
        </LookProvider>,
      );
    });
    expect(inside).toBe(first);
    await unmount(tree);
  });

  it('reaches Modal content and leaves siblings unchanged', async () => {
    let modalSeen;
    function InModal() {
      modalSeen = useLook();
      return null;
    }
    const tree = await render(
      <LookProvider initialLook="white">
        <PaletteOverride palette={other}>
          <Modal visible>
            <InModal />
          </Modal>
        </PaletteOverride>
        <Outside />
      </LookProvider>,
    );
    expect(modalSeen.palette).toBe(other);
    expect(outside.palette).toBe(palettes.white);
    await unmount(tree);
  });
});
