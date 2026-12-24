/**
 * @jest-environment jsdom
 */
// Feature 076 T027 (FR-009, US4 scenario 1): on the phone browser the photo is chosen with the
// browser's own file chooser. Choosing nothing is not an error; a file the browser cannot read
// shows the plain message.
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'files', available: true, message: '' })),
  fileUnreadableMessage: () => 'Unreadable file.',
}));

const { checkAbility } = require('../../../web/abilities');
const { pickMedia, MediaPicker } = require('../MediaPicker.web');
const UNREADABLE_FILE_MESSAGE = 'Unreadable file.';

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);
const texts = (r) => leaves(r.toJSON()).join(' ');

// Stand in for the browser's file chooser: the next created <input type=file> is "answered" with `files`.
function answerChooserWith(files, { cancel = false } = {}) {
  const real = document.createElement.bind(document);
  jest.spyOn(document, 'createElement').mockImplementation((tag) => {
    const el = real(tag);
    if (tag === 'input') {
      el.click = () => {
        if (cancel) return el.oncancel && el.oncancel();
        Object.defineProperty(el, 'files', { value: files });
        el.onchange({ target: el });
      };
    }
    return el;
  });
  global.URL = { createObjectURL: jest.fn(() => 'blob:abc') };
}

const goodFile = () => new File(['x'], 'lake.jpg', { type: 'image/jpeg' });
const unreadableFile = () => {
  const f = new File(['x'], 'bad.jpg', { type: 'image/jpeg' });
  f.slice = () => {
    throw new Error('NotReadableError');
  };
  return f;
};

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

afterEach(() => jest.restoreAllMocks());

describe('MediaPicker (web)', () => {
  it('returns the chosen photo as an asset with a blob address', async () => {
    answerChooserWith([goodFile()]);
    const r = await pickMedia({ mediaType: 'images' });
    expect(r.canceled).toBe(false);
    expect(r.assets[0]).toMatchObject({ uri: 'blob:abc', type: 'image', fileName: 'lake.jpg' });
  });

  it('treats choosing nothing as a plain cancel, not an error', async () => {
    answerChooserWith([]);
    const r = await pickMedia();
    expect(r).toEqual({ canceled: true, assets: null });
  });

  it('treats closing the chooser as a plain cancel', async () => {
    answerChooserWith([], { cancel: true });
    const r = await pickMedia();
    expect(r).toEqual({ canceled: true, assets: null });
  });

  it('reports a file the browser cannot read with the plain message', async () => {
    answerChooserWith([unreadableFile()]);
    const r = await pickMedia();
    expect(r.canceled).toBe(true);
    expect(r.assets).toBeNull();
    expect(r.error).toBe(UNREADABLE_FILE_MESSAGE);
  });

  it('shows the message on screen and does not attach anything when the file cannot be read', async () => {
    answerChooserWith([unreadableFile()]);
    const onMediaSelected = jest.fn();
    let r;
    await act(async () => {
      r = createTracked(<MediaPicker onMediaSelected={onMediaSelected} />);
    });
    await act(async () => {
      r.root.findAll((n) => n.props.onPress && n.props.style)[0].props.onPress();
      await new Promise((done) => setTimeout(done, 30)); // the file read finishes on its own clock
    });
    expect(texts(r)).toContain(UNREADABLE_FILE_MESSAGE);
    expect(onMediaSelected).not.toHaveBeenCalled();
  });

  it('says the shared browser message and offers nothing to press when files cannot be opened', async () => {
    checkAbility.mockReturnValueOnce({ ability: 'files', available: false, message: 'Your browser can not open files.' });
    let r;
    await act(async () => {
      r = createTracked(<MediaPicker onMediaSelected={jest.fn()} />);
    });
    expect(texts(r)).toContain('Your browser can not open files.');
  });

  it('hands the chosen photo to the caller', async () => {
    answerChooserWith([goodFile()]);
    const onMediaSelected = jest.fn();
    let r;
    await act(async () => {
      r = createTracked(<MediaPicker onMediaSelected={onMediaSelected} />);
    });
    await act(async () => {
      r.root.findAll((n) => n.props.onPress && n.props.style)[0].props.onPress();
      await new Promise((done) => setTimeout(done, 30)); // the file read finishes on its own clock
    });
    expect(onMediaSelected).toHaveBeenCalledWith([expect.objectContaining({ uri: 'blob:abc' })]);
  });
});
