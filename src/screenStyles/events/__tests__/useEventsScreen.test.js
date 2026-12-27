/**
 * 096 T002 -- the one hook both Events screens (Classic and New) use. Its values are the
 * contract's: activeTab, setActiveTab, events, isLoading, error, refreshing, onRefresh, onRetry,
 * onSelect, onCreate. Behaviour is moved as it was from EventsScreen.
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../hooks/useEvents', () => ({ useEvents: jest.fn() }));

const mockNavigate = jest.fn();
const mockListeners = {};
const mockNavigation = {
  navigate: (...a) => mockNavigate(...a),
  addListener: (name, fn) => {
    mockListeners[name] = fn;
    return () => {
      delete mockListeners[name];
    };
  },
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const { useEvents } = require('../../../hooks/useEvents');
const { useEventsScreen } = require('../useEventsScreen');

const refresh = jest.fn();
let latest;
function Probe({ route }) {
  latest = useEventsScreen(route);
  return null;
}
const mount = (route) => {
  let r;
  act(() => {
    r = renderer.create(<Probe route={route} />);
  });
  return r;
};

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockListeners).forEach((k) => delete mockListeners[k]);
  useEvents.mockReturnValue({ events: [{ id: 'e1' }], isLoading: false, error: null, refresh });
});

describe('useEventsScreen', () => {
  it('returns the contract values', () => {
    mount();
    expect(Object.keys(latest).sort()).toEqual(
      [
        'activeTab', 'setActiveTab', 'events', 'isLoading', 'error',
        'refreshing', 'onRefresh', 'onRetry', 'onSelect', 'onCreate',
      ].sort()
    );
    expect(latest.events).toEqual([{ id: 'e1' }]);
    expect(latest.isLoading).toBe(false);
    expect(latest.error).toBeNull();
    expect(latest.refreshing).toBe(false);
    expect(latest.onRetry).toBe(refresh);
  });

  it('starts on my without a route, with an unknown tab, and on initialTab when valid', () => {
    mount();
    expect(latest.activeTab).toBe('my');
    mount({ params: { initialTab: 'nope' } });
    expect(latest.activeTab).toBe('my');
    mount({ params: { initialTab: 'drafts' } });
    expect(latest.activeTab).toBe('drafts');
  });

  it('setActiveTab changes the tab asked of useEvents', () => {
    mount();
    act(() => latest.setActiveTab('invites'));
    expect(latest.activeTab).toBe('invites');
    expect(useEvents).toHaveBeenLastCalledWith('invites');
  });

  it('onSelect opens EventDetail and onCreate opens EventForm in create mode', () => {
    mount();
    const event = { id: 'e1', title: 'x' };
    latest.onSelect(event);
    expect(mockNavigate).toHaveBeenCalledWith('EventDetail', { eventId: 'e1', event });
    latest.onCreate();
    expect(mockNavigate).toHaveBeenCalledWith('EventForm', { mode: 'create' });
  });

  it('onRefresh sets refreshing for 600 ms and reloads', () => {
    jest.useFakeTimers();
    try {
      mount();
      act(() => latest.onRefresh());
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(latest.refreshing).toBe(true);
      act(() => jest.advanceTimersByTime(599));
      expect(latest.refreshing).toBe(true);
      act(() => jest.advanceTimersByTime(2));
      expect(latest.refreshing).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reloads on focus only after a blur', () => {
    mount();
    act(() => mockListeners.focus());
    expect(refresh).not.toHaveBeenCalled();
    act(() => mockListeners.blur());
    act(() => mockListeners.focus());
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => mockListeners.focus());
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
