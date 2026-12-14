/**
 * 052 T015 -- choosing who a face really is: the other people, named and unnamed, never this one.
 * Fails closed: a list that could not be read says so with Try again, never "nobody else".
 */
jest.mock('../../../api/PeopleApi', () => ({ getPeople: jest.fn() }));
jest.mock('../FaceTile', () => () => null);

import React from 'react';
import { Modal, Text, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { getPeople } from '../../../api/PeopleApi';
import PeoplePicker, {
  PICKER_TITLE, PICKER_LOAD_FAILED_TEXT, PICKER_EMPTY_TEXT,
} from '../PeoplePicker';
import { NO_NAME_TEXT } from '../PeopleList';

global.IS_REACT_ACT_ENVIRONMENT = true;

const texts = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const pressables = (r, id) => r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function');
const flush = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); }); }; // eslint-disable-line no-await-in-loop
const deferred = () => { let resolve; const promise = new Promise((res) => { resolve = res; }); return { promise, resolve }; };

const PEOPLE = [
  { id: 'p1', name: 'Sara' },
  { id: 'p2', name: 'Omar' },
  { id: 'p3', name: null },
];

let r;
const render = async (props = {}) => {
  const onPick = jest.fn(); const onClose = jest.fn();
  await act(async () => {
    r = renderer.create(<PeoplePicker visible excludeId="p1" onPick={onPick} onClose={onClose} {...props} />);
  });
  await flush();
  return { onPick, onClose };
};

beforeEach(() => {
  jest.clearAllMocks();
  getPeople.mockResolvedValue({ people: PEOPLE });
});
afterEach(() => act(() => { r?.unmount(); }));

it('lists the other people, named and unnamed, but not this one', async () => {
  await render();
  const all = texts(r);
  expect(all).toContain(PICKER_TITLE);
  expect(all).toContain('Omar');
  expect(all).toContain(NO_NAME_TEXT);
  expect(all).not.toContain('Sara');
  expect(pressables(r, 'people-picker-p1')).toHaveLength(0);
});

it('picking someone hands them over', async () => {
  const { onPick } = await render();
  act(() => pressables(r, 'people-picker-p2')[0].props.onPress());
  expect(onPick).toHaveBeenCalledWith(PEOPLE[1]);
});

it('a list that could not be read says so, never "nobody else", and Try again reads it again', async () => {
  getPeople.mockRejectedValueOnce(Object.assign(new Error('raw server words'), { status: 500 }));
  await render();
  expect(texts(r)).toContain(PICKER_LOAD_FAILED_TEXT);
  expect(texts(r)).not.toContain(PICKER_EMPTY_TEXT);
  expect(texts(r).join(' ')).not.toMatch(/raw server words/);
  await act(async () => { pressables(r, 'people-picker-retry')[0].props.onPress(); });
  await flush();
  expect(getPeople).toHaveBeenCalledTimes(2);
  expect(texts(r)).toContain('Omar');
});

it('an unexpected body is a failed read', async () => {
  getPeople.mockResolvedValueOnce({ nope: true });
  await render();
  expect(texts(r)).toContain(PICKER_LOAD_FAILED_TEXT);
});

it('says when there is nobody else', async () => {
  getPeople.mockResolvedValueOnce({ people: [PEOPLE[0]] });
  await render();
  expect(texts(r)).toContain(PICKER_EMPTY_TEXT);
});

it('a second Try again while reading asks only once', async () => {
  getPeople.mockRejectedValueOnce(new Error('x'));
  await render();
  const d = deferred();
  getPeople.mockReturnValueOnce(d.promise);
  act(() => { pressables(r, 'people-picker-retry')[0].props.onPress(); pressables(r, 'people-picker-retry')[0].props.onPress(); });
  expect(getPeople).toHaveBeenCalledTimes(2);
  await act(async () => { d.resolve({ people: PEOPLE }); });
});

it('reads the list fresh each time it opens, and nothing while closed', async () => {
  const props = { excludeId: 'p1', onPick: jest.fn(), onClose: jest.fn() };
  await act(async () => { r = renderer.create(<PeoplePicker visible={false} {...props} />); });
  expect(getPeople).not.toHaveBeenCalled();
  expect(r.toJSON()).toBeNull();
  await act(async () => { r.update(<PeoplePicker visible {...props} />); });
  await act(async () => { r.update(<PeoplePicker visible={false} {...props} />); });
  await act(async () => { r.update(<PeoplePicker visible {...props} />); });
  await flush();
  expect(getPeople).toHaveBeenCalledTimes(2);
});

it('Cancel and the back gesture close it', async () => {
  const { onClose } = await render();
  act(() => pressables(r, 'people-picker-cancel')[0].props.onPress());
  act(() => r.root.findByType(Modal).props.onRequestClose());
  expect(onClose).toHaveBeenCalledTimes(2);
});

it('T016: the same picker serves "Join someone in" with its own title, words and empty text', async () => {
  getPeople.mockResolvedValue({ people: [PEOPLE[0], PEOPLE[1]] });
  const { onPick } = await render({
    title: 'Who should join this person?',
    emptyText: 'There is nobody else to join in.',
    pickLabel: (name) => `Join ${name}`,
  });
  expect(texts(r)).toContain('Who should join this person?');
  expect(texts(r)).not.toContain(PICKER_TITLE);
  expect(pressables(r, 'people-picker-p2')[0].props.accessibilityLabel).toBe('Join Omar');
  act(() => pressables(r, 'people-picker-p2')[0].props.onPress());
  expect(onPick).toHaveBeenCalledWith(PEOPLE[1]);
  await act(async () => { r.unmount(); });
  getPeople.mockResolvedValue({ people: [PEOPLE[0]] });
  await render({ title: 'Who should join this person?', emptyText: 'There is nobody else to join in.' });
  expect(texts(r)).toContain('There is nobody else to join in.');
  expect(texts(r)).not.toContain(PICKER_EMPTY_TEXT);
});

describe('T016 fix: onClosed -- told only after the picker has finished closing', () => {
  const originalOS = Platform.OS;
  afterEach(() => { Platform.OS = originalOS; jest.useRealTimers(); });

  const closeIt = async (props) => {
    await act(async () => { r.update(<PeoplePicker visible={false} excludeId="p1" {...props} />); });
  };

  it('iOS: not when it is told to close, but once the sheet has gone (its onDismiss), and once only', async () => {
    Platform.OS = 'ios';
    jest.useFakeTimers();
    const onClosed = jest.fn();
    await render({ onClosed });
    await closeIt({ onClosed });
    expect(onClosed).not.toHaveBeenCalled();
    // The sheet is still there, closing, so iOS can say when it has gone.
    const modal = r.root.findByType(Modal);
    expect(modal.props.visible).toBe(false);
    act(() => modal.props.onDismiss());
    expect(onClosed).toHaveBeenCalledTimes(1);
    act(() => { jest.runAllTimers(); });
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(r.root.findAllByType(Modal)).toHaveLength(0);
  });

  it('iOS: if the sheet never says it has gone, still told once, a little later', async () => {
    Platform.OS = 'ios';
    jest.useFakeTimers();
    const onClosed = jest.fn();
    await render({ onClosed });
    await closeIt({ onClosed });
    expect(onClosed).not.toHaveBeenCalled();
    act(() => { jest.runAllTimers(); });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('Android: after the sheet has been taken away, not in the same moment', async () => {
    Platform.OS = 'android';
    jest.useFakeTimers();
    const onClosed = jest.fn();
    await render({ onClosed });
    await closeIt({ onClosed });
    expect(onClosed).not.toHaveBeenCalled();
    expect(r.root.findAllByType(Modal)).toHaveLength(0);
    act(() => { jest.runAllTimers(); });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('opened again before it finished closing, or taken away: never told', async () => {
    Platform.OS = 'ios';
    jest.useFakeTimers();
    const onClosed = jest.fn();
    await render({ onClosed });
    await closeIt({ onClosed });
    await act(async () => { r.update(<PeoplePicker visible excludeId="p1" onClosed={onClosed} />); });
    act(() => { jest.runAllTimers(); });
    expect(onClosed).not.toHaveBeenCalled();
    await closeIt({ onClosed });
    await act(async () => { r.unmount(); });
    act(() => { jest.runAllTimers(); });
    expect(onClosed).not.toHaveBeenCalled();
    r = null;
  });

  it('without onClosed (the move picker) nothing changes: closed means gone at once', async () => {
    Platform.OS = 'ios';
    await render();
    await closeIt({});
    expect(r.root.findAllByType(Modal)).toHaveLength(0);
  });
});
