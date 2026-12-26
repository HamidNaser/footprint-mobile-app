/**
 * 088 T013: a minimal stand-in for New Family's picker preview (74 x 104): the tinted page and
 * the two tabs, with no navigator, request or timer. The full preview, with invented people in
 * real New cards, comes later in this feature.
 */
import React from 'react';

import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';

const TABS = [{ id: 'me', label: 'Branch' }, { id: 'members', label: 'Everyone' }];
const noop = () => {};

export default function NewFamilyPreview() {
  return (
    <NewPage preview testID="new-family-preview">
      <UnderlineTabs tabs={TABS} activeId="me" onChange={noop} />
    </NewPage>
  );
}
