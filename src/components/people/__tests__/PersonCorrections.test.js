/**
 * 052 T015 -- putting mistakes right on a person's faces: the per-face sheet (confirm / not this
 * person / move), the ticked-faces bar (split / not this person), the counted face changes and the
 * plain words said after each.
 */
jest.mock('../../../api/PeopleApi', () => ({ updateFace: jest.fn() }));

import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { updateFace } from '../../../api/PeopleApi';
import {
  runFaceChanges, FaceActionsSheet, TickedFacesBar,
  confirmFaceText, REJECT_FACE_TEXT, MOVE_FACE_TEXT, splitText, rejectTickedText,
  confirmedText, rejectedText, movedText, countedText, FACE_CHANGE_FAILED_TEXT, ATTRIBUTED,
  JOIN_BUTTON_TEXT, FORGET_PERSON_BUTTON_TEXT, joinConfirmText, joinedText, JOIN_FAILED_TEXT, otherGoneText,
  JOIN_PICKER_CLOSE_LABEL,
  forgetConfirmTitle, FORGET_PERSON_CONFIRM_TEXT, forgottenText, FORGET_PERSON_FAILED_TEXT,
} from '../PersonCorrections';

global.IS_REACT_ACT_ENVIRONMENT = true;

const apiError = (status) => Object.assign(new Error(`raw server words ${status}`), { status });
const texts = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const byId = (r, id) => r.root.find((n) => n.props.testID === id && typeof n.props.onPress === 'function');

beforeEach(() => jest.clearAllMocks());

describe('runFaceChanges', () => {
  it('confirm sends {action: confirm} per face and counts what the server recorded', async () => {
    updateFace.mockImplementation((id) => Promise.resolve(
      id === 'f2' ? { id, personId: 'p1', assignment: 'auto' } : { id, personId: 'p1', assignment: 'confirmed' },
    ));
    const result = await runFaceChanges(['f1', 'f2'], 'confirm', 'p1');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'confirm' });
    expect(updateFace).toHaveBeenCalledWith('f2', { action: 'confirm' });
    // f2 came back unconfirmed: the change was not recorded, so it is not counted as done.
    expect(result).toEqual({ changed: ['f1'], failed: ['f2'] });
  });

  it('not this person is done when the face is no longer on this person', async () => {
    updateFace.mockImplementation((id) => (id === 'f3'
      ? Promise.reject(apiError(500))
      : Promise.resolve({ id, personId: 'p1', assignment: 'rejected' })));
    const result = await runFaceChanges(['f1', 'f2', 'f3'], 'reject', 'p1');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reject' });
    expect(result.changed.sort()).toEqual(['f1', 'f2']);
    expect(result.failed).toEqual(['f3']);
  });

  it('move sends the other person and is done only when the face is now theirs', async () => {
    updateFace.mockResolvedValueOnce({ id: 'f1', personId: 'p2', assignment: 'confirmed' });
    expect(await runFaceChanges(['f1'], 'reassign', 'p1', 'p2')).toEqual({ changed: ['f1'], failed: [] });
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reassign', personId: 'p2' });
    updateFace.mockResolvedValueOnce({ id: 'f1', personId: 'p1', assignment: 'auto' });
    expect(await runFaceChanges(['f1'], 'reassign', 'p1', 'p2')).toEqual({ changed: [], failed: ['f1'] });
  });

  it('an answer in an unexpected shape is a face that could not be changed', async () => {
    updateFace.mockResolvedValue(undefined);
    expect(await runFaceChanges(['f1'], 'reject', 'p1')).toEqual({ changed: [], failed: ['f1'] });
  });
});

describe('words', () => {
  it('are plain and counted', () => {
    expect(confirmFaceText('Sara')).toBe('This is Sara');
    expect(confirmFaceText('')).toBe('Yes, this is them');
    expect(confirmedText('Sara')).toBe('Confirmed: that face is Sara.');
    expect(confirmedText('')).toBe('Confirmed: that face is them.');
    expect(rejectedText(1, 'Sara')).toBe('That face was taken off Sara.');
    expect(rejectedText(3, '')).toBe('3 faces were taken off this person.');
    expect(movedText('Omar')).toBe('Moved that face to Omar.');
    expect(movedText('')).toBe('Moved that face to someone with no name yet.');
    expect(countedText(2, 1)).toBe("2 changed, 1 couldn't be changed. Those are still ticked.");
    expect(splitText(2)).toBe('Split into a new person (2)');
    expect(rejectTickedText(2)).toBe('Not this person (2)');
    expect(FACE_CHANGE_FAILED_TEXT).not.toMatch(/raw|server/i);
  });
});

describe('words for join and forget (T016, FR-009)', () => {
  it('the attributed assignments are defined once, here', () => {
    expect(ATTRIBUTED).toEqual(['auto', 'confirmed']);
  });

  it('join: says the two become one and it cannot be undone, naming both', () => {
    expect(JOIN_BUTTON_TEXT).toBe('Join someone into this person');
    expect(joinConfirmText('Omar', 'Sara')).toMatch(/Omar and Sara become one person/);
    expect(joinConfirmText('Omar', 'Sara')).toMatch(/cannot be undone/);
    // Unnamed people are still named plainly, never "undefined" or "null".
    expect(joinConfirmText('', '')).not.toMatch(/undefined|null/);
    expect(joinConfirmText('', '')).toMatch(/cannot be undone/);
    expect(joinedText('Omar', 'Sara')).toBe('Omar and Sara are now one person.');
    expect(JOIN_FAILED_TEXT).toBe("The join didn't finish. Try again.");
    // The other person gone: named when known, and nothing was joined.
    expect(otherGoneText('Omar')).toBe('Omar is no longer here, so nothing was joined.');
    expect(otherGoneText('')).toBe('The person you picked is no longer here, so nothing was joined.');
    expect(JOIN_PICKER_CLOSE_LABEL).toBe('Close without joining anyone');
  });

  it('forget: says what was learned is erased, photos stay, and it cannot be undone', () => {
    expect(FORGET_PERSON_BUTTON_TEXT).toBe('Forget this person');
    expect(forgetConfirmTitle('Sara')).toBe('Forget Sara?');
    expect(forgetConfirmTitle('')).toBe('Forget this person?');
    expect(FORGET_PERSON_CONFIRM_TEXT).toMatch(/erases what was learned/);
    expect(FORGET_PERSON_CONFIRM_TEXT).toMatch(/cannot be undone/);
    expect(FORGET_PERSON_CONFIRM_TEXT).toMatch(/photos stay/);
    expect(FORGET_PERSON_FAILED_TEXT).toBe("Forgetting this person didn't finish. Try again.");
  });

  it("forgotten: only the server's own count, never an invented one", () => {
    expect(forgottenText(1)).toBe('Forgotten. 1 face was forgotten. Your photos stay.');
    expect(forgottenText(4)).toBe('Forgotten. 4 faces were forgotten. Your photos stay.');
    expect(forgottenText(null)).toBe('Forgotten. Your photos stay.');
    expect(forgottenText(undefined)).toBe('Forgotten. Your photos stay.');
  });
});

describe('FaceActionsSheet', () => {
  const render = (props = {}) => {
    const handlers = { onConfirm: jest.fn(), onReject: jest.fn(), onMove: jest.fn(), onClose: jest.fn() };
    let r;
    act(() => { r = renderer.create(<FaceActionsSheet visible displayName="Sara" {...handlers} {...props} />); });
    return { r, ...handlers };
  };

  it('offers confirm, not this person and move', () => {
    const { r, onConfirm, onReject, onMove } = render();
    expect(texts(r)).toEqual(expect.arrayContaining([confirmFaceText('Sara'), REJECT_FACE_TEXT, MOVE_FACE_TEXT]));
    act(() => byId(r, 'face-confirm').props.onPress());
    act(() => byId(r, 'face-reject').props.onPress());
    act(() => byId(r, 'face-move').props.onPress());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('closes on Cancel and the back gesture, and shows nothing when not visible', () => {
    const { r, onClose } = render();
    act(() => byId(r, 'face-actions-cancel').props.onPress());
    act(() => r.root.findByType(Modal).props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(2);
    let hidden;
    act(() => { hidden = renderer.create(<FaceActionsSheet visible={false} displayName="Sara" />); });
    expect(hidden.toJSON()).toBeNull();
  });

  it('while busy nothing fires', () => {
    const { r, onConfirm, onReject, onMove } = render({ busy: true });
    act(() => byId(r, 'face-confirm').props.onPress());
    act(() => byId(r, 'face-reject').props.onPress());
    act(() => byId(r, 'face-move').props.onPress());
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onReject).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe('TickedFacesBar', () => {
  it('offers split and not this person for the ticked faces, counted', () => {
    const onSplit = jest.fn(); const onReject = jest.fn();
    let r;
    act(() => { r = renderer.create(<TickedFacesBar count={2} onSplit={onSplit} onReject={onReject} />); });
    expect(texts(r)).toEqual(expect.arrayContaining([splitText(2), rejectTickedText(2)]));
    act(() => byId(r, 'ticked-split').props.onPress());
    act(() => byId(r, 'ticked-reject').props.onPress());
    expect(onSplit).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it('with nothing ticked, or while busy, nothing fires', () => {
    const onSplit = jest.fn(); const onReject = jest.fn();
    let r;
    act(() => { r = renderer.create(<TickedFacesBar count={0} onSplit={onSplit} onReject={onReject} />); });
    act(() => byId(r, 'ticked-split').props.onPress());
    act(() => { r.update(<TickedFacesBar count={2} busy onSplit={onSplit} onReject={onReject} />); });
    act(() => byId(r, 'ticked-split').props.onPress());
    act(() => byId(r, 'ticked-reject').props.onPress());
    expect(onSplit).not.toHaveBeenCalled();
    expect(onReject).not.toHaveBeenCalled();
  });
});
