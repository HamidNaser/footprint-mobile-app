/**
 * 088 T013: the New Family screen, drawn from `FamilyScreen`'s `model` (data-model.md) on the 084
 * frame: `NewPage`, `NewHeader` ("Family", calendar, bell, picture), `UnderlineTabs` (Branch `me`,
 * Everyone `members`), then the heading row "YOUR FAMILY" with three round icons on the viewer's
 * own family, or today's `ViewingBar` on someone else's. The body is chosen by tab.
 *
 * Branch draws `NewBranch` (T014) and Everyone `NewEveryone` (T015) at the `BODIES` seam below.
 */
import React from 'react';
import { ScrollView, Text, View } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import { useFrameColours } from '../frame/useFrameColours';
import ViewingBar from '../../components/family/ViewingBar';
import { AddRelativeIcon, InviteIcon, RequestsIcon } from './icons';
import NewBranch from './NewBranch';
import NewEveryone from './NewEveryone';
import { NewFamilyState } from './NewFamilyState';

export { NewFamilyState };

const TABS = [{ id: 'me', label: 'Branch' }, { id: 'members', label: 'Everyone' }];

const layout = {
  content: { paddingHorizontal: 10 },
  tabsGap: { marginBottom: 9 },
  headingGap: { marginBottom: 8 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 10, paddingBottom: 16 },
  row: { paddingVertical: 6, fontSize: 13 },
};

/** Branch: today's loading and failed states, then `NewBranch` (T014). */
function BranchBody({ model }) {
  const { branchData, isLoading, error, refresh } = model.tree;
  if (!branchData && isLoading) return <NewFamilyState text="Loading your family…" />;
  if (!branchData && error) return <NewFamilyState text="Couldn't load your family" onRetry={refresh} />;
  return <NewBranch model={model} />;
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
  const { panel } = useFrameColours();
  const { who, tab, extras } = model;
  const activeId = tab.activeView === 'members' ? 'members' : 'me';
  const Body = BODIES[activeId];
  const waiting = extras.waitingCount > 0 ? extras.waitingCount : null;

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
      <ScrollView style={layout.body} contentContainerStyle={layout.bodyContent} showsVerticalScrollIndicator={false}>
        {who.isFamilyOf && !who.familyOfTree && who.familyOfLoading ? (
          <NewFamilyState text={`Loading ${who.familyOfFirstName}'s family…`} />
        ) : null}
        {who.familyOfReady ? <Body model={model} /> : null}
        {who.familyNoticeText ? (
          <Text style={[layout.row, { color: panel.text }]}>{who.familyNoticeText}</Text>
        ) : null}
      </ScrollView>
    </NewPage>
  );
}
