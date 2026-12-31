/** 082 T004 -- the Places style registry: unknown -> Classic, order, add/remove one at a time. */
import {
  registerPlacesStyle,
  unregisterPlacesStyle,
  getPlacesStyle,
  listPlacesStyles,
} from '../registry';

const Fake = () => null;

afterEach(() => {
  unregisterPlacesStyle('tree');
  unregisterPlacesStyle('cards');
});

describe('placesStyles registry', () => {
  it('has Classic first, with no list component', () => {
    const [first] = listPlacesStyles();
    expect(first).toMatchObject({ id: 'classic', List: null });
    expect(typeof first.label).toBe('string');
  });

  it('gives Classic for an unknown, missing or not-yet-registered style', () => {
    expect(getPlacesStyle('mosaic').id).toBe('classic');
    expect(getPlacesStyle(undefined).id).toBe('classic');
    expect(getPlacesStyle(null).id).toBe('classic');
    expect(getPlacesStyle('tree').id).toBe('classic');
  });

  it('returns a registered style, listed in registration order after Classic', () => {
    registerPlacesStyle({ id: 'tree', label: 'Tree', List: Fake });
    registerPlacesStyle({ id: 'cards', label: 'Cards', List: Fake });
    expect(getPlacesStyle('tree').List).toBe(Fake);
    expect(listPlacesStyles().map((s) => s.id)).toEqual(['classic', 'tree', 'cards']);
  });

  it('adding or removing one style leaves the others as they were', () => {
    registerPlacesStyle({ id: 'tree', label: 'Tree', List: Fake });
    registerPlacesStyle({ id: 'cards', label: 'Cards', List: Fake });
    unregisterPlacesStyle('tree');
    expect(listPlacesStyles().map((s) => s.id)).toEqual(['classic', 'cards']);
    expect(getPlacesStyle('tree').id).toBe('classic');
    expect(getPlacesStyle('cards').List).toBe(Fake);
  });

  it('registering the same id again replaces it in place; Classic cannot be replaced or removed', () => {
    registerPlacesStyle({ id: 'tree', label: 'Tree', List: Fake });
    const Other = () => null;
    registerPlacesStyle({ id: 'tree', label: 'Tree 2', List: Other });
    expect(listPlacesStyles().filter((s) => s.id === 'tree')).toHaveLength(1);
    expect(getPlacesStyle('tree').List).toBe(Other);
    registerPlacesStyle({ id: 'classic', label: 'X', List: Fake });
    unregisterPlacesStyle('classic');
    expect(getPlacesStyle('classic').List).toBeNull();
  });
});
