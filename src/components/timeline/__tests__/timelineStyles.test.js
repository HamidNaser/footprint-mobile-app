/**
 * 094 T010 (FR-010, FR-023): `useTravelHeadingStyle` returns the Timeline variant's
 * `headingStyle` when it has one, and today's style otherwise (no variant, or a variant without it).
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

import { useTravelHeadingStyle } from '../timelineStyles';
import { TimelineVariantProvider } from '../TimelineVariant';

async function probe(parts) {
  let got;
  const Probe = () => { got = useTravelHeadingStyle(); return null; };
  await act(async () => {
    create(parts === undefined ? <Probe /> : (
      <TimelineVariantProvider parts={parts}><Probe /></TimelineVariantProvider>
    ));
  });
  return got;
}

describe('useTravelHeadingStyle', () => {
  it('is today\'s small-capital heading with no variant', async () => {
    const got = await probe(undefined);
    expect(got.textTransform).toBe('uppercase');
    expect(got.fontSize).toBe(11);
    expect(got.paddingHorizontal).toBe(18);
  });

  it('is today\'s heading when the variant has no headingStyle', async () => {
    const today = await probe(undefined);
    const got = await probe({});
    expect(got).toBe(today);
  });

  it('is the variant\'s headingStyle when it has one', async () => {
    const headingStyle = { fontSize: 10.5, textTransform: 'uppercase' };
    const got = await probe({ headingStyle });
    expect(got).toBe(headingStyle);
  });
});
