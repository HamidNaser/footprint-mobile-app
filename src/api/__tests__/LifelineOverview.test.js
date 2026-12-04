import { ApiClient } from '../ApiClient';
import { getLifeline, getLifelineYear, getLifelineChain } from '../LifelineApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

/** An ApiError-shaped rejection, the only thing these calls use to tell a 404 apart. */
const apiError = (status, message = 'failed') => Object.assign(new Error(message), { status });

/**
 * Whose family the Timeline shows.
 *
 * The overview used to fall back to local mock data whenever the backend was
 * unreachable or the user was signed out, "so the screen always renders". What it
 * rendered was a father called Omar who died in 2019 and a grandfather called Ali
 * who emigrated across the sea, with stock portraits of strangers — shown to
 * somebody opening their own family timeline, with nothing to say it was not
 * theirs. TimelineScreen went further and seeded its initial state with the same
 * mock, so the invented family was on screen before any request was made.
 *
 * The candidates call in the same file already had the right answer written next
 * to it: inventing a suggestion would mean asking somebody about an afternoon that
 * never happened. Inventing a father is the same mistake, further along.
 *
 * 033 (contracts/server-calls.md) sharpens the failure shape further: a 404 means
 * "not there" and comes back as null, same as before. Anything else is a real
 * failure and now throws instead of being swallowed into the same null — a
 * caller cannot tell "offline" from "nothing recorded" otherwise, and sharing
 * fails closed applies here just as much as it does to an audience (ROADMAP.md).
 */
describe('the lifeline overview', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns the timeline it was given', async () => {
    ApiClient.get.mockResolvedValue({ person: { name: 'Hamid' }, years: [{ year: 2024 }] });

    const overview = await getLifeline();

    expect(overview.person.name).toBe('Hamid');
    expect(overview.years).toHaveLength(1);
  });

  it('returns null when the overview is not found (404)', async () => {
    ApiClient.get.mockRejectedValue(apiError(404, 'not found'));

    expect(await getLifeline()).toBeNull();
  });

  it('throws rather than hiding a real failure behind an empty timeline', async () => {
    ApiClient.get.mockRejectedValue(apiError(500, 'offline'));

    await expect(getLifeline()).rejects.toThrow('offline');
  });

  it('does not invent a family for somebody who has recorded nothing', async () => {
    // A real timeline with no years in it was the trigger for the substitution: the old
    // code treated an empty result as a failure and replaced the reader's family with
    // Omar and Ali. An empty timeline is the truth about an empty timeline.
    ApiClient.get.mockResolvedValue({ person: { name: 'Hamid' }, years: [] });

    const overview = await getLifeline();

    expect(overview.person.name).toBe('Hamid');
    expect(overview.years).toEqual([]);
  });

  it('asks for a specific person when given one', async () => {
    ApiClient.get.mockResolvedValue({ person: {}, years: [] });

    await getLifeline('abc123');

    expect(ApiClient.get.mock.calls[0][0]).toContain('/lifeline/abc123');
  });

  it('returns null for a year that is not found (404)', async () => {
    ApiClient.get.mockRejectedValue(apiError(404, 'not found'));

    expect(await getLifelineYear('abc123', 2024)).toBeNull();
  });

  it('throws rather than hiding a real failure behind an empty year', async () => {
    ApiClient.get.mockRejectedValue(apiError(500, 'offline'));

    await expect(getLifelineYear('abc123', 2024)).rejects.toThrow('offline');
  });

  it('returns the year it was given', async () => {
    ApiClient.get.mockResolvedValue({ year: 2024, moments: [{ entryId: 'e1' }] });

    const detail = await getLifelineYear('abc123', 2024);

    expect(detail.year).toBe(2024);
    expect(detail.moments).toHaveLength(1);
  });

  it('sends no view or path when neither is given, so the old screen is unaffected', async () => {
    ApiClient.get.mockResolvedValue({ year: 2024, moments: [] });

    await getLifelineYear('abc123', 2024);

    const url = ApiClient.get.mock.calls[0][0];
    expect(url).toContain('/lifeline/abc123/year/2024');
    expect(url).not.toContain('view=');
    expect(url).not.toContain('path=');
  });

  it('asks with the requested view and lineage path', async () => {
    ApiClient.get.mockResolvedValue({ year: 2024, moments: [] });

    await getLifelineYear('abc123', 2024, { view: 'all', path: ['father', 'mother'] });

    const url = ApiClient.get.mock.calls[0][0];
    expect(url).toContain('/lifeline/abc123/year/2024');
    expect(url).toContain('view=all');
    expect(url).toContain('path=father,mother');
  });

  // Regression (final review, Critical): personId was interpolated unguarded, so the viewer's
  // own Timeline (personId null, per FR-001) asked the server for the literal person "null" on
  // every year -- a 404 read back as "this year is genuinely empty". Same fix, and same proof,
  // as "asks for 'me' when given no person" below for the chain.
  it('asks for "me" when given no person, same as the server treats an omitted id', async () => {
    ApiClient.get.mockResolvedValue({ year: 2024, moments: [] });

    await getLifelineYear(null, 2024);

    const url = ApiClient.get.mock.calls[0][0];
    expect(url).toContain('/lifeline/me/year/2024');
    expect(url).not.toContain('/lifeline/null/year');
  });
});

/**
 * The lineage above somebody along a chosen path (033 contracts/server-calls.md): who the
 * lane's chips switch to, and the parent each step of `path` resolved to. Same read/throw
 * shape as the overview and the year: a 404 is "no chain to switch through", anything else
 * is a real failure and must not be mistaken for one.
 */
describe('the lifeline chain', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches the chain for a specific person', async () => {
    ApiClient.get.mockResolvedValue({ steps: [{ person: { personId: 'abc123' } }], path: [] });

    const chain = await getLifelineChain('abc123');

    expect(chain.steps).toHaveLength(1);
    expect(ApiClient.get.mock.calls[0][0]).toContain('/lifeline/abc123/chain');
  });

  it('asks for "me" when given no person, same as the server treats an omitted id', async () => {
    ApiClient.get.mockResolvedValue({ steps: [], path: [] });

    await getLifelineChain();

    expect(ApiClient.get.mock.calls[0][0]).toContain('/lifeline/me/chain');
  });

  it('sends the path as a comma-joined list, one step per generation', async () => {
    ApiClient.get.mockResolvedValue({ steps: [], path: [] });

    await getLifelineChain('abc123', ['father', 'mother']);

    expect(ApiClient.get.mock.calls[0][0]).toContain('path=father,mother');
  });

  it('sends no path when none is given', async () => {
    ApiClient.get.mockResolvedValue({ steps: [], path: [] });

    await getLifelineChain('abc123');

    expect(ApiClient.get.mock.calls[0][0]).not.toContain('path=');
  });

  it('returns null when the chain is not found (404)', async () => {
    ApiClient.get.mockRejectedValue(apiError(404, 'not found'));

    expect(await getLifelineChain('abc123')).toBeNull();
  });

  it('throws rather than hiding a real failure', async () => {
    ApiClient.get.mockRejectedValue(apiError(500, 'offline'));

    await expect(getLifelineChain('abc123')).rejects.toThrow('offline');
  });
});
