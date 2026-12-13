/** 039 T034 -- when the Block confirmation adds the invitation reminder (FR-023c). */
jest.mock('../../../services/RequestsService', () => ({ getSent: jest.fn() }));
import { hasUnopenedInvitation, checkInvitation } from '../blockRules';
import { getSent } from '../../../services/RequestsService';

const inv = (over = {}) => ({ id: 'i1', type: 'invitation', expired: false, notForThem: false, ...over });

describe('hasUnopenedInvitation', () => {
  it('true for an invitation that is not expired and not opened by someone else', () => {
    expect(hasUnopenedInvitation([{ id: 'r', type: 'request' }, inv()])).toBe(true);
  });
  it.each([
    ['expired', inv({ expired: true })],
    ['opened by someone else (notForThem)', inv({ notForThem: true })],
    ['a request, not an invitation', { id: 'r', type: 'request' }],
    ['an ID send', { id: 'x', type: 'id' }],
  ])('false for %s', (_n, item) => expect(hasUnopenedInvitation([item])).toBe(false));
  it('false for nothing or a non-list', () => {
    expect(hasUnopenedInvitation([])).toBe(false);
    expect(hasUnopenedInvitation(null)).toBe(false);
  });
});

describe('checkInvitation', () => {
  it('reads Sent by you with the token', async () => {
    getSent.mockResolvedValue([inv()]);
    expect(await checkInvitation('tok')).toBe(true);
    expect(getSent).toHaveBeenCalledWith('tok');
  });
  it('a list that cannot be read adds no reminder', async () => {
    getSent.mockRejectedValue(new Error('x'));
    expect(await checkInvitation('tok')).toBe(false);
  });
});
