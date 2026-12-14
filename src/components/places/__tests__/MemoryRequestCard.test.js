/**
 * 053 T005 (US1) -- MemoryRequestCard: the real "Who should we ask?" picker.
 *
 * Covers (per contracts/screens.md and spec.md US1):
 *  - ordering: "Have memories here" group before "Family and friends"
 *  - empty state: "Add family or friends first."
 *  - load failure: no list, "Couldn't load your family and friends." + Try again
 *  - a successful send: "Your question was sent to <name>."
 *  - a partial failure: names exactly who failed, keeps the words, never claims "sent" for them
 */

import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('../../../hooks/useAskablePeople');
jest.mock('../../../api/PlacesApi', () => ({
  createMemoryRequest: jest.fn(),
}));

import { useAskablePeople } from '../../../hooks/useAskablePeople';
import { createMemoryRequest } from '../../../api/PlacesApi';
import MemoryRequestCard, { joinNames } from '../MemoryRequestCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (id, name) => ({ id, name, avatar: null });

const render = (el) => {
  let tree;
  act(() => {
    tree = create(el);
  });
  return tree;
};

const findByTestId = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID);
const pressable = (tree, testID) => findByTestId(tree, testID).find((n) => typeof n.props?.onPress === 'function');
const textIn = (node) => {
  const texts = [];
  node.findAll((n) => typeof n.type === 'string' || typeof n.type === 'function').forEach((n) => {
    const { children } = n.props ?? {};
    if (typeof children === 'string') texts.push(children);
    else if (Array.isArray(children)) children.forEach((c) => typeof c === 'string' && texts.push(c));
  });
  return texts.join(' ');
};
const hasText = (tree, text) => {
  try {
    return textIn(tree.root).includes(text);
  } catch {
    return false;
  }
};

const place = { id: 'niagara', name: 'Niagara Falls', years: [] };

const baseHookResult = (overrides = {}) => ({
  people: { hasMemoriesHere: [], familyAndFriends: [] },
  isEmpty: false,
  isLoading: false,
  error: null,
  retry: jest.fn(),
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('joinNames', () => {
  it('joins plainly', () => {
    expect(joinNames(['Omar'])).toBe('Omar');
    expect(joinNames(['Omar', 'Mike'])).toBe('Omar and Mike');
    expect(joinNames(['Omar', 'Mike', 'Layla'])).toBe('Omar, Mike and Layla');
  });
});

describe('ordering', () => {
  it('shows "Have memories here" before "Family and friends", each with its people', () => {
    useAskablePeople.mockReturnValue(
      baseHookResult({
        people: {
          hasMemoriesHere: [person('omar', 'Omar')],
          familyAndFriends: [person('mike', 'Mike'), person('layla', 'Layla')],
        },
      })
    );

    const tree = render(<MemoryRequestCard visible place={place} onClose={() => {}} />);

    const labels = tree.root
      .findAll((n) => typeof n.type === 'string' && typeof n.props?.children === 'string' && ['Have memories here', 'Family and friends'].includes(n.props.children))
      .map((n) => n.props.children);
    expect(labels).toEqual(['Have memories here', 'Family and friends']);

    expect(findByTestId(tree, 'askable-person-omar').length).toBeGreaterThan(0);
    expect(findByTestId(tree, 'askable-person-mike').length).toBeGreaterThan(0);
    expect(findByTestId(tree, 'askable-person-layla').length).toBeGreaterThan(0);
  });
});

describe('empty state', () => {
  it('says to add family or friends first, and offers nobody', () => {
    useAskablePeople.mockReturnValue(baseHookResult({ isEmpty: true, people: { hasMemoriesHere: [], familyAndFriends: [] } }));

    const tree = render(<MemoryRequestCard visible place={place} onClose={() => {}} />);

    expect(hasText(tree, 'Add family or friends first.')).toBe(true);
    expect(findByTestId(tree, 'ask-send-button')).toHaveLength(0);
  });
});

describe('load failure', () => {
  it('shows no list, says it could not load, and offers Try again', () => {
    const retry = jest.fn();
    useAskablePeople.mockReturnValue(
      baseHookResult({ people: null, error: { message: 'down' }, retry })
    );

    const tree = render(<MemoryRequestCard visible place={place} onClose={() => {}} />);

    expect(hasText(tree, "Couldn't load your family and friends.")).toBe(true);
    expect(findByTestId(tree, 'askable-person-omar')).toHaveLength(0);
    expect(findByTestId(tree, 'ask-send-button')).toHaveLength(0);

    act(() => {
      pressable(tree, 'askable-retry').props.onPress();
    });
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('sending', () => {
  const setup = () => {
    useAskablePeople.mockReturnValue(
      baseHookResult({
        people: { hasMemoriesHere: [], familyAndFriends: [person('omar', 'Omar'), person('mike', 'Mike')] },
      })
    );
    return render(<MemoryRequestCard visible place={place} onClose={() => {}} />);
  };

  const type = (tree, text) => {
    const input = pressable(tree, 'ask-message-input') || findByTestId(tree, 'ask-message-input')[0];
    act(() => {
      input.props.onChangeText(text);
    });
  };

  it('a successful send says it was sent to that name', async () => {
    createMemoryRequest.mockResolvedValue({ id: 'r1' });
    const tree = setup();

    act(() => {
      pressable(tree, 'askable-person-omar').props.onPress();
    });
    type(tree, 'Tell me about this place!');

    await act(async () => {
      await pressable(tree, 'ask-send-button').props.onPress();
    });

    expect(createMemoryRequest).toHaveBeenCalledWith({
      placeId: 'niagara',
      requestedFromId: 'omar',
      placeName: 'Niagara Falls',
      message: 'Tell me about this place!',
      aboutEntryId: undefined,
    });
    expect(hasText(tree, 'Your question was sent to Omar.')).toBe(true);
  });

  it('a partial failure names exactly who it was not sent to, and never claims it was sent for them', async () => {
    createMemoryRequest.mockImplementation(({ requestedFromId }) =>
      requestedFromId === 'omar' ? Promise.resolve({ id: 'r1' }) : Promise.reject(new Error('refused'))
    );
    const tree = setup();

    act(() => {
      pressable(tree, 'askable-person-omar').props.onPress();
      pressable(tree, 'askable-person-mike').props.onPress();
    });
    type(tree, 'Tell me about this place!');

    await act(async () => {
      await pressable(tree, 'ask-send-button').props.onPress();
    });

    expect(hasText(tree, 'Your question was sent to Omar.')).toBe(true);
    expect(hasText(tree, 'Not sent to Mike. Try again.')).toBe(true);
    // The words are kept, so Try again can be pressed without retyping.
    expect(findByTestId(tree, 'ask-message-input')[0].props.value).toBe('Tell me about this place!');
  });

  it('keeps Send disabled with nobody selected or no message', () => {
    const tree = setup();
    expect(pressable(tree, 'ask-send-button').props.disabled).toBe(true);

    act(() => {
      pressable(tree, 'askable-person-omar').props.onPress();
    });
    expect(pressable(tree, 'ask-send-button').props.disabled).toBe(true);
  });
});

describe('closing', () => {
  it('nothing renders when not visible', () => {
    useAskablePeople.mockReturnValue(baseHookResult());
    const tree = render(<MemoryRequestCard visible={false} place={place} onClose={() => {}} />);
    expect(tree.toJSON()).toBeNull();
  });

  it('close button calls onClose', () => {
    useAskablePeople.mockReturnValue(baseHookResult());
    const onClose = jest.fn();
    const tree = render(<MemoryRequestCard visible place={place} onClose={onClose} />);
    act(() => {
      pressable(tree, 'ask-close-button').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
