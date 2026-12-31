/**
 * @jest-environment jsdom
 */
// Feature 076 (FR-009): a screen that throws in the phone browser shows a plain message and a
// Reload button, never a blank page. On iOS and Android the plain file only passes children on.
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const WebBoundary = require('../WebErrorBoundary.web').default;
const NativeBoundary = require('../WebErrorBoundary').default;

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);
const texts = (r) => leaves(r.toJSON()).join(' ');

function Boom() {
  throw new Error('screen broke');
}

let errorSpy;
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
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

describe('WebErrorBoundary (web)', () => {
  it('renders its children when nothing throws', () => {
    let r;
    act(() => {
      r = createTracked(
        <WebBoundary>
          <Text>all fine</Text>
        </WebBoundary>,
      );
    });
    expect(texts(r)).toBe('all fine');
  });

  it('shows a plain Something went wrong message with a Reload button when a child throws', () => {
    let r;
    act(() => {
      r = createTracked(
        <WebBoundary>
          <Boom />
        </WebBoundary>,
      );
    });
    const t = texts(r);
    expect(t).toMatch(/Something went wrong/);
    expect(t).toMatch(/Reload/);
    expect(t).not.toMatch(/screen broke/);
    expect(r.root.findAllByType(TouchableOpacity)).toHaveLength(1);
  });

  it('reloads the page when Reload is pressed', () => {
    const onReload = jest.fn();
    let r;
    act(() => {
      r = createTracked(
        <WebBoundary onReload={onReload}>
          <Boom />
        </WebBoundary>,
      );
    });
    act(() => r.root.findByType(TouchableOpacity).props.onPress());
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('calls window.location.reload by default', () => {
    const reload = jest.fn();
    const original = window.location;
    delete window.location;
    window.location = { reload };
    try {
      let r;
      act(() => {
        r = createTracked(
          <WebBoundary>
            <Boom />
          </WebBoundary>,
        );
      });
      act(() => r.root.findByType(TouchableOpacity).props.onPress());
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      window.location = original;
    }
  });
});

describe('WebErrorBoundary look', () => {
  const { palettes } = require('../../theme/palettes');
  const { View } = require('react-native');
  const bg = (look) => {
    let r;
    act(() => {
      r = createTracked(
        <WebBoundary look={look}>
          <Boom />
        </WebBoundary>,
      );
    });
    return TestRenderer.act ? r.root.findAllByType(View)[0].props.style.reduce((a, x) => ({ ...a, ...x }), {}).backgroundColor : null;
  };

  it('uses the Dark palette when the look is dark', () => {
    expect(bg('dark')).toBe(palettes.dark.surface);
  });

  it('falls back to White for white, missing or unknown looks', () => {
    expect(bg('white')).toBe(palettes.white.surface);
    expect(bg(undefined)).toBe(palettes.white.surface);
    expect(bg('purple')).toBe(palettes.white.surface);
  });
});

describe('WebErrorBoundary (native)', () => {
  it('renders children unchanged', () => {
    let r;
    act(() => {
      r = createTracked(
        <NativeBoundary>
          <Text>on the phone</Text>
        </NativeBoundary>,
      );
    });
    expect(texts(r)).toBe('on the phone');
  });
});
