/**
 * 088 T013: the New Family screen, drawn from `FamilyScreen`'s `model` (data-model.md) on the 084
 * frame: `NewPage`, `NewHeader` ("Family", calendar, bell, picture), `UnderlineTabs` (Branch `me`,
 * Everyone `members`), then the toolbar "Your family" (HeadingRow `plain`) with three round icons on
 * the viewer's own family, or today's `ViewingBar` on someone else's. The body is chosen by tab.
 * On Everyone the toolbar's title is larger, it wraps at large text, and its note is the total
 * ("N people", reported by `NewEveryone`; none while loading, failed or empty) (126 T006, FR-003).
 *
 * Branch draws `NewBranch` (T014) and Everyone `NewEveryone` (T015) at the `BODIES` seam below.
 * The person actions (T021) are held here, one at a time, and provided to both bodies: Branch draws
 * them under the row, Everyone in its bottom sheet (126 T009). They close when their row stops being
 * drawn (a tab switch, a collapsed household).
 */
import React, { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import ViewingBar from '../../components/family/ViewingBar';
import { AddRelativeIcon, InviteIcon, RequestsIcon } from './icons';
import NewBranch, { BRANCH_FRAME, NewBranchEmpty, branchesOf } from './NewBranch';
import { useFamilyTreeStyle } from './familyTreeStyle';
import NewEveryone from './NewEveryone';
import NewByWord from './NewByWord';
import NewNotices from './NewNotices';
import NewUnplaced from './NewUnplaced';
import { NewFamilyState } from './NewFamilyState';
import { InlineActionsContext, useInlineActionsState } from './inlineActions';

export { NewFamilyState };

const TABS = [{ id: 'me', label: 'Branch' }, { id: 'members', label: 'Everyone' }];

const layout = {
  // 110 final review fix round 2: above the list after it, so a heading-row icon's long-press name
  // is not drawn under the list on native (zIndex orders siblings only; the header's is 10).
  content: { zIndex: 5 },
  tabsGap: { marginBottom: 9 },
  // 111 T007: the toolbar is at least 48 high (HeadingRow plain) with 8 before the list.
  headingGap: { marginBottom: 8 },
  body: { flex: 1 },
  // At least 12 below the last household so it clears the navigation.
  bodyContent: { paddingBottom: 16 },
};

// 111 T007: the Branch inset is BRANCH_FRAME.inset (12), or 16 on screens 600 or more wide.
// 111 T009: the tabs and toolbar sit at the Branch inset on both tabs, so they never move.
// 126 T006 (FR-004): Everyone's list takes the same inset (it was 10).
const WIDE_SCREEN = 600;
const WIDE_INSET = 16;
export const branchInset = (width) => (width >= WIDE_SCREEN ? WIDE_INSET : BRANCH_FRAME.inset);

/**
 * Branch: today's loading and failed states, then `NewBranch` (T014), the people placed by a word
 * (T016) and, on your own family, the unplaced card and the link-missing line. "No family recorded
 * yet." (inside `NewBranch`) appears only with nobody placed by a word, so it never competes.
 */
function BranchBody({ model }) {
  const look = useFamilyTreeStyle();
  const { branchData, isLoading, error, refresh } = model.tree;
  // 111 T009: the family's own states show as today, whatever the style.
  if (!branchData && isLoading) return <NewFamilyState text="Loading your family…" />;
  if (!branchData && error) return <NewFamilyState text="Couldn't load your family" onRetry={refresh} />;
  // No flash of another design: the Branch drawing (households and the groups below) waits for the pick.
  // Only today's "No family recorded yet." shows meanwhile; it does not wait for the pick.
  if (look === null) return <NewBranchEmpty model={model} />;
  const { unplacedData } = model.tree;
  const { onPlaceBox, onPlaceAccount, linkMissing } = model.extras;
  const { wordTarget, onWordClose } = model.menu;
  const hasHouseholds = branchesOf(model).length > 0;
  const hasByWord = (branchData?.byWord || []).length > 0;
  return (
    <>
      <NewBranch model={model} look={look} />
      <NewByWord model={model} look={look} above={hasHouseholds} />
      {model.who.isFamilyOf ? null : (
        <NewUnplaced
          people={unplacedData}
          viewerId={model.who.user?.id}
          onPlace={onPlaceBox}
          onPlaceAccount={onPlaceAccount}
          linkMissing={linkMissing}
          wordTarget={wordTarget}
          onWordClose={onWordClose}
          look={look}
          above={hasHouseholds || hasByWord}
        />
      )}
    </>
  );
}

/** 126 T006: Everyone reports its total ("N people") through `onTotal`, for the toolbar's note. */
function EveryoneBody({ model, onTotal }) {
  return <NewEveryone model={model} onTotal={onTotal} />;
}

/** The seam: which body each tab draws. */
const BODIES = { me: BranchBody, members: EveryoneBody };

function requestsLabel(count) {
  return count > 0 ? `Requests, ${count} waiting` : 'Requests';
}

export default function NewFamilyView({ model }) {
  const { who, tab, extras } = model;
  const activeId = tab.activeView === 'members' ? 'members' : 'me';
  const Body = BODIES[activeId];
  const waiting = extras.waitingCount > 0 ? extras.waitingCount : null;
  const inlineActions = useInlineActionsState(model);
  const { width } = useWindowDimensions();
  const inset = { paddingHorizontal: branchInset(width) };
  // 126 T006 (FR-003): on the Everyone tab the toolbar's note is the total count; Branch has none.
  const [everyoneTotal, setEveryoneTotal] = useState(null);
  const toolbarNote = activeId === 'members' ? everyoneTotal : null;

  const actions = [
    { label: 'Add a relative', platformTarget: true, iconSize: 20, renderIcon: (p) => <AddRelativeIcon {...p} />, onPress: extras.openAddRelative },
    { label: 'Invite family', platformTarget: true, iconSize: 20, renderIcon: (p) => <InviteIcon {...p} />, onPress: extras.openInvite },
    { label: requestsLabel(waiting), platformTarget: true, iconSize: 20, renderIcon: (p) => <RequestsIcon {...p} />, onPress: extras.openRequests, badge: waiting },
  ];

  return (
    <NewPage testID="new-family">
      <NewHeader title="Family" />
      <View style={[layout.content, inset]}>
        <View style={layout.tabsGap}>
          <UnderlineTabs large tabs={TABS} activeId={activeId} onChange={tab.setActiveView} />
        </View>
        {who.isFamilyOf ? (
          <ViewingBar
            ownerFirstName={who.familyOfFirstName}
            sharedAs={who.familyOfTree?.sharedAs}
            backLabel={who.backLabel}
            onBack={who.goBack}
            onHome={who.goHome}
          />
        ) : (
          <View style={layout.headingGap}>
            <HeadingRow plain largeTitle={activeId === 'members'} title="Your family" note={toolbarNote} actions={actions} />
          </View>
        )}
      </View>
      <ScrollView
        style={layout.body}
        contentContainerStyle={[layout.bodyContent, inset]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <NewNotices model={model} />
        {who.isFamilyOf && !who.familyOfTree && who.familyOfLoading ? (
          <NewFamilyState text={`Loading ${who.familyOfFirstName}'s family…`} />
        ) : null}
        {who.familyOfReady ? (
          <InlineActionsContext.Provider value={inlineActions}>
            <Body model={model} onTotal={setEveryoneTotal} />
          </InlineActionsContext.Provider>
        ) : null}
      </ScrollView>
    </NewPage>
  );
}
