// 084 T006: the cover colour cache. `{ownerUserId, colour}` under @footprint/cover_colour,
// written only from a server answer with a conclusive accent; owner-checked; wiped on clear().
jest.unmock('../CoverColourService');
const mockStore = {};
let mockLook; // what LookService.getLookWithSource answers
let mockLookListeners;
let mockUploads;
let mockMade;
let mockUserId;
let mockGetLook;

function load() {
  jest.resetModules();
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockLookListeners = new Set();
  mockUserId = 'u1';
  mockUploads = jest.fn(async () => []);
  mockMade = jest.fn(async () => []);
  mockGetLook = jest.fn(async () => {
    // Like the real service, an answer from the server tells every listener.
    mockLookListeners.forEach((l) => l(mockLook.look));
    return mockLook;
  });
  mockLook = { look: { journalType: 'events', backgroundId: 'events-2', font: null, textSize: null, textColour: null }, fromServer: true };
  jest.doMock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
      setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
      removeItem: jest.fn(async (k) => { delete mockStore[k]; }),
    },
  }));
  jest.doMock('../LookService', () => ({
    LookService: {
      getLookWithSource: (...a) => mockGetLook(...a),
      addListener: (cb) => { mockLookListeners.add(cb); return () => mockLookListeners.delete(cb); },
    },
  }));
  jest.doMock('../../api/JournalBackgroundsApi', () => ({
    listUploadedBackgrounds: (...a) => mockUploads(...a),
    listKeptJournalDesigns: (...a) => mockMade(...a),
  }));
  jest.doMock('../SettingsService', () => ({
    SettingsService: { getUserId: async () => mockUserId },
  }));
  return require('../CoverColourService');
}

const KEY = '@footprint/cover_colour';
const ALL_NULL = { journalType: null, backgroundId: null, font: null, textSize: null, textColour: null };
const fire = (look) => mockLookListeners.forEach((l) => l(look));
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('CoverColourService', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  describe('the cache', () => {
    it('is not loaded until read, then reads the persisted entry', async () => {
      const { CoverColourService } = load();
      mockStore[KEY] = JSON.stringify({ ownerUserId: 'u1', colour: '#6a2c09' });
      expect(CoverColourService.isLoaded()).toBe(false);
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
      await CoverColourService.loadCached();
      expect(CoverColourService.isLoaded()).toBe(true);
      expect(CoverColourService.getCachedColour('u1')).toBe('#6a2c09');
    });

    it('never gives another account\'s colour, nor one to nobody', async () => {
      const { CoverColourService } = load();
      mockStore[KEY] = JSON.stringify({ ownerUserId: 'u1', colour: '#6a2c09' });
      await CoverColourService.loadCached();
      expect(CoverColourService.getCachedColour('u2')).toBeNull();
      expect(CoverColourService.getCachedColour(null)).toBeNull();
    });

    it('treats nothing stored, bad JSON, a missing owner or a non-hex colour as no colour, and is loaded', async () => {
      for (const stored of [null, 'not json', JSON.stringify({ colour: '#6a2c09' }), JSON.stringify({ ownerUserId: 'u1', colour: 'red' })]) {
        const { CoverColourService } = load();
        if (stored) mockStore[KEY] = stored;
        await CoverColourService.loadCached();
        expect(CoverColourService.isLoaded()).toBe(true);
        expect(CoverColourService.getCachedColour('u1')).toBeNull();
      }
    });

    it('a storage read that throws is still "loaded"', async () => {
      const { CoverColourService } = load();
      require('@react-native-async-storage/async-storage').default.getItem.mockRejectedValueOnce(new Error('disk'));
      await CoverColourService.loadCached();
      expect(CoverColourService.isLoaded()).toBe(true);
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
    });
  });

  describe('refresh(owner)', () => {
    it('a built-in cover: stores lookColours(accent).button with no list request', async () => {
      const { CoverColourService } = load();
      const colour = await CoverColourService.refresh('u1');
      expect(colour).toBe('#6a2c09');
      expect(mockUploads).not.toHaveBeenCalled();
      expect(mockMade).not.toHaveBeenCalled();
      expect(CoverColourService.getCachedColour('u1')).toBe('#6a2c09');
      expect(JSON.parse(mockStore[KEY])).toEqual({ ownerUserId: 'u1', colour: '#6a2c09' });
    });

    it('stores the website\'s button colour, not the raw accent (a mid-tone is darkened)', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'events-12' }, fromServer: true };
      expect(await CoverColourService.refresh('u1')).toBe('#9f6c03');
    });

    it('nothing saved on the server: the first built-in', async () => {
      const { CoverColourService } = load();
      mockLook = { look: ALL_NULL, fromServer: true };
      expect(await CoverColourService.refresh('u1')).toBe('#0066ad');
      expect(mockUploads).not.toHaveBeenCalled();
    });

    it('an upload: asks only for uploads and uses its accent', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'up-9' }, fromServer: true };
      mockUploads.mockResolvedValue([{ id: 'up-9', category: 'events', accentColor: '#1f4ba0' }]);
      expect(await CoverColourService.refresh('u1')).toBe('#1f4ba0');
      expect(mockUploads).toHaveBeenCalledTimes(1);
      expect(mockMade).not.toHaveBeenCalled();
    });

    it('a made journal: asks only for the kept designs and uses its coverColour', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'classic', backgroundId: 'made-m1' }, fromServer: true };
      mockMade.mockResolvedValue([{ id: 'm1', coverColour: '#20397d' }]);
      expect(await CoverColourService.refresh('u1')).toBe('#20397d');
      expect(mockMade).toHaveBeenCalledTimes(1);
      expect(mockUploads).not.toHaveBeenCalled();
    });

    it('a cover not in the loaded list: the type\'s first built-in', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'gone' }, fromServer: true };
      expect(await CoverColourService.refresh('u1')).toBe('#0066ad');
    });

    it('a failed list keeps the cached colour and writes nothing', async () => {
      const { CoverColourService } = load();
      mockStore[KEY] = JSON.stringify({ ownerUserId: 'u1', colour: '#6a2c09' });
      await CoverColourService.loadCached();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'up-9' }, fromServer: true };
      mockUploads.mockRejectedValue(new Error('offline'));
      expect(await CoverColourService.refresh('u1')).toBe('#6a2c09');
      expect(JSON.parse(mockStore[KEY]).colour).toBe('#6a2c09');
    });

    it('a failed list with no cache answers the fallback and stores nothing', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'up-9' }, fromServer: true };
      mockUploads.mockRejectedValue(new Error('offline'));
      expect(await CoverColourService.refresh('u1')).toBe('#2874d9');
      expect(mockStore[KEY]).toBeUndefined();
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
    });

    it('a look not from the server is not conclusive: nothing written', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'events-5' }, fromServer: false };
      expect(await CoverColourService.refresh('u1')).toBe('#2874d9');
      expect(mockStore[KEY]).toBeUndefined();
      expect(mockUploads).not.toHaveBeenCalled();
    });

    it('a look read that throws keeps the cache', async () => {
      const { CoverColourService } = load();
      mockStore[KEY] = JSON.stringify({ ownerUserId: 'u1', colour: '#6a2c09' });
      await CoverColourService.loadCached();
      mockGetLook.mockRejectedValue(new Error('x'));
      expect(await CoverColourService.refresh('u1')).toBe('#6a2c09');
    });

    it('replaces another owner\'s cache with its own', async () => {
      const { CoverColourService } = load();
      mockStore[KEY] = JSON.stringify({ ownerUserId: 'other', colour: '#111111' });
      await CoverColourService.refresh('u1');
      expect(JSON.parse(mockStore[KEY])).toEqual({ ownerUserId: 'u1', colour: '#6a2c09' });
    });

    it('tells its listeners when the colour changes, and only then', async () => {
      const { CoverColourService } = load();
      const seen = jest.fn();
      const off = CoverColourService.addListener(seen);
      await CoverColourService.refresh('u1');
      expect(seen).toHaveBeenCalledTimes(1);
      await CoverColourService.refresh('u1');
      expect(seen).toHaveBeenCalledTimes(1);
      off();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'events-3' }, fromServer: true };
      await CoverColourService.refresh('u1');
      expect(seen).toHaveBeenCalledTimes(1);
    });

    it('one listener throwing does not stop another or the refresh', async () => {
      const { CoverColourService } = load();
      const second = jest.fn();
      CoverColourService.addListener(() => { throw new Error('bad'); });
      CoverColourService.addListener(second);
      await expect(CoverColourService.refresh('u1')).resolves.toBe('#6a2c09');
      expect(second).toHaveBeenCalled();
    });

    it('drops an answer for an account that is no longer the signed-in one', async () => {
      const { CoverColourService } = load();
      mockUserId = 'u2';
      await CoverColourService.refresh('u1');
      expect(mockStore[KEY]).toBeUndefined();
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
    });
  });

  describe('clear()', () => {
    it('empties memory and disk and tells listeners', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      const seen = jest.fn();
      CoverColourService.addListener(seen);
      await CoverColourService.clear();
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
      expect(mockStore[KEY]).toBeUndefined();
      expect(seen).toHaveBeenCalledTimes(1);
      expect(CoverColourService.isLoaded()).toBe(true);
    });

    it('drops an answer that arrives after it', async () => {
      const { CoverColourService } = load();
      let release;
      mockGetLook.mockImplementation(() => new Promise((r) => { release = () => r(mockLook); }));
      const pending = CoverColourService.refresh('u1');
      await settle();
      await CoverColourService.clear();
      release();
      await pending;
      expect(mockStore[KEY]).toBeUndefined();
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
    });

    it('drops a list answer that arrives after it', async () => {
      const { CoverColourService } = load();
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'up-9' }, fromServer: true };
      let release;
      mockUploads.mockImplementation(() => new Promise((r) => { release = () => r([{ id: 'up-9', category: 'events', accentColor: '#1f4ba0' }]); }));
      const pending = CoverColourService.refresh('u1');
      await settle();
      await CoverColourService.clear();
      release();
      await pending;
      expect(mockStore[KEY]).toBeUndefined();
    });

    it('never throws when the disk refuses', async () => {
      const { CoverColourService } = load();
      require('@react-native-async-storage/async-storage').default.removeItem.mockRejectedValueOnce(new Error('disk'));
      await expect(CoverColourService.clear()).resolves.toBeUndefined();
      expect(CoverColourService.getCachedColour('u1')).toBeNull();
    });
  });

  describe('a saved look recolours (LookService listener)', () => {
    it('does nothing until refresh(owner) has been called: no request at all', async () => {
      const { CoverColourService } = load();
      CoverColourService.addListener(() => {});
      fire({ ...ALL_NULL, journalType: 'events', backgroundId: 'events-3' });
      await settle();
      expect(mockGetLook).not.toHaveBeenCalled();
      expect(mockUploads).not.toHaveBeenCalled();
    });

    it('after refresh, a saved look recomputes the colour', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      expect(CoverColourService.getCachedColour('u1')).toBe('#6a2c09');
      mockLook = { look: { ...ALL_NULL, journalType: 'events', backgroundId: 'events-3' }, fromServer: true };
      fire(mockLook.look);
      await settle();
      expect(CoverColourService.getCachedColour('u1')).toBe('#98582c');
    });

    it('ignores the all-null wipe notice', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      mockGetLook.mockClear();
      fire(ALL_NULL);
      await settle();
      expect(mockGetLook).not.toHaveBeenCalled();
      expect(CoverColourService.getCachedColour('u1')).toBe('#6a2c09');
    });

    it('does not loop on its own read (one look read per saved look)', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      mockGetLook.mockClear();
      fire({ ...ALL_NULL, journalType: 'events', backgroundId: 'events-3' });
      await settle();
      await settle();
      expect(mockGetLook).toHaveBeenCalledTimes(1);
    });

    it('stops recomputing after clear() until refresh is called again', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      await CoverColourService.clear();
      mockGetLook.mockClear();
      fire({ ...ALL_NULL, journalType: 'events', backgroundId: 'events-3' });
      await settle();
      expect(mockGetLook).not.toHaveBeenCalled();
      await CoverColourService.refresh('u1');
      expect(mockGetLook).toHaveBeenCalledTimes(1);
    });

    it('subscribes once however often refresh runs', async () => {
      const { CoverColourService } = load();
      await CoverColourService.refresh('u1');
      await CoverColourService.refresh('u1');
      expect(mockLookListeners.size).toBe(1);
    });
  });
});
