/**
 * 037 T059 -- education and employment entries carry an optional place and (for jobs) an arrangement (FR-034, FR-035).
 */
import ProfileService from '../ProfileService';

const sentBody = () => JSON.parse(global.fetch.mock.calls[0][1].body);

beforeEach(() => {
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
});

const place = { placeKey: 'geo:LB.07.beirut', text: 'Beirut, Beirut Governorate, Lebanon' };

describe('ProfileService: school and job places', () => {
  it('sends the school place', async () => {
    await ProfileService.addEducation('t', { institution: 'Sacred Heart School', place });
    expect(sentBody()).toMatchObject({ institution: 'Sacred Heart School', place });
  });

  it('sends the job place and arrangement', async () => {
    await ProfileService.updateEmployment('t', 'e1', { company: 'Acme', arrangement: 'remote', place: { placeKey: null, text: 'Irbid, Jordan' } });
    expect(sentBody()).toMatchObject({ company: 'Acme', arrangement: 'remote', place: { placeKey: null, text: 'Irbid, Jordan' } });
  });

  it('sends null for a cleared place and arrangement, so the whole-entry replace drops them', async () => {
    await ProfileService.updateEducation('t', 'e1', { institution: 'X' });
    expect(sentBody()).toMatchObject({ place: null });
    global.fetch.mockClear();
    await ProfileService.updateEmployment('t', 'e1', { company: 'Acme' });
    expect(sentBody()).toMatchObject({ place: null, arrangement: null });
  });
});
