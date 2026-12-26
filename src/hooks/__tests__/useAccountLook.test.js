/**
 * 073 T010 fix round 1 (C2) -- `useAccountLook` is the reactive read of the account's journal
 * look: seeded from `LookService.getCachedLookSync()` (never blocks first paint, same value
 * `JournalScreen`/`JournalEntryCard` already read before this fix), then updated whenever
 * `LookService`'s cache actually changes (a fetch resolving after mount, or a future save) via
 * `LookService.addListener`.
 *
 * It deliberately does NOT call `LookService.getLook()` itself -- many cards can mount this hook
 * at once (one per entry on screen), and this hook must not turn that into one fetch per card.
 * Triggering the actual fetch is `JournalScreen`'s own job (once per mount); this hook only
 * reacts to whatever `LookService` ends up holding.
 *
 * RED: `useAccountLook.js` does not exist yet.
 */
jest.mock('../../services/LookService', () => {
  const LookService = {
    getCachedLookSync: jest.fn(),
    addListener: jest.fn(() => () => {}),
  };
  return { __esModule: true, LookService, default: LookService };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { LookService } from '../../services/LookService';
import { useAccountLook } from '../useAccountLook';

global.IS_REACT_ACT_ENVIRONMENT = true;

const LOOK_A = { journalType: 'classic', backgroundId: 'classic-2', font: null, textSize: null, textColour: null };
const LOOK_B = { journalType: 'events', backgroundId: 'events-5', font: 'serif', textSize: 'large', textColour: '#112233' };

function mount() {
  const ref = { current: undefined };
  function Probe() {
    ref.current = useAccountLook();
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe />); });
  return { ref, unmount: () => act(() => root.unmount()) };
}

beforeEach(() => {
  LookService.getCachedLookSync.mockReturnValue(LOOK_A);
  LookService.addListener.mockImplementation(() => () => {});
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('useAccountLook', () => {
  it('seeds from LookService.getCachedLookSync() on first render, with no fetch of its own', () => {
    const { ref } = mount();

    expect(ref.current).toEqual(LOOK_A);
  });

  it('subscribes to LookService.addListener on mount', () => {
    mount();

    expect(LookService.addListener).toHaveBeenCalledTimes(1);
    expect(typeof LookService.addListener.mock.calls[0][0]).toBe('function');
  });

  it('updates when the subscribed callback fires with a new look (a fetch resolving after mount)', () => {
    let notify;
    LookService.addListener.mockImplementation((callback) => {
      notify = callback;
      return () => {};
    });

    const { ref } = mount();
    expect(ref.current).toEqual(LOOK_A);

    act(() => {
      notify(LOOK_B);
    });

    expect(ref.current).toEqual(LOOK_B);
  });

  it('unsubscribes on unmount', () => {
    const unsubscribe = jest.fn();
    LookService.addListener.mockReturnValue(unsubscribe);

    const { unmount } = mount();
    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
