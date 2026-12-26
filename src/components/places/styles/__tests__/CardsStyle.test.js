/**
 * 082 T009 -- the Cards style list (FR-006, FR-010, FR-011, FR-014, FR-016, FR-017, FR-019;
 * US4). RED half: Task 10 builds `styles/cards/CardsStyleList.js` (default export) and
 * `styles/cards/cardsCredits.js` (named export `cardsCredits`).
 *
 * testIDs the component must carry (`<id>` = place id, `<key>` = the tree row key, e.g.
 * `c:US/r:Kansas`, `<year>` = 2026):
 *   cards-list                     root of the list
 *   cards-group-<key>              the tappable group row (country / state / city): onToggleGroup(key)
 *   cards-group-picture-<key>      the round picture frame of that group row (host view with the
 *                                  picture inside; flag emoji for a country)
 *   cards-place-<id>               the tappable card / row of one address: onPlacePress(place)
 *   cards-arrow-<id>               the round chevron button: onTogglePlaceOpen(id) only
 *   cards-photo-<id>               the address photo frame (open card: 108 x 86; closed row smaller)
 *   cards-faces-<id>               the people circles of the open card (24 pt) -- absent when closed
 *   cards-city-<id>                the "pin + city, state" text group of the open card
 *   cards-meta-<id>                the ONE row holding cards-faces-<id> and cards-city-<id>
 *   cards-viewall-<id>             the "View all memories from this place" button: onPlacePress(place)
 *   cards-years-<id>               the box holding the year rows
 *   cards-year-<id>-<year>         the tappable year row: onYearPress(place, yearView)
 *   cards-year-chip-<id>-<year>    the year chip (text = the year)
 *   cards-year-faces-<id>-<year>   the circles of that year (24 pt)
 *   cards-year-count-<id>-<year>   the memories chip: picture icon + the number only
 * Header note for Task 10/11: US4 Acc 1 (a shown state/city picture is listed in the picture credits)
 * is only covered here at the pure-helper level (cardsCredits). Task 10 must add a PlacesScreen-level
 * test: Cards registered, tap the credits link, see the state/city picture's creator.
 * Row keys come from buildPlacesTree: `c:US`, `c:US/r:Kansas`, `c:US/r:Kansas/t:Lenexa`, `c:US/r:Missouri`.
 * Icons are Ionicons (outline): chevron-down (closed arrow), chevron-up (open arrow),
 * chevron-forward (year row), location-outline (pin), image-outline (picture icon).
 * Circles: photo -> <Image source={{uri}}>; no photo -> the initial (one letter) as <Text>;
 * the overflow is a <Text> "+N". A person's name is never drawn in full.
 */
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../../../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});

jest.mock('../../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', style: props.style, media: props.media }),
  };
});

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Image, StyleSheet, Text } from 'react-native';
import CardsStyleList from '../cards/CardsStyleList';
import { cardsCredits } from '../cards/cardsCredits';
import { buildPlacesTree, visibleRows, groupPlaceRuns } from '../../../../utils/placesTree';
import { placeDrawing } from '../../../../assets/places';

global.IS_REACT_ACT_ENVIRONMENT = true;

const face = (n) => `https://example.test/avatars/${n}.jpg`;
const person = (userId, name, avatar, memoryCount, relations = ['family']) => ({ userId, name, avatar, memoryCount, relations });
const me = person('me', 'Maya Viewer', face('me'), 2, ['self']);
const ann = person('ann', 'Ann Alder', face('ann'), 3);
const bob = person('bob', 'Bob Birch', null, 2); // no photo -> initial
const cy = person('cy', 'Cy Cedar', face('cy'), 1);
const dee = person('dee', 'Dee Dune', face('dee'), 1);
const zero = person('zed', 'Zed Zero', face('zed'), 0); // a relative with no memories

const LONG = 'The Very Long Named Guest House at the End of the Winding Creekside Road and Beyond';
const place = (id, name, years, geo = {}, extra = {}) => ({
  id,
  name,
  subtitle: 'x',
  geography: { country: 'United States', countryCode: 'US', region: 'Kansas', city: 'Lenexa', ...geo },
  years,
  ...extra,
});

const PLACES = [
  place('p1', '10 Maple St', [
    { year: 2016, people: [ann] },
    { year: 2026, people: [ann, me, bob, cy, dee, zero] },
    { year: 2021, people: [bob, me] },
  ], {}, { covers: { everyone: 'https://cdn.test/p1-cover.jpg' } }),
  place('p2', '12 Maple St', [{ year: 2024, people: [ann, bob] }]),
  place('p3', LONG, [{ year: 2023, people: [me] }]),
  place('p4', 'Elm Cottage', [{ year: 2022, people: [cy] }], { region: 'Missouri', city: 'Kansas City' }),
];

const PIC = (kind, key, role, name) => ({
  kind, key, role,
  imageUrl: `https://img.test/${name}.jpg`,
  thumbnailUrl: `https://img.test/${name}-t.jpg`,
  sourceUrl: `https://commons.wikimedia.org/wiki/File:${name}.jpg`,
  author: `Author ${name}`,
  license: 'CC BY-SA 4.0',
});
const KS_SEAL = PIC('state', 'US/Kansas', 'seal', 'KS');
const LENEXA_CROP = PIC('city', 'US/Kansas/Lenexa', 'crop', 'Lenexa');
const MO_SEAL = PIC('state', 'US/Missouri', 'seal', 'MO');
const VENUE_P2 = PIC('venue', 'p2', 'venue', 'P2');

const US = 'c:US'; // buildPlacesTree keys a country by countryCode || country
const KS = `${US}/r:Kansas`;
const LEN = `${KS}/t:Lenexa`;
const MO = `${US}/r:Missouri`;

const build = ({ pictures = [], openGroups = [US, KS, LEN, MO], button = 'everyone' } = {}) => {
  const tree = buildPlacesTree(PLACES, { button, pictures });
  const openKeys = new Set(openGroups);
  const rows = visibleRows(tree, openKeys);
  return { tree, rows, openKeys, drawnRows: groupPlaceRuns(rows), pictures };
};

const render = (over = {}, buildOpts = {}) => {
  const b = build(buildOpts);
  const props = {
    ...b,
    onToggleGroup: jest.fn(),
    searching: false,
    openPlaceIds: new Set(),
    onTogglePlaceOpen: jest.fn(),
    onPlacePress: jest.fn(),
    onYearPress: jest.fn(),
    selectedPlaceId: null,
    credits: [],
    onShowCredits: jest.fn(),
    viewer: { id: 'me', name: 'Maya Viewer' },
    themeName: 'white',
    button: 'everyone',
    ...over,
  };
  let r;
  act(() => { r = TestRenderer.create(<CardsStyleList {...props} />); });
  return { r, props };
};

const textOf = (t) => [].concat(t.props.children).join('');
const texts = (n) => n.findAllByType(Text).map(textOf);
const host = (r, id) => r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const must = (r, id) => { const h = host(r, id); expect(h).toBeTruthy(); return h; };
const press = (r, id) => {
  const node = r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function').pop();
  expect(node).toBeTruthy();
  act(() => node.props.onPress({ stopPropagation() {} }));
};
const flat = (n) => StyleSheet.flatten(n.props.style) || {};
const icons = (n) => n.findAll((x) => x.type === 'Icon').map((x) => x.props.name);
const uris = (n) => n.findAllByType(Image).map((i) => i.props.source && i.props.source.uri);
const ids = (r, re) => r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && re.test(n.props.testID))
  .map((n) => n.props.testID);

describe('Cards style (082 US4)', () => {
  describe('same rules as Tree', () => {
    it('several addresses are open at once, each showing its years', () => {
      const { r } = render({ openPlaceIds: new Set(['p1', 'p2']) });
      expect(host(r, 'cards-years-p1')).toBeTruthy();
      expect(host(r, 'cards-years-p2')).toBeTruthy();
      expect(host(r, 'cards-years-p3')).toBeUndefined();
      expect(host(r, 'cards-faces-p1')).toBeTruthy();
      expect(host(r, 'cards-faces-p2')).toBeTruthy();
    });

    it('the arrow toggles only its own address and does not open the detail view', () => {
      const { r, props } = render({ openPlaceIds: new Set(['p1']) });
      press(r, 'cards-arrow-p2');
      expect(props.onTogglePlaceOpen).toHaveBeenCalledTimes(1);
      expect(props.onTogglePlaceOpen).toHaveBeenCalledWith('p2');
      press(r, 'cards-arrow-p1');
      expect(props.onTogglePlaceOpen).toHaveBeenLastCalledWith('p1');
      expect(props.onPlacePress).not.toHaveBeenCalled();
    });

    it('arrows are round chevron buttons: down when closed, up when open, as Ionicons not glyphs', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      expect(icons(must(r, 'cards-arrow-p1'))).toEqual(['chevron-up']);
      expect(icons(must(r, 'cards-arrow-p2'))).toEqual(['chevron-down']);
      const all = texts(r.root).join('');
      expect(all).not.toMatch(/[⌄⌃›‹▾▴▸▼▲]/);
    });

    it('a tap elsewhere on the card calls onPlacePress with that place; a year row calls onYearPress', () => {
      const { r, props } = render({ openPlaceIds: new Set(['p1']) });
      press(r, 'cards-place-p1');
      expect(props.onPlacePress).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
      press(r, 'cards-place-p2');
      expect(props.onPlacePress).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p2' }));
      expect(props.onTogglePlaceOpen).not.toHaveBeenCalled();
      press(r, 'cards-year-p1-2021');
      expect(props.onYearPress).toHaveBeenCalledTimes(1);
      const [p, y] = props.onYearPress.mock.calls[0];
      expect(p).toMatchObject({ id: 'p1' });
      expect(y).toMatchObject({ year: 2021 });
    });

    it('a group row toggles that group (and only that)', () => {
      const { r, props } = render();
      press(r, `cards-group-${KS}`);
      expect(props.onToggleGroup).toHaveBeenCalledWith(KS);
      expect(props.onToggleGroup).toHaveBeenCalledTimes(1);
    });

    it('draws only people with memories as circles: at most three then "+N", viewer first, no names', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      const faces = must(r, 'cards-faces-p1');
      // 2026 has me, ann, bob, cy, dee; the card sums all years: me first, then the others.
      const t = texts(faces);
      expect(t.filter((x) => /^\+\d+$/.test(x))).toEqual(['+2']);
      const shownImages = uris(faces);
      expect(shownImages[0]).toBe(face('me'));
      expect(shownImages).not.toContain(face('zed'));
      expect(shownImages.length + t.filter((x) => /^[A-Z?]$/.test(x)).length).toBe(3);
      // never a name as text, anywhere on the list
      const all = texts(r.root).join('|');
      ['Maya', 'Ann Alder', 'Bob Birch', 'Cy Cedar', 'Dee Dune', 'Zed'].forEach((n) => expect(all).not.toContain(n));
    });

    it('a person with no photo is drawn as their initial', () => {
      const { r } = render({ openPlaceIds: new Set(['p2']) }); // p2: ann (photo), bob (no photo)
      const faces = must(r, 'cards-faces-p2');
      expect(texts(faces)).toContain('B');
      expect(uris(faces)).toContain(face('ann'));
      expect(texts(faces).some((x) => /^\+/.test(x))).toBe(false);
    });

    it('year rows are newest first', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      const order = ids(r, /^cards-year-p1-\d{4}$/).map((x) => Number(x.slice(-4)));
      expect(order).toEqual([2026, 2021, 2016]);
    });

    it('a long place name wraps, in full', () => {
      const { r } = render();
      const name = r.root.findAllByType(Text).find((t) => textOf(t) === LONG);
      expect(name).toBeTruthy();
      expect(name.props.numberOfLines).toBeUndefined();
      const open = render({ openPlaceIds: new Set(['p3']) }).r;
      const openName = open.root.findAllByType(Text).find((t) => textOf(t) === LONG);
      expect(openName.props.numberOfLines).toBeUndefined();
    });

    it('arrows, card rows and year rows are at least 44 points', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      ['cards-arrow-p1', 'cards-arrow-p2'].forEach((id) => {
        const s = flat(must(r, id));
        expect([id, (s.minWidth ?? s.width) >= 44, (s.minHeight ?? s.height) >= 44]).toEqual([id, true, true]);
      });
      ['cards-place-p1', 'cards-place-p2', `cards-group-${KS}`, 'cards-year-p1-2026', 'cards-year-p1-2021', 'cards-year-p1-2016']
        .forEach((id) => {
          const s = flat(must(r, id));
          expect([id, (s.minHeight ?? s.height) >= 44]).toEqual([id, true]);
        });
    });

    it('draws no decorative side marks (no dots, no handles, no tree lines)', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      expect(ids(r, /dot|handle|grip|line|mark|rail/i)).toEqual([]);
      expect(icons(r.root).filter((n) => /ellipsis|reorder|menu|drag|grip/.test(n))).toEqual([]);
    });
  });

  describe('the open card', () => {
    it('has a 108 x 86 photo and 24 point circles', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      const photo = flat(must(r, 'cards-photo-p1'));
      expect([photo.width, photo.height]).toEqual([108, 86]);
      const circles = must(r, 'cards-faces-p1').findAllByType(Image);
      expect(circles.length).toBeGreaterThan(0);
      circles.forEach((i) => {
        const s = flat(i);
        expect([s.width, s.height]).toEqual([24, 24]);
      });
    });

    it('puts the faces and "pin + city, state" on ONE row', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      const meta = must(r, 'cards-meta-p1');
      expect(meta.findAll((n) => n.props.testID === 'cards-faces-p1').length).toBeGreaterThan(0);
      expect(meta.findAll((n) => n.props.testID === 'cards-city-p1').length).toBeGreaterThan(0);
      expect(flat(meta).flexDirection).toBe('row');
      expect(flat(meta).flexWrap).not.toBe('wrap');
      const city = must(r, 'cards-city-p1');
      expect(icons(city)).toEqual(['location-outline']);
      expect(texts(city)).toEqual(['Lenexa, Kansas']);
    });

    it('draws the faces and city row under the photo at the full card width, not in the narrow text column', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      const meta = must(r, 'cards-meta-p1');
      // Not inside the photo-and-name press area (where only ~54pt is left for the city) ...
      expect(must(r, 'cards-place-p1').findAll((n) => n === meta).length).toBe(0);
      // ... but a direct child of the card itself, so it spans the card's width.
      expect(must(r, 'cards-card-p1').findAll((n) => n.props.testID === 'cards-meta-p1').length).toBeGreaterThan(0);
      const city = flat(must(r, 'cards-city-p1'));
      expect(city.flexShrink).toBe(1);
      expect(must(r, 'cards-city-p1').findAllByType(Text).filter((n) => n.props.numberOfLines === 1 && n.props.ellipsizeMode === 'tail')).toHaveLength(1);
    });

    it('draws no divider bar in the meta row when there are no circles, and none when there is no city', () => {
      const CardsPlaceCard = require('../cards/CardsPlaceCard').default;
      const mk = (geography, people) => {
        let r;
        act(() => {
          r = TestRenderer.create(
            <CardsPlaceCard
              node={{ place: { id: 'q', name: 'Q', geography }, count: 1, photos: [], contributors: { people }, years: [] }}
              open
              onTogglePlaceOpen={() => {}}
              onPlacePress={() => {}}
              onYearPress={() => {}}
              themeName="white"
            />,
          );
        });
        return r;
      };
      const geo = { city: 'Lenexa', region: 'Kansas', country: 'United States' };
      expect(host(mk(geo, [ann]), 'cards-bar-q')).toBeTruthy();
      expect(host(mk(geo, []), 'cards-bar-q')).toBeUndefined();
      expect(host(mk(geo, [zero]), 'cards-bar-q')).toBeUndefined();
      expect(host(mk({ country: '' }, [ann]), 'cards-bar-q')).toBeUndefined();
    });

    it('shows the name, the memory count, and "View all memories from this place" opening that place', () => {
      const { r, props } = render({ openPlaceIds: new Set(['p1']) });
      const card = texts(must(r, 'cards-place-p1'));
      expect(card).toContain('10 Maple St');
      expect(card).toContain('16 memories');
      expect(texts(must(r, 'cards-viewall-p1'))).toEqual(['View all memories from this place']);
      press(r, 'cards-viewall-p1');
      expect(props.onPlacePress).toHaveBeenCalledTimes(1);
      expect(props.onPlacePress).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
      expect(props.onTogglePlaceOpen).not.toHaveBeenCalled();
      expect(host(render().r, 'cards-viewall-p1')).toBeUndefined(); // closed: no button
    });
  });

  describe('year rows', () => {
    it('show a year chip, circles (24) and a memories chip with the picture icon and the number only', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      expect(texts(must(r, 'cards-year-chip-p1-2026'))).toEqual(['2026']);
      const yf = must(r, 'cards-year-faces-p1-2026');
      expect(uris(yf)[0]).toBe(face('me'));
      yf.findAllByType(Image).forEach((i) => expect([flat(i).width, flat(i).height]).toEqual([24, 24]));
      expect(texts(yf).filter((x) => /^\+\d+$/.test(x))).toEqual(['+2']); // 5 people with memories
      const chip = must(r, 'cards-year-count-p1-2026');
      expect(icons(chip)).toEqual(['image-outline']);
      expect(texts(chip)).toEqual(['9']);
      expect(texts(must(r, 'cards-year-count-p1-2021'))).toEqual(['4']);
      expect(texts(must(r, 'cards-year-p1-2026')).join(' ')).not.toMatch(/memories/);
      expect(icons(must(r, 'cards-year-p1-2026'))).toContain('chevron-forward');
    });
  });

  describe('closed address rows', () => {
    it('show a photo, name and count but NO circles', () => {
      const { r } = render({ openPlaceIds: new Set(['p1']) });
      expect(host(r, 'cards-faces-p2')).toBeUndefined();
      expect(host(r, 'cards-photo-p2')).toBeTruthy();
      expect(texts(must(r, 'cards-place-p2'))).toEqual(expect.arrayContaining(['12 Maple St', '5 memories']));
      expect(texts(must(r, 'cards-place-p2')).some((x) => /^\+\d/.test(x))).toBe(false);
      expect(uris(must(r, 'cards-place-p2')).filter((u) => /avatars/.test(u))).toEqual([]);
    });
  });

  describe('pictures', () => {
    it('a country shows its flag emoji in a circle', () => {
      const { r } = render();
      const pic = must(r, `cards-group-picture-${US}`);
      expect(texts(pic)).toContain('\u{1F1FA}\u{1F1F8}');
      const s = flat(pic);
      expect(s.borderRadius).toBeGreaterThanOrEqual(s.width / 2);
    });

    it('state and city rows show their approved picture when one exists', () => {
      const { r } = render({}, { pictures: [KS_SEAL, LENEXA_CROP] });
      expect(uris(must(r, `cards-group-picture-${KS}`))).toEqual([KS_SEAL.thumbnailUrl]);
      expect(uris(must(r, `cards-group-picture-${LEN}`))).toEqual([LENEXA_CROP.thumbnailUrl]);
    });

    it('otherwise the app\'s drawing, as PlacePicture falls back today', () => {
      const { r } = render({}, { pictures: [KS_SEAL] });
      const city = must(r, `cards-group-picture-${LEN}`).findAllByType(Image);
      expect(city).toHaveLength(1);
      expect(city[0].props.source).toBe(placeDrawing('city'));
      const state = must(r, `cards-group-picture-${MO}`).findAllByType(Image);
      expect(state[0].props.source).toBe(placeDrawing('state'));
    });

    it('a failed state picture falls to the drawing', () => {
      const { r } = render({}, { pictures: [KS_SEAL] });
      const img = () => must(r, `cards-group-picture-${KS}`).findAllByType(Image);
      act(() => img()[0].props.onError());
      expect(img()[0].props.source).toBe(placeDrawing('state'));
    });

    it('an address keeps its order: memory photo, then the approved place picture, then the drawing', () => {
      const { r } = render({}, { pictures: [VENUE_P2] });
      // p1 has a cover; p2 has only the approved venue picture; p3 has neither
      expect(uris(must(r, 'cards-photo-p1'))).toEqual(['https://cdn.test/p1-cover.jpg']);
      expect(uris(must(r, 'cards-photo-p2'))).toEqual([VENUE_P2.thumbnailUrl]);
      expect(must(r, 'cards-photo-p3').findAllByType(Image)[0].props.source).toBe(placeDrawing('generic'));
    });
  });

  describe('cardsCredits(rows, credits)', () => {
    it('lists the state and city pictures the style shows, once, after the credits already given', () => {
      const b = build({ pictures: [KS_SEAL, LENEXA_CROP, MO_SEAL] });
      const existing = [VENUE_P2];
      const out = cardsCredits(b.rows, existing);
      expect(out.map((c) => c.sourceUrl)).toEqual([VENUE_P2.sourceUrl, KS_SEAL.sourceUrl, LENEXA_CROP.sourceUrl, MO_SEAL.sourceUrl]);
      expect(cardsCredits(b.rows, out).length).toBe(out.length); // no duplicates
      expect(existing).toHaveLength(1); // input untouched
    });

    it('does not list a picture that is not shown (its group is not on screen), nor a non-Wikimedia one', () => {
      const b = build({ pictures: [KS_SEAL, LENEXA_CROP, MO_SEAL], openGroups: [US, MO] });
      // Kansas is a closed state: its row shows, but Lenexa (a city inside) is not drawn.
      const out = cardsCredits(b.rows, []);
      expect(out.map((c) => c.sourceUrl)).toEqual(expect.arrayContaining([KS_SEAL.sourceUrl, MO_SEAL.sourceUrl]));
      expect(out.map((c) => c.sourceUrl)).not.toContain(LENEXA_CROP.sourceUrl);
      const own = { ...KS_SEAL, key: 'US/Kansas', sourceUrl: 'https://example.com/ks.jpg' };
      const b2 = build({ pictures: [own] });
      expect(cardsCredits(b2.rows, [])).toEqual([]);
    });

    it('with no approved state or city pictures it gives back the credits it was given', () => {
      const b = build();
      expect(cardsCredits(b.rows, [VENUE_P2])).toEqual([VENUE_P2]);
      expect(cardsCredits(b.rows, undefined)).toEqual([]);
    });
  });
});
