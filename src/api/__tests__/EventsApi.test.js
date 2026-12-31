/**
 * EventsApi (feature 069 T058): the guest list, cancel and seen routes, and the new `mark` and
 * `cancelledBy` fields mapped. ApiClient is mocked, as in PeopleApi.test.js.
 *
 * (feature 100 T002): the date sent to the server as a civil-date string, not a UTC-shifted instant.
 */
import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { EventsApi } from '../EventsApi';
import { toDateKey, todayKey } from '../../utils/journalDate';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));

const base = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

const apiEvent = (extra = {}) => ({
  id: 'e1', tab: 'my', title: 'Supper', date: '2026-12-24T18:00:00Z',
  host: { id: 'h1', name: 'Hana' }, status: 'published', guests: [], ...extra,
});

beforeEach(() => {
  Object.values(ApiClient).forEach((f) => f.mockReset().mockResolvedValue(apiEvent()));
});

describe('setGuests', () => {
  it('PUTs events/{id}/guests with the ids only, and returns the mapped event', async () => {
    ApiClient.put.mockResolvedValue(apiEvent({ guests: [{ id: 'u1', name: 'Ana', status: 'invited' }] }));
    const event = await EventsApi.setGuests('e1', ['u1', 'u2']);
    expect(ApiClient.put).toHaveBeenCalledWith(`${base}/events/e1/guests`, { userIds: ['u1', 'u2'] });
    expect(event.guests).toEqual([{ id: 'u1', name: 'Ana', avatar: null, status: 'invited' }]);
  });

  it('sends ids even when given guest objects', async () => {
    await EventsApi.setGuests('e1', [{ id: 'u1', name: 'Ana' }, 'u2']);
    expect(ApiClient.put).toHaveBeenCalledWith(`${base}/events/e1/guests`, { userIds: ['u1', 'u2'] });
  });

  it('lets the server error through with its code and ids', async () => {
    const err = Object.assign(new Error('x'), { status: 400, code: 'not_a_connection', data: { code: 'not_a_connection', userIds: ['u9'] } });
    ApiClient.put.mockRejectedValue(err);
    await expect(EventsApi.setGuests('e1', ['u9'])).rejects.toBe(err);
  });
});

describe('cancelEvent', () => {
  it('POSTs events/{id}/cancel and returns the cancelled event', async () => {
    ApiClient.post.mockResolvedValue(apiEvent({ status: 'cancelled', cancelledBy: { id: 'h1', name: 'Hana', avatar: null } }));
    const event = await EventsApi.cancelEvent('e1');
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/e1/cancel`);
    expect(event.status).toBe('cancelled');
    expect(event.cancelledBy).toEqual({ id: 'h1', name: 'Hana', avatar: null });
  });
});

describe('markSeen', () => {
  it('POSTs events/{id}/seen and resolves with nothing to read (204)', async () => {
    ApiClient.post.mockResolvedValue(null);
    await expect(EventsApi.markSeen('e1')).resolves.toBe(true);
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/e1/seen`);
  });

  it('encodes the id in the route', async () => {
    ApiClient.post.mockResolvedValue(null);
    await EventsApi.markSeen('a/b');
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/a%2Fb/seen`);
  });
});

describe('mapping of mark and cancelledBy', () => {
  it.each(['new', 'changed', 'cancelled'])('keeps mark %s', async (mark) => {
    ApiClient.get.mockResolvedValue(apiEvent({ mark }));
    expect((await EventsApi.getEvent('e1')).mark).toBe(mark);
  });

  it('maps a missing mark and a missing cancelledBy to null', async () => {
    ApiClient.get.mockResolvedValue(apiEvent());
    const event = await EventsApi.getEvent('e1');
    expect(event.mark).toBeNull();
    expect(event.cancelledBy).toBeNull();
  });

  it('maps cancelledBy with a fallback name and no avatar', async () => {
    ApiClient.get.mockResolvedValue(apiEvent({ status: 'cancelled', cancelledBy: { id: 'h1' } }));
    expect((await EventsApi.getEvent('e1')).cancelledBy).toEqual({ id: 'h1', name: 'User', avatar: null });
  });

  it('maps marks in the list too', async () => {
    ApiClient.get.mockResolvedValue({ events: [apiEvent({ mark: 'new' })] });
    expect((await EventsApi.getEvents('invites'))[0].mark).toBe('new');
  });
});

describe('the date sent to the server', () => {
  it("sends a late-evening local date as that day's yyyy-MM-dd, not shifted to the next day", async () => {
    // A date at 23:00 (11 PM) on January 16 — late enough that UTC conversion could shift it.
    // The key assertion: the API receives the yyyy-MM-dd string of the *local* day,
    // not the UTC day (which would be the 17th in time zones west of Greenwich).
    // Hardcoded literal asserts the actual calendar day is preserved, not just that toDateKey is called.
    const lateEveningDate = new Date(2026, 0, 16, 23, 0, 0, 0); // local time
    const form = { date: lateEveningDate, title: 'Evening Event' };

    ApiClient.post.mockResolvedValue(apiEvent({ date: '2026-01-16' }));

    await EventsApi.createEvent(form);

    const callArgs = ApiClient.post.mock.calls[0];
    expect(callArgs[1].date).toBe('2026-01-16');
  });

  it("sends an early-morning local date as that day's yyyy-MM-dd, not shifted to the previous day", async () => {
    // A date at 01:00 (1 AM) on January 16 — early enough that UTC conversion could shift it.
    // The key assertion: the API receives the yyyy-MM-dd string of the *local* day,
    // not the UTC day (which would be the 15th in time zones east of Greenwich).
    // Hardcoded literal asserts the actual calendar day is preserved, not just that toDateKey is called.
    const earlyMorningDate = new Date(2026, 0, 16, 1, 0, 0, 0); // local time
    const form = { date: earlyMorningDate, title: 'Morning Event' };

    ApiClient.post.mockResolvedValue(apiEvent({ date: '2026-01-16' }));

    await EventsApi.createEvent(form);

    const callArgs = ApiClient.post.mock.calls[0];
    expect(callArgs[1].date).toBe('2026-01-16');
  });

  it('sends today date as yyyy-MM-dd when form.date is falsy', async () => {
    const form = { title: 'Today Event' }; // no date provided
    const expectedDate = todayKey();

    ApiClient.post.mockResolvedValue(apiEvent({ date: expectedDate }));

    await EventsApi.createEvent(form);

    const callArgs = ApiClient.post.mock.calls[0];
    expect(callArgs[1].date).toBe(expectedDate);
  });

  it('also applies to updateEvent', async () => {
    const lateEveningDate = new Date(2026, 0, 16, 23, 0, 0, 0);
    const form = { date: lateEveningDate, title: 'Updated Evening Event' };

    ApiClient.put.mockResolvedValue(apiEvent({ date: '2026-01-16' }));

    await EventsApi.updateEvent('e1', form);

    const callArgs = ApiClient.put.mock.calls[0];
    expect(callArgs[1].date).toBe('2026-01-16');
  });
});
