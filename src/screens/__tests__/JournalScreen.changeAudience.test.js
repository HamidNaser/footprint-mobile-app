/**
 * 071 T008 -- JournalScreen mounts ChangeAudienceFlow from a card's onChangeAudience (FR-002, FR-005).
 */

jest.setTimeout(30000);

// `mock`-prefixed so jest.mock factories may close over it.
const mockEntry = {
  localId: 'local-1',
  serverId: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-1',
  date: new Date().toISOString().slice(0, 10),
  createdAt: Date.now(),
  visibility: 'friends',
  contentBlocks: [{ type: 'text', content: 'a saved memory' }],
};


jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => React.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stub = (props) => React.createElement(View, props, props.children);
  return {
    __esModule: true,
    default: Stub,
    Marker: Stub,
    Callout: Stub,
    Polyline: Stub,
    PROVIDER_GOOGLE: 'google',
  };
});

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getAssetInfoAsync: jest.fn().mockResolvedValue({}),
  getAssetsAsync: jest.fn().mockResolvedValue({ assets: [] }),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
    multiRemove: jest.fn().mockResolvedValue(undefined),
    getAllKeys: jest.fn().mockResolvedValue([]),
  },
}));

// The local database is never reached through here -- `DatabaseService` below is a stand-in.
jest.mock('../../database', () => {
  const schema = require('../../database/schema');
  const connection = {
    execAsync: jest.fn(async () => {}),
    runAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async () => null),
    getAllAsync: jest.fn(async () => []),
    closeAsync: jest.fn(async () => {}),
  };
  return {
    ...schema,
    getDatabase: jest.fn(async () => connection),
    initializeDatabase: jest.fn(async () => connection),
    clearDatabase: jest.fn(async () => {}),
    closeDatabase: jest.fn(async () => {}),
    getDatabaseStats: jest.fn(async () => ({})),
  };
});

jest.mock('../../api', () => ({
  ReactionsApi: { likeEntry: jest.fn(async () => ({})), unlikeEntry: jest.fn(async () => ({})) },
  CommentsApi: { addComment: jest.fn(async () => ({})) },
  JournalApi: { getEntry: jest.fn(async () => null) },
}));

jest.mock('../../sync/SyncEngine', () => ({
  SyncEngine: { addListener: jest.fn(() => () => {}), syncNow: jest.fn(async () => ({})) },
  SyncEvent: { SYNC_COMPLETED: 'sync_completed' },
}));

// `PhotosSheet` (mounted for real below) reads this directly -- online, so Share photos is
// never the one thing blocking a case that is not about the offline edge case.
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: {
    isOffline: jest.fn(() => false),
    isOnline: jest.fn(() => true),
    addListener: jest.fn(() => () => {}),
  },
}));

jest.mock('../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    isSyncEnabled: jest.fn(async () => true),
    get: jest.fn(async () => null),
  };
  return {
    __esModule: true,
    SettingsService: service,
    StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
    default: service,
  };
});

// A `jest.fn()` so each case can set its own `unreadNotificationCount` -- the number the bug
// this file pins against would wrongly show instead of "no badge".
jest.mock('../../context', () => {
  const useRealtime = jest.fn(() => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }));
  const useSync = jest.fn(() => ({ pendingCount: 0, failedCount: 0, isSyncing: false, isOnline: true }));
  return { __esModule: true, useRealtime, useSync, SyncState: { IDLE: 'idle' } };
});

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', name: 'Sam' }, isAuthenticated: true }),
}));

jest.mock('../../hooks/useJournalRealtime', () => ({
  useJournalRealtime: () => ({}),
}));

// T026's own hook, mocked as a `jest.fn()` so each case controls what "the backlog" reads.
jest.mock('../../hooks/useStoryBacklogCount', () => ({
  __esModule: true,
  useStoryBacklogCount: jest.fn(() => null),
  default: jest.fn(() => null),
}));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      React.useEffect(() => {
        const cleanup = effect();
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
  };
});

jest.mock('../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.8809, longitude: 2.3553 })),
    reverseGeocode: jest.fn(async () => ({ formattedAddress: 'Gare du Nord' })),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

// An empty feed -- nothing here is about the list, only about the header above it.
jest.mock('../../hooks/useJournal', () => ({
  __esModule: true,
  useJournal: jest.fn(() => ({
    entries: [],
    loading: false,
    error: null,
    refreshing: false,
    hasMore: false,
    refresh: jest.fn(async () => {}),
    loadMore: jest.fn(async () => {}),
    createEntry: jest.fn(async () => ({})),
    deleteEntry: jest.fn(async () => {}),
  })),
}));

jest.mock('../../services/DatabaseService', () => {
  const service = {
    getEntryByServerId: jest.fn(async () => null),
    getEntriesByJournalId: jest.fn(async () => []),
    getEntriesInRange: jest.fn(async () => [mockEntry]),
    getCalendarIndexRows: jest.fn(async () => []),
  };
  return { __esModule: true, DatabaseService: service, default: service };
});

jest.mock('../../services/JournalService', () => {
  const service = {
    reshareEntry: jest.fn(async () => ({ localId: 'local-refused', shareState: null })),
    on: jest.fn(() => () => {}),
  };
  return { __esModule: true, JournalService: service, default: service };
});

jest.mock('../../services/CaptureDraftStore', () => {
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory: (slot) => `file:///documents/capture-drafts/${slot}/`,
    load: jest.fn(async () => null),
    addPiece: jest.fn(async (slot, piece) => piece),
    removePiece: jest.fn(async () => null),
    updateText: jest.fn(() => null),
    flush: jest.fn(async () => {}),
    startEdit: jest.fn(async () => null),
    getEditFor: jest.fn(async () => null),
    discard: jest.fn(async () => {}),
    clearAfterSave: jest.fn(async () => {}),
  };
  return { __esModule: true, ...store, default: store };
});

jest.mock('../../services/CaptureLocation', () => {
  const api = {
    withLocation: jest.fn(async (capture) => capture),
    stampLocation: jest.fn(async () => null),
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
  };
  return { __esModule: true, ...api, default: api };
});


jest.mock('../../services/LookService', () => {
  const look = { journalType: null, backgroundId: null, font: null, textSize: null, textColour: null };
  const service = {
    getCachedLookSync: jest.fn(() => look),
    getLook: jest.fn(async () => look),
    addListener: jest.fn(() => () => {}),
  };
  return { __esModule: true, LookService: service, default: service };
});

// The card is its own component with its own tests; here it is a stand-in with one button that
// reports the icon tap the way the real card does.
jest.mock('../../components/journal/JournalEntryCard', () => {
  const React = require('react');
  const { TouchableOpacity } = require('react-native');
  return {
    __esModule: true,
    isOwnMemory: () => true,
    JournalEntryCard: ({ entry, onChangeAudience }) =>
      React.createElement(TouchableOpacity, {
        testID: `card-audience-${entry.localId}`,
        onPress: () => onChangeAudience && onChangeAudience(entry),
      }),
  };
});

// The flow has its own tests (T006); here it is a stand-in that exposes the props the screen gives it.
jest.mock('../../components/journal/ChangeAudienceFlow', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Flow = (props) => React.createElement(View, { testID: 'change-audience-flow', ...props });
  return { __esModule: true, default: Flow, ChangeAudienceFlow: Flow };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Alert } from 'react-native';

import JournalScreen from '../JournalScreen';
import { JournalService } from '../../services/JournalService';

const mounted = [];
let alertSpy;

async function render() {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(<JournalScreen navigation={navigation} />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  mounted.push(tree);
  return tree;
}

const flow = (tree) => tree.root.findByProps({ testID: 'change-audience-flow' });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
  jest.restoreAllMocks();
});

describe('071 T008 -- changing who sees a memory from the Journal list', () => {
  it('mounts the flow closed, then opens it for the tapped memory', async () => {
    const tree = await render();
    expect(flow(tree).props.visible).toBe(false);

    await act(async () => {
      tree.root.findByProps({ testID: 'card-audience-local-1' }).props.onPress();
    });

    expect(flow(tree).props.visible).toBe(true);
    expect(flow(tree).props.entry).toEqual(expect.objectContaining({ localId: 'local-1' }));
  });

  it('closes without a message when the person leaves without a change', async () => {
    const tree = await render();
    await act(async () => {
      tree.root.findByProps({ testID: 'card-audience-local-1' }).props.onPress();
    });
    await act(async () => flow(tree).props.onClose());
    expect(flow(tree).props.visible).toBe(false);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('on done: closes, says it changed, and reads the list again', async () => {
    const tree = await render();
    await act(async () => {
      tree.root.findByProps({ testID: 'card-audience-local-1' }).props.onPress();
    });
    const { DatabaseService } = require('../../services/DatabaseService');
    DatabaseService.getEntriesInRange.mockClear();

    await act(async () => {
      await flow(tree).props.onDone({ entry: mockEntry, peopleCount: 3, countUnknown: false });
    });

    expect(flow(tree).props.visible).toBe(false);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][1]).toMatch(/changed/i);
    expect(DatabaseService.getEntriesInRange).toHaveBeenCalled();
  });

  it('on done with an unknown count: says who sees it will show once confirmed', async () => {
    const tree = await render();
    await act(async () => {
      await flow(tree).props.onDone({ entry: mockEntry, peopleCount: null, countUnknown: true });
    });
    expect(alertSpy.mock.calls[0][1]).toMatch(/once it is confirmed/i);
  });

  it.each([
    ['offline', /needs a connection.*Nothing was changed/i],
    ['sending', /still being sent.*try again in a moment/i],
    ['check_failed', /Could not change who can see.*Nothing was changed/i],
    ['change_failed', /Could not change who can see.*Nothing was changed/i],
    ['no_people_chosen', /Could not change who can see.*Nothing was changed/i],
  ])('on error %s: closes and says nothing changed', async (code, wording) => {
    const tree = await render();
    await act(async () => {
      tree.root.findByProps({ testID: 'card-audience-local-1' }).props.onPress();
    });
    await act(async () => flow(tree).props.onError(code, 'x'));
    expect(flow(tree).props.visible).toBe(false);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][1]).toMatch(wording);
  });
});
