/**
 * 088 T013: the New Family screen, drawn from `FamilyScreen`'s `model` (data-model.md) on the 084
 * frame: `NewPage`, `NewHeader` ("Family", calendar, bell, picture), `UnderlineTabs` (Branch `me`,
 * Everyone `members`), then the heading row "YOUR FAMILY" with three round icons on the viewer's
 * own family, or today's `ViewingBar` on someone else's. The body is chosen by tab.
 *
 * Branch draws `NewBranch` (T014) and Everyone `NewEveryone` (T015) at the `BODIES` seam below.
 * The person actions under a row (T021) are held here, one at a time, and provided to both
 * bodies; they close when their row stops being drawn (a tab switch, a collapsed household).
 */
import React from 'react';
import { ScrollView, View } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import ViewingBar from '../../components/family/ViewingBar';
import { AddRelativeIcon, InviteIcon, RequestsIcon } from './icons';
import NewBranch from './NewBranch';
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
  content: { paddingHorizontal: 10, zIndex: 5 },
  tabsGap: { marginBottom: 9 },
  headingGap: { marginBottom: 8 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 10, paddingBottom: 16 },
};

/**
 * Branch: today's loading and failed states, then `NewBranch` (T014), the people placed by a word
 * (T016) and, on your own family, the unplaced card and the link-missing line. "No family recorded
 * yet." (inside `NewBranch`) appears only with nobody placed by a word, so it never competes.
 */
function BranchBody({ model }) {
  const { branchData, isLoading, error, refresh } = model.tree;
  if (!branchData && isLoading) return <NewFamilyState text="Loading your family…" />;
  if (!branchData && error) return <NewFamilyState text="Couldn't load your family" onRetry={refresh} />;
  const { unplacedData } = model.tree;
  const { onPlaceBox, onPlaceAccount, linkMissing } = model.extras;
  const { wordTarget, onWordClose } = model.menu;
  return (
    <>
      <NewBranch model={model} />
      <NewByWord model={model} />
      {model.who.isFamilyOf ? null : (
        <NewUnplaced
          people={unplacedData}
          viewerId={model.who.user?.id}
          onPlace={onPlaceBox}
          onPlaceAccount={onPlaceAccount}
          linkMissing={linkMissing}
          wordTarget={wordTarget}
          onWordClose={onWordClose}
        />
      )}
    </>
  );
}

function EveryoneBody({ model }) {
  return <NewEveryone model={model} />;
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

  const actions = [
    { label: 'Add a relative', renderIcon: (p) => <AddRelativeIcon {...p} />, onPress: extras.openAddRelative },
    { label: 'Invite family', renderIcon: (p) => <InviteIcon {...p} />, onPress: extras.openInvite },
    { label: requestsLabel(waiting), renderIcon: (p) => <RequestsIcon {...p} />, onPress: extras.openRequests, badge: waiting },
  ];

  return (
    <NewPage testID="new-family">
      <NewHeader title="Family" />
      <View style={layout.content}>
        <View style={layout.tabsGap}>
          <UnderlineTabs tabs={TABS} activeId={activeId} onChange={tab.setActiveView} />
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
            <HeadingRow title="YOUR FAMILY" actions={actions} />
          </View>
        )}
      </View>
      <ScrollView
        style={layout.body}
        contentContainerStyle={layout.bodyContent}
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
            <Body model={model} />
          </InlineActionsContext.Provider>
        ) : null}
      </ScrollView>
    </NewPage>
  );
}
