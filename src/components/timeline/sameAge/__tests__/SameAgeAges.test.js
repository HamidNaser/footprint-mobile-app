/**
 * 094 T015 -- `sameAge/SameAgeAges.js` under a New Timeline variant (FR-011, FR-012, FR-014,
 * FR-015, US2-2, US2-3).
 *
 * With `variant.CompareRow`, every age is drawn through it with mode "sameAge", today's cards
 * (each with its own real year, "—" where today shows it), the row's total over the shown,
 * not-dropped columns' reads (none while any is loading or failed, nor while `readerPending`),
 * the Same age mark (`lastOpened('sameAge')`), and today's `cardLabel` as `labelFor`. Without a
 * variant: today's rows.
 *
 * `DerivativeImage` is mocked as a bare host element, as in `SameYearYears.test.js`.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import SameAgeAges, { cardLabel } from '../SameAgeAges';
import { SameAgeGapKind, SameAgeStatus } from '../sameAgeModel';
import { TimelineVariantProvider, useTimelineVariant } from '../../TimelineVariant';
import { TIMELINE_SAME_AGE_LOAD_ERROR_TEXT } from '../../timelineWording';

jest.mock('../../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

// ---------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------

const NOW = 2026;
const media = (id) => ({ id, thumbnailUrl: `https://example.test/${id}.jpg` });
const person = (id, name, extra) => ({
  personId: id, name, avatar: null, isSelf: false, ...extra,
});

const YOU = person('p1', 'Nadia', { isSelf: true, birthYear: 1990 });
const SAMI = person('p2', 'Sami', { birthYear: 1962 });
const YUSUF = person('p3', 'Yusuf', { birthYear: 1938 });
const KID = person('p5', 'Lina', { birthYear: 2010 });
const NOBIRTH = person('p6', 'Omar', { birthYear: 0 });
const COLUMNS = [YOU, SAMI, YUSUF];

const yearRow = (year, momentCount, previewMedia = []) => ({
  year, momentCount, previewMedia, isBirthYear: false, milestones: [],
});
const ready = (who, years) => ({
  status: SameAgeStatus.READY, overview: { person: who, years }, error: null,
});
const loadingRead = () => ({ status: SameAgeStatus.LOADING, overview: null, error: null });
const failedRead = () => ({ status: SameAgeStatus.FAILED, overview: null, error: new Error('x') });

/** At 25: Nadia 2015 (9), Sami 1987 (4), Yusuf 1963 (1). */
function nineFourOne() {
  return {
    0: ready(YOU, [yearRow(2015, 9, [media('n')])]),
    1: ready(SAMI, [yearRow(1987, 4, [media('s')])]),
    2: ready(YUSUF, [yearRow(1963, 1, [media('y')]), yearRow(1958, 2)]),
  };
}

const birthYearFor = (p) => (p && p.birthYear > 0 ? p.birthYear : null);

// ---------------------------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------------------------

const seen = [];
const CompareRow = (props) => {
  seen.push(props);
  return (
    <TouchableOpacity testID={`fake-row-${props.period}`} onPress={() => props.onOpen(props.period)}>
      <Text style={{ color: 'x' }}>{`fake ${props.period}`}</Text>
    </TouchableOpacity>
  );
};
const PARTS = { CompareRow };
let api;
const Spy = ({ children }) => {
  api = useTimelineVariant();
  return children;
};

const base = {
  columns: COLUMNS,
  chosen: [true, true, true],
  birthYearFor,
  now: NOW,
  readerStatus: SameAgeStatus.READY,
};

const el = (props, variant = true) => {
  const list = <SameAgeAges {...base} overviewByColumn={nineFourOne()} {...props} />;
  return variant
    ? <TimelineVariantProvider parts={PARTS}><Spy>{list}</Spy></TimelineVariantProvider>
    : list;
};

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const mounted = [];
afterEach(async () => {
  while (mounted.length) {
    const tree = mounted.pop();
    await act(async () => { tree.unmount(); });
  }
});

async function mount(props, variant = true) {
  let tree;
  await act(async () => { tree = create(el(props, variant)); });
  mounted.push(tree);
  await settle();
  return tree;
}

async function update(tree, props) {
  await act(async () => { tree.update(el(props)); });
  await settle();
}

function latest() {
  const by = {};
  seen.forEach((p) => { by[p.period] = p; });
  return by;
}

const hostIds = (tree, match) => tree.root
  .findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && match(n.props.testID));

beforeEach(() => {
  seen.length = 0;
  api = null;
});

describe('SameAgeAges with a variant (094 T015)', () => {
  it('draws every age through the variant, highest first, with mode, cards, flags and labelFor', async () => {
    const tree = await mount({});
    expect(hostIds(tree, (id) => id.startsWith('same-age-row-'))).toHaveLength(0);
    const rows = latest();
    const ages = Object.keys(rows).map(Number).sort((a, b) => b - a);
    expect(ages).toEqual([25, 20]);
    expect(rows[25]).toMatchObject({ mode: 'sameAge', period: 25, isFirst: true, isLast: false, chosen: false });
    expect(rows[20]).toMatchObject({ isFirst: false, isLast: true });
    expect(rows[25].labelFor).toBe(cardLabel);
    expect(rows[25].cards).toHaveLength(3);
  });

  it('each card keeps its real year (US2-3)', async () => {
    await mount({});
    const row = latest()[25];
    expect(row.cards.map((c) => c.yearText)).toEqual(['2015', '1987', '1963']);
    expect(row.cards.map((c) => c.count)).toEqual([9, 4, 1]);
  });

  it('a person not yet that age is a not-yet card, "Not 25 yet", year "—" (US2-3)', async () => {
    await mount({
      columns: [YOU, SAMI, KID],
      overviewByColumn: { ...nineFourOne(), 2: ready(KID, [yearRow(2020, 3)]) },
    });
    const card = latest()[25].cards[2];
    expect(card).toMatchObject({ kind: SameAgeGapKind.NOT_YET, words: 'Not 25 yet', yearText: '—' });
  });

  it('cardLabel is today\'s label, now exported', () => {
    expect(cardLabel({ label: 'You', yearText: '2015', count: 9, words: '' }, 25))
      .toBe('You, age 25, 2015, 9 memories');
    expect(cardLabel({ label: 'Lina', yearText: '—', words: 'Not 25 yet' }, 25))
      .toBe('Lina, age 25, —, Not 25 yet');
  });

  it('totals the row: 9, 4 and 1 make 14', async () => {
    await mount({});
    expect(latest()[25].total).toBe(14);
  });

  it('leaving a person out blanks their column and totals the others', async () => {
    await mount({ chosen: [true, false, true] });
    const row = latest()[25];
    expect(row.total).toBe(10);
    expect(row.cards[1]).toEqual({ column: 1, shown: false });
  });

  it('no total while a chosen person is loading or failed; it appears once ready (US2-2)', async () => {
    const tree = await mount({ overviewByColumn: { ...nineFourOne(), 1: loadingRead() } });
    expect(latest()[25].total).toBe(null);
    await update(tree, { overviewByColumn: { ...nineFourOne(), 1: failedRead() } });
    expect(latest()[25].total).toBe(null);
    await update(tree, { overviewByColumn: nineFourOne() });
    expect(latest()[25].total).toBe(14);
  });

  it('a person left out who failed holds no total back', async () => {
    await mount({ overviewByColumn: { ...nineFourOne(), 1: failedRead() }, chosen: [true, false, true] });
    expect(latest()[25].total).toBe(10);
  });

  it('a dropped person (no birth year) holds no total back and adds nothing', async () => {
    await mount({
      columns: [YOU, SAMI, NOBIRTH],
      overviewByColumn: { 0: nineFourOne()[0], 1: nineFourOne()[1], 2: loadingRead() },
    });
    const row = latest()[25];
    expect(row.cards[2]).toEqual({ column: 2, shown: false });
    expect(row.total).toBe(13);
  });

  it('a reader with no birth year beside ready relatives: each row totals the relatives (R2, US2-5)', async () => {
    const READER_NO_BIRTH = { ...YOU, birthYear: 0 };
    await mount({ columns: [READER_NO_BIRTH, SAMI, YUSUF], readerPending: false });
    const rows = latest();
    // Sami (born 1962) and Yusuf (1938): at 25 -> 1987 (4) and 1963 (1); the reader adds nothing.
    expect(rows[25].cards[0]).toEqual({ column: 0, shown: false });
    expect(rows[25].total).toBe(5);
    expect(rows[25].total).toBe(rows[25].cards.reduce((n, c) => n + (c.shown ? c.count : 0), 0));
  });

  it('no total while readerPending; totals once it clears', async () => {
    const tree = await mount({ readerPending: true });
    expect(latest()[25].total).toBe(null);
    await update(tree, { readerPending: false });
    expect(latest()[25].total).toBe(14);
  });

  it('a tap marks the age, then calls today\'s handler; the row is drawn chosen', async () => {
    const onOpenAge = jest.fn();
    const onOpenCard = jest.fn();
    const tree = await mount({ onOpenAge, onOpenCard });
    await act(async () => {
      tree.root.findAll((n) => n.props.testID === 'fake-row-20' && typeof n.props.onPress === 'function')[0]
        .props.onPress();
    });
    expect(onOpenAge).toHaveBeenCalledWith(20);
    expect(api.lastOpened('sameAge')).toBe(20);
    expect(latest()[20].chosen).toBe(true);
    expect(latest()[25].chosen).toBe(false);

    await act(async () => { latest()[25].onOpenCard(25, 1); });
    expect(onOpenCard).toHaveBeenCalledWith(25, 1);
    expect(api.lastOpened('sameAge')).toBe(25);
    expect(latest()[25].chosen).toBe(true);
    // Same year's mark is untouched.
    expect(api.lastOpened('sameYear')).toBe(null);
  });

  it('passes the retry handler through', async () => {
    const onRetryPerson = jest.fn();
    await mount({ onRetryPerson });
    latest()[25].onRetryPerson(2);
    expect(onRetryPerson).toHaveBeenCalledWith(2);
  });

  it('keeps the mark when a person is left out, clears it when the people shown change', async () => {
    const tree = await mount({});
    await act(async () => { api.markOpened('sameAge', 25); });
    await update(tree, { chosen: [true, false, true] });
    expect(api.lastOpened('sameAge')).toBe(25);
    expect(latest()[25].chosen).toBe(true);

    const OMAR = person('p4', 'Omar', { birthYear: 1965 });
    await update(tree, {
      columns: [YOU, OMAR, YUSUF],
      chosen: [true, false, true],
      overviewByColumn: { ...nineFourOne(), 1: ready(OMAR, [yearRow(1990, 2)]) },
    });
    expect(api.lastOpened('sameAge')).toBe(null);
  });

  it('keeps today\'s message states under a variant', async () => {
    const failed = await mount({ readerStatus: SameAgeStatus.FAILED, onRetry: jest.fn() });
    expect(failed.root.findAllByType(Text).some((t) => t.props.children === TIMELINE_SAME_AGE_LOAD_ERROR_TEXT))
      .toBe(true);
    const loading = await mount({ overviewByColumn: { 0: loadingRead(), 1: loadingRead(), 2: loadingRead() } });
    expect(hostIds(loading, (id) => id === 'same-age-ages-loading')).toHaveLength(1);
    expect(seen).toHaveLength(0);
  });
});

describe('SameAgeAges without a variant (094 T015)', () => {
  it('draws today\'s rows and never a CompareRow, with or without readerPending', async () => {
    const tree = await mount({}, false);
    const withPending = await mount({ readerPending: true }, false);
    expect(seen).toHaveLength(0);
    expect(hostIds(tree, (id) => id === 'same-age-row-25')).toHaveLength(1);
    expect(JSON.stringify(withPending.toJSON())).toBe(JSON.stringify(tree.toJSON()));
  });
});
