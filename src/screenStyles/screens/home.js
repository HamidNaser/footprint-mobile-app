/**
 * 086 T010: New Home plugs in here (084 contract `phone-plug-in.md`, 086 plan "Plug-in and screen").
 *
 * `Screen` is the New Home (header "Aqrava", For You · Suggestions · To write); it opens no pages
 * of its own, so there are no `routes`. `Preview` is a minimal stand-in until T023 builds
 * `NewHomePreview`: the contract's entry is `{ Screen, Preview }` and 084's registry test holds
 * every filled stub to it (the same stand-in step 088 T013 took for Family). It draws the tinted
 * page and the three tabs, with no navigator, request or timer.
 */
import React from 'react';

import NewHomeScreen from '../home/NewHomeScreen';
import { NewPage } from '../frame/NewPage';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HOME_TABS } from '../home/wording';

const noop = () => {};

function Preview() {
  return (
    <NewPage preview testID="new-home-preview">
      <UnderlineTabs tabs={HOME_TABS} activeId="foryou" onChange={noop} />
    </NewPage>
  );
}

export default { Screen: NewHomeScreen, Preview };
