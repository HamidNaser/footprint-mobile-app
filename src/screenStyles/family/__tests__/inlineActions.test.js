// 126 T004: panelFor(rowKey, { sheet }) passes `sheet` to NewPersonActions; with no options it draws as today.
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../../../components/newLook/NewPersonActions', () => ({ NewPersonActions: () => null }));

const { NewPersonActions } = require('../../../components/newLook/NewPersonActions');
const { useInlineActionsState } = require('../inlineActions');

global.IS_REACT_ACT_ENVIRONMENT = true;

const model = { menu: { actionPerson: { id: 'p1' }, menuRows: [], close: jest.fn(), open: jest.fn() }, tree: { refresh: jest.fn() } };

function mountOpen() {
  let api;
  const Host = () => { api = useInlineActionsState(model); return null; };
  let t;
  act(() => { t = renderer.create(<Host />); });
  act(() => { api.dotsFor('h:p1', { id: 'p1' })(); });
  return { api: () => api, t };
}
const propsOf = (element) => {
  let t;
  act(() => { t = renderer.create(element); });
  const found = t.root.findByType(NewPersonActions).props;
  act(() => t.unmount());
  return found;
};

describe('panelFor', () => {
  it('without options renders NewPersonActions with no sheet, as today', () => {
    const { api, t } = mountOpen();
    const props = propsOf(api().panelFor('h:p1'));
    expect(props.sheet).toBeFalsy();
    expect(props.kind).toBe('family');
    expect(props.view).toBe('list');
    expect(props.person).toBe(model.menu.actionPerson);
    expect(props.rows).toBe(model.menu.menuRows);
    expect(Object.keys(props).sort()).toEqual(['details', 'handlers', 'kind', 'onClose', 'onView', 'person', 'rows', 'sheet', 'view']);
    act(() => t.unmount());
  });

  it('with { sheet: true } passes sheet through', () => {
    const { api, t } = mountOpen();
    expect(propsOf(api().panelFor('h:p1', { sheet: true })).sheet).toBe(true);
    act(() => t.unmount());
  });

  it('is null for a row that is not open', () => {
    const { api, t } = mountOpen();
    expect(api().panelFor('h:other', { sheet: true })).toBeNull();
    act(() => t.unmount());
  });
});
