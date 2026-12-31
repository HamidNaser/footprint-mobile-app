/**
 * 088 T005 -- useAddRelativeForm: the logic of "Add a relative", shared by Classic and New.
 */
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../services/FamilyService', () => ({ addRelative: jest.fn(), updateRelative: jest.fn(), getJoins: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { addRelative, updateRelative, getJoins } from '../../services/FamilyService';
import { useAddRelativeForm, UNKNOWN } from '../useAddRelativeForm';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE = [{ id: 'me', name: 'Mira', isMe: true }, { id: 'p2', name: 'Yusuf' }];

function mount(params = { people: PEOPLE }, extra = {}) {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  const ref = { current: null };
  function Probe() {
    ref.current = useAddRelativeForm({ navigation, route: { params }, ...extra });
    return null;
  }
  act(() => { renderer.create(<Probe />); });
  return { ref, navigation };
}

beforeEach(() => jest.clearAllMocks());

describe('useAddRelativeForm', () => {
  it('offers the 16 words, nothing chosen, and "you" as the person by default', () => {
    const { ref } = mount();
    expect(ref.current.wordChoices).toHaveLength(16);
    expect(ref.current.word).toBeNull();
    expect(ref.current.personId).toBe('me');
    expect(ref.current.title).toBe('Add a relative');
    expect(ref.current.canSave).toBe(false);
  });

  it('lets the caller choose the first word, and hides the people for Not known yet', () => {
    const { ref } = mount(undefined, { initialWord: UNKNOWN });
    expect(ref.current.word).toBe(UNKNOWN);
    expect(ref.current.showPeople).toBe(false);
  });

  it('asks to choose a relationship before saving a new person', async () => {
    const { ref } = mount();
    act(() => ref.current.setName('Hamza'));
    await act(async () => { await ref.current.handleSave(); });
    expect(ref.current.error).toBe('Choose how they are related, or Not known yet.');
    expect(addRelative).not.toHaveBeenCalled();
  });

  it('saves with the word and person, then goes back', async () => {
    addRelative.mockResolvedValue({ id: 'b1' });
    const { ref, navigation } = mount();
    act(() => { ref.current.setName(' Hamza '); ref.current.setWord('Parent'); ref.current.setRelatedToId('p2'); });
    await act(async () => { await ref.current.handleSave(); });
    expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Hamza', relatedToId: 'p2', relationship: 'Parent' });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('keeps the form and shows the offline message on a failed save', async () => {
    addRelative.mockRejectedValue(Object.assign(new Error('x'), { offline: true }));
    const { ref, navigation } = mount();
    act(() => { ref.current.setName('Hamza'); ref.current.setWord(UNKNOWN); });
    await act(async () => { await ref.current.handleSave(); });
    expect(ref.current.error).toMatch(/A connection is needed to save/);
    expect(ref.current.name).toBe('Hamza');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('shows the joined message and opens the joined screen', async () => {
    updateRelative.mockRejectedValue(Object.assign(new Error('x'), { status: 409, reason: 'joined', joinId: 'j1' }));
    const join = { id: 'j1' };
    getJoins.mockResolvedValue([join]);
    const { ref, navigation } = mount({ people: PEOPLE, edit: { id: 'b1', name: 'Hamza' } });
    expect(ref.current.title).toBe('Edit details');
    await act(async () => { await ref.current.handleSave(); });
    expect(ref.current.error).toBe('This box is joined; undo the join to edit it.');
    expect(ref.current.joinId).toBe('j1');
    await act(async () => { await ref.current.openJoined(); });
    expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join });
  });

  it('places a kept box in the tree with only the connection', async () => {
    updateRelative.mockResolvedValue({});
    const { ref, navigation } = mount({ people: PEOPLE, place: { id: 'p2', name: 'Yusuf' } });
    expect(ref.current.title).toBe('Place in the tree');
    expect(ref.current.people.map((p) => p.id)).toEqual(['me']);
    expect(ref.current.showUnknown).toBe(false);
    act(() => ref.current.setWord('Parent'));
    await act(async () => { await ref.current.handleSave(); });
    expect(updateRelative).toHaveBeenCalledWith('tok', 'p2', { relatedToId: 'me', relationship: 'Parent' });
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
