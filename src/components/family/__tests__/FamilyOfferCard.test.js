/**
 * 066 T017 -- FamilyOfferCard: the card on the Family screen offering to share older memories
 * with a relative who lacks them (FR-001, FR-008, FR-009, FR-012, SC-001; US1 scenarios 1, 2, 4).
 * Nothing is shared without a tap; a failure or offline changes nothing.
 */
jest.mock('../../../services/FamilyOfferService', () => ({
  shareAll: jest.fn(),
  shareSome: jest.fn(),
  dismissOffer: jest.fn(),
}));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import FamilyOfferCard from '../FamilyOfferCard';
import { shareAll, shareSome, dismissOffer } from '../../../services/FamilyOfferService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const says = (tree, s) => texts(tree).some((t) => t.includes(s));
const button = (tree, id) => tree.root.findAllByType(TouchableOpacity).find((n) => n.props.testID === id);
const press = (tree, id) => act(async () => { await button(tree, id).props.onPress(); });

const OFFER = { personId: 'u-omar', count: 12, otherCount: 0, dismissed: false };

let props;
const render = async (over = {}) => {
  let tree;
  await act(async () => { tree = renderer.create(<FamilyOfferCard {...props} {...over} />); });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  props = { offer: OFFER, name: 'Omar', accessToken: 'tok', onChoose: jest.fn(), onShared: jest.fn(), onDone: jest.fn() };
});

describe('the offer', () => {
  it('names the relative and the number, with Share all, Choose and No thanks', async () => {
    const tree = await render();
    expect(says(tree, "Omar doesn't have 12 memories you shared with Family.")).toBe(true);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Share all 12', 'Choose', 'No thanks']));
  });

  it('says "1 memory" for one', async () => {
    const tree = await render({ offer: { ...OFFER, count: 1 } });
    expect(says(tree, "Omar doesn't have 1 memory you shared with Family.")).toBe(true);
  });

  it('shares nothing and asks nothing until a button is pressed', async () => {
    await render();
    expect(shareAll).not.toHaveBeenCalled();
    expect(dismissOffer).not.toHaveBeenCalled();
  });
});

describe('Share all', () => {
  it('shares with the token, then says how many were shared, and tells the screen so memories refresh', async () => {
    shareAll.mockResolvedValue({ shared: 12, failedIds: [] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(shareAll).toHaveBeenCalledWith('u-omar', 'tok');
    expect(says(tree, 'Shared 12 memories with Omar.')).toBe(true);
    expect(props.onShared).toHaveBeenCalledTimes(1);
    expect(says(tree, 'Share all')).toBe(false);
  });

  it('Done closes the card and lets the screen reload', async () => {
    shareAll.mockResolvedValue({ shared: 12, failedIds: [] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    await press(tree, 'family-offer-done');
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('when some could not be shared, says 9 were shared and 3 were not', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Shared 9 of 12 with Omar. 3 could not be shared.')).toBe(true);
    expect(button(tree, 'family-offer-retry')).toBeTruthy();
    expect(button(tree, 'family-offer-close')).toBeTruthy();
    expect(props.onShared).toHaveBeenCalledTimes(1);
  });

  it('Try again sends exactly the ones that failed, and adds what it shares', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    shareSome.mockResolvedValue({ shared: 3, failedIds: [] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    await press(tree, 'family-offer-retry');
    expect(shareSome).toHaveBeenCalledWith('u-omar', ['a', 'b', 'c'], 'tok');
    expect(says(tree, 'Shared 12 memories with Omar.')).toBe(true);
  });

  it('Try again that fails again keeps the problem, with the number still not shared', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    shareSome.mockResolvedValue({ shared: 1, failedIds: ['b', 'c'] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    await press(tree, 'family-offer-retry');
    expect(says(tree, 'Shared 10 of 12 with Omar. 2 could not be shared.')).toBe(true);
  });

  it('counts what could not be shared from the failed ones, not from the totals', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a'] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Shared 9 of 12 with Omar. 1 could not be shared.')).toBe(true);
  });

  it('Close on the problem closes the card', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    await press(tree, 'family-offer-close');
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('offline: says so, changes nothing, and keeps the offer to try again', async () => {
    shareAll.mockRejectedValue(Object.assign(new Error('Network request failed'), { shared: 0 }));
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Sharing needs a connection. Nothing was changed.')).toBe(true);
    expect(button(tree, 'family-offer-share-all')).toBeTruthy();
    expect(props.onShared).not.toHaveBeenCalled();
  });

  it('404: says they are no longer in your family and nothing was shared, not "needs a connection"', async () => {
    shareAll.mockRejectedValue(Object.assign(new Error('Request failed (404)'), { shared: 0, status: 404 }));
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Omar is not in your family any more. Nothing was shared.')).toBe(true);
    expect(says(tree, 'needs a connection')).toBe(false);
  });

  it('503: says your family could not be checked, nothing changed, try again -- not "needs a connection"', async () => {
    shareAll.mockRejectedValue(Object.assign(new Error('Request failed (503)'), { shared: 0, status: 503 }));
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Could not check your family right now. Nothing was changed. Try again.')).toBe(true);
    expect(says(tree, 'needs a connection')).toBe(false);
    expect(button(tree, 'family-offer-share-all')).toBeTruthy();
  });

  it('a connection lost part-way reports what did get shared, and offers Try again', async () => {
    shareAll.mockRejectedValue(Object.assign(new Error('Network request failed'), { shared: 5 }));
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Shared 5 of 12 with Omar. 7 could not be shared.')).toBe(true);
    expect(button(tree, 'family-offer-retry')).toBeTruthy();
    expect(props.onShared).toHaveBeenCalledTimes(1);
  });
});

describe('Choose and No thanks', () => {
  it('Choose hands the person to the screen and shares nothing', async () => {
    const tree = await render();
    await press(tree, 'family-offer-choose');
    expect(props.onChoose).toHaveBeenCalledWith(OFFER);
    expect(shareAll).not.toHaveBeenCalled();
  });

  it('No thanks dismisses for good, with the token, confirms, and OK lets the card go', async () => {
    dismissOffer.mockResolvedValue(undefined);
    const tree = await render();
    await press(tree, 'family-offer-dismiss');
    expect(dismissOffer).toHaveBeenCalledWith('u-omar', 'tok');
    expect(says(tree, "Card removed for good. You can still share from Omar's row.")).toBe(true);
    expect(props.onDone).not.toHaveBeenCalled();
    await press(tree, 'family-offer-ok');
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('No thanks that cannot reach the server says so and keeps the card', async () => {
    dismissOffer.mockRejectedValue(new Error('Network request failed'));
    const tree = await render();
    await press(tree, 'family-offer-dismiss');
    expect(says(tree, 'Could not save that. Check your connection and try again.')).toBe(true);
    expect(button(tree, 'family-offer-dismiss')).toBeTruthy();
    expect(props.onDone).not.toHaveBeenCalled();
  });
});

describe('a Try again that fails part-way', () => {
  it('never reports more than the total between shared and not shared', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    shareSome.mockRejectedValue(Object.assign(new Error('Network request failed'), { shared: 1 }));
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    await press(tree, 'family-offer-retry');
    expect(says(tree, 'Shared 10 of 12 with Omar. 2 could not be shared.')).toBe(true);
  });
});

describe('the count it started with', () => {
  it('keeps it when the offer prop changes after sharing', async () => {
    shareAll.mockResolvedValue({ shared: 3, failedIds: ['a', 'b'], remaining: 0 });
    const tree = await render({ offer: { ...OFFER, count: 5 } });
    await press(tree, 'family-offer-share-all');
    await act(async () => { tree.update(<FamilyOfferCard {...props} offer={{ ...OFFER, count: 2 }} />); });
    expect(says(tree, 'Shared 3 of 5 with Omar. 2 could not be shared.')).toBe(true);
  });

  it('counts what the run left unshared as well as what failed', async () => {
    shareAll.mockResolvedValue({ shared: 7, failedIds: ['a'], remaining: 4 });
    const tree = await render();
    await press(tree, 'family-offer-share-all');
    expect(says(tree, 'Shared 7 of 12 with Omar. 5 could not be shared.')).toBe(true);
  });
});

describe('a run that shares nothing', () => {
  it('returns to the offer and follows the live count again', async () => {
    shareAll.mockRejectedValue(Object.assign(new Error('Network request failed'), { shared: 0 }));
    const tree = await render({ offer: { ...OFFER, count: 5 } });
    await press(tree, 'family-offer-share-all');
    await act(async () => { tree.update(<FamilyOfferCard {...props} offer={{ ...OFFER, count: 2 }} />); });
    expect(says(tree, "Omar doesn't have 2 memories you shared with Family.")).toBe(true);
  });
});
