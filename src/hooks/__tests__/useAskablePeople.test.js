/**
 * 053 T005 (US1) -- useAskablePeople: "Who should we ask?", failing closed.
 */

let mockToken = 'tok';
let mockUser = { id: 'me' };
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mockToken, user: mockUser }),
}));

jest.mock('../../services/FamilyService', () => ({
  getFamilyTree: jest.fn(),
}));
jest.mock('../../services/SocialService', () => ({
  getFriends: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { getFamilyTree } from '../../services/FamilyService';
import { getFriends } from '../../services/SocialService';
import { useAskablePeople } from '../useAskablePeople';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(place) {
  const ref = { current: null };
  function Probe({ place: p }) {
    ref.current = useAskablePeople(p);
    return null;
  }
  let root;
  act(() => {
    root = renderer.create(<Probe place={place} />);
  });
  return {
    ref,
    rerender: (p) => act(() => root.update(<Probe place={p} />)),
    unmount: () => act(() => root.unmount()),
  };
}

const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

const member = (overrides) => ({
  id: overrides.id,
  name: overrides.name,
  avatar: overrides.avatar ?? null,
  linkedUserId: overrides.linkedUserId ?? overrides.id,
  isMe: overrides.isMe ?? false,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockToken = 'tok';
  mockUser = { id: 'me' };
});

describe('useAskablePeople', () => {
  it('groups those with a memory at this place first, then family and friends', async () => {
    getFamilyTree.mockResolvedValue({
      members: [
        member({ id: 'me', name: 'Me', isMe: true }),
        member({ id: 'omar', name: 'Omar' }),
        member({ id: 'layla', name: 'Layla' }),
        // No linked account: not askable.
        { id: 'ghost', name: 'No Account', linkedUserId: null, isMe: false },
      ],
    });
    getFriends.mockResolvedValue([{ id: 'mike', name: 'Mike', avatar: null }]);

    const place = {
      years: [
        { year: 2020, people: [{ userId: 'omar', memoryCount: 2 }, { userId: 'mike', memoryCount: 0 }] },
      ],
    };

    const h = mount(place);
    expect(h.ref.current.isLoading).toBe(true);
    await flush();

    expect(h.ref.current.isLoading).toBe(false);
    expect(h.ref.current.error).toBeNull();
    expect(h.ref.current.people.hasMemoriesHere.map((p) => p.id)).toEqual(['omar']);
    expect(h.ref.current.people.familyAndFriends.map((p) => p.id).sort()).toEqual(['layla', 'mike']);
    // Owner and accountless tree members are never askable.
    expect(h.ref.current.people.hasMemoriesHere.concat(h.ref.current.people.familyAndFriends))
      .not.toEqual(expect.arrayContaining([expect.objectContaining({ id: 'me' })]));
  });

  it('is empty (not an error) when there is no family or friends at all', async () => {
    getFamilyTree.mockResolvedValue({ members: [member({ id: 'me', name: 'Me', isMe: true })] });
    getFriends.mockResolvedValue([]);

    const h = mount(null);
    await flush();

    expect(h.ref.current.error).toBeNull();
    expect(h.ref.current.isEmpty).toBe(true);
    expect(h.ref.current.people.hasMemoriesHere).toEqual([]);
    expect(h.ref.current.people.familyAndFriends).toEqual([]);
  });

  it('fails closed: family failing drops the whole list, not just the friends half', async () => {
    getFamilyTree.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    getFriends.mockResolvedValue([{ id: 'mike', name: 'Mike' }]);

    const h = mount(null);
    await flush();

    expect(h.ref.current.people).toBeNull();
    expect(h.ref.current.isEmpty).toBe(false);
    expect(h.ref.current.error).toBeTruthy();
  });

  it('fails closed: friends failing drops the whole list, not just the family half', async () => {
    getFamilyTree.mockResolvedValue({ members: [member({ id: 'omar', name: 'Omar' })] });
    getFriends.mockRejectedValue(new Error('down'));

    const h = mount(null);
    await flush();

    expect(h.ref.current.people).toBeNull();
    expect(h.ref.current.error).toBeTruthy();
  });

  it('retry re-fetches and can recover', async () => {
    getFamilyTree.mockRejectedValueOnce(new Error('down'));
    getFriends.mockResolvedValue([]);

    const h = mount(null);
    await flush();
    expect(h.ref.current.error).toBeTruthy();

    getFamilyTree.mockResolvedValueOnce({ members: [member({ id: 'omar', name: 'Omar' })] });
    await act(async () => {
      await h.ref.current.retry();
    });

    expect(h.ref.current.error).toBeNull();
    expect(h.ref.current.people.familyAndFriends.map((p) => p.id)).toEqual(['omar']);
  });
});

describe('useAskablePeople (final review)', () => {
  it('never offers a "probably" person under Family and friends (SC-003)', async () => {
    getFamilyTree.mockResolvedValue({
      members: [
        member({ id: 'me', name: 'Me', isMe: true }),
        member({ id: 'layla', name: 'Layla' }),
        { ...member({ id: 'idris', name: 'Idris' }), probable: { word: 'Uncle' } },
      ],
    });
    getFriends.mockResolvedValue([]);
    const h = mount(null);
    await flush();
    expect(h.ref.current.people.familyAndFriends.map((p) => p.id)).toEqual(['layla']);
  });
});
