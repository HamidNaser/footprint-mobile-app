import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Linking, Modal } from 'react-native';

import FindPeopleSheet from '../FindPeopleSheet';
import * as W from '../findPeopleWording';
import { privacyPolicyUrl } from '../../../config/web.config';

global.IS_REACT_ACT_ENVIRONMENT = true;

function render(props = {}) {
  const handlers = { onYes: jest.fn(), onNotNow: jest.fn(), onClose: jest.fn() };
  let r;
  act(() => {
    r = renderer.create(<FindPeopleSheet visible {...handlers} {...props} />);
  });
  return { r, ...handlers };
}
const byLabel = (r, label) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const texts = (r) => r.root.findAllByType(require('react-native').Text).map((t) => [].concat(t.props.children).join(''));

describe('052 FindPeopleSheet', () => {
  beforeEach(() => jest.spyOn(Linking, 'openURL').mockResolvedValue(true));
  afterEach(() => jest.restoreAllMocks());

  it('shows the approved words with a header title', () => {
    const { r } = render();
    const all = texts(r);
    expect(all).toContain(W.FIND_PEOPLE_TITLE);
    expect(all).toContain(W.FIND_PEOPLE_INTRO);
    W.FIND_PEOPLE_BULLETS.forEach((b) => expect(all).toContain(b));
    const title = r.root.findAll((n) => n.props.accessibilityRole === 'header')[0];
    expect(title).toBeTruthy();
  });

  it('shows the Settings sentence only with fromSettings', () => {
    expect(texts(render().r)).not.toContain(W.FIND_PEOPLE_FROM_NOW_ON);
    expect(texts(render({ fromSettings: true }).r)).toContain(W.FIND_PEOPLE_FROM_NOW_ON);
  });

  it('Yes and Not now call their handlers', () => {
    const { r, onYes, onNotNow, onClose } = render();
    act(() => byLabel(r, W.FIND_PEOPLE_YES).props.onPress());
    expect(onYes).toHaveBeenCalledTimes(1);
    act(() => byLabel(r, W.FIND_PEOPLE_NOT_NOW).props.onPress());
    expect(onNotNow).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the back gesture only reports the close', () => {
    const { r, onYes, onNotNow, onClose } = render();
    act(() => r.root.findByType(Modal).props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onYes).not.toHaveBeenCalled();
    expect(onNotNow).not.toHaveBeenCalled();
  });

  it('while busy nothing fires', () => {
    const { r, onYes, onNotNow, onClose } = render({ busy: true });
    act(() => byLabel(r, W.FIND_PEOPLE_YES).props.onPress());
    act(() => byLabel(r, W.FIND_PEOPLE_NOT_NOW).props.onPress());
    act(() => r.root.findByType(Modal).props.onRequestClose());
    expect(byLabel(r, W.FIND_PEOPLE_YES).props.accessibilityState).toMatchObject({ disabled: true });
    expect(onYes).not.toHaveBeenCalled();
    expect(onNotNow).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the link opens the privacy page at #faces, and is a link to a screen reader', () => {
    const { r } = render();
    expect(byLabel(r, W.FIND_PEOPLE_LINK).props.accessibilityRole).toBe('link');
    act(() => byLabel(r, W.FIND_PEOPLE_LINK).props.onPress());
    expect(Linking.openURL).toHaveBeenCalledWith(`${privacyPolicyUrl()}#faces`);
  });

  it('shows the error line only when given', () => {
    expect(texts(render().r)).not.toContain(W.COULD_NOT_TURN_ON_TEXT);
    expect(texts(render({ error: W.COULD_NOT_TURN_ON_TEXT }).r)).toContain(W.COULD_NOT_TURN_ON_TEXT);
  });

  it('renders nothing when not visible', () => {
    const { r } = render({ visible: false });
    expect(r.toJSON()).toBeNull();
  });
});
