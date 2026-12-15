/**
 * 039 final review item 2 (SC-006): one change signal. Every write that changes what waits for the person
 * (an answer, a block, a confirm, a remove) fires it; every mounted waiting count listens and reads again.
 */
import { subscribeWaitingChanged, notifyWaitingChanged } from '../waitingChanged';
import * as Requests from '../RequestsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

let heard;
let unsubscribe;
beforeEach(() => {
  global.fetch = jest.fn();
  heard = jest.fn();
  unsubscribe = subscribeWaitingChanged(heard);
});
afterEach(() => unsubscribe());

it('notify reaches every listener; unsubscribe stops it', () => {
  const other = jest.fn();
  const off = subscribeWaitingChanged(other);
  notifyWaitingChanged();
  expect(heard).toHaveBeenCalledTimes(1);
  expect(other).toHaveBeenCalledTimes(1);
  off();
  notifyWaitingChanged();
  expect(other).toHaveBeenCalledTimes(1);
});

const WRITES = [
  ['respondFamily', () => Requests.respondFamily('r1', { accept: true, relationship: 'Child' }, 't')],
  ['respondFriend', () => Requests.respondFriend('r1', { accept: true }, 't')],
  ['changeMyWord', () => Requests.changeMyWord('r1', { relationship: 'Parent' }, 't')],
  ['letGo', () => Requests.letGo('r1', 't')],
  ['block', () => Requests.block('u1', 't')],
  ['acceptLater', () => Requests.acceptLater('r1', {}, 't')],
  ['remove', () => Requests.remove('r1', 't')],
  ['confirmClaim', () => Requests.confirmClaim('k1', {}, 't')],
  ['rejectClaim', () => Requests.rejectClaim('k1', 't')],
  ['confirmProposal', () => Requests.confirmProposal('l1', {}, 't')],
  ['declineProposal', () => Requests.declineProposal('l1', 't')],
];

it.each(WRITES)('%s fires the signal once it is taken', async (_name, call) => {
  global.fetch.mockResolvedValue(reply(200, { status: 'connected' }));
  await call();
  expect(heard).toHaveBeenCalledTimes(1);
});

it.each(WRITES)('%s fires it when the item is already gone (404)', async (_name, call) => {
  global.fetch.mockResolvedValue(reply(404, { code: 'not_found' }));
  await expect(call()).rejects.toMatchObject({ status: 404 });
  expect(heard).toHaveBeenCalledTimes(1);
});

it('a write the server did not take changes nothing and fires nothing', async () => {
  global.fetch.mockResolvedValue(reply(503, { code: 'relationships_unavailable' }));
  await expect(Requests.respondFamily('r1', { accept: false }, 't')).rejects.toMatchObject({ status: 503 });
  expect(heard).not.toHaveBeenCalled();
});

it('reads do not fire it', async () => {
  global.fetch.mockResolvedValue(reply(200, { waitingCount: 1, newest: [], confirmedNotes: [] }));
  await Requests.getSummary('t');
  expect(heard).not.toHaveBeenCalled();
});

describe('removing a relationship (FR-032) tells the waiting counts', () => {
  // eslint-disable-next-line global-require
  const Profile = require('../ProfileService');
  it.each([
    ['deleteFamilyLink', () => Profile.deleteFamilyLink('t', 'l1')],
    ['removeFriend', () => Profile.removeFriend('t', 'f1')],
  ])('%s fires the signal once it is taken', async (_name, call) => {
    global.fetch.mockResolvedValue(reply(204));
    await call();
    expect(heard).toHaveBeenCalledTimes(1);
  });
  it('a refused remove fires nothing', async () => {
    global.fetch.mockResolvedValue(reply(503, {}));
    await expect(Profile.deleteFamilyLink('t', 'l1')).rejects.toMatchObject({ status: 503 });
    expect(heard).not.toHaveBeenCalled();
  });
});
