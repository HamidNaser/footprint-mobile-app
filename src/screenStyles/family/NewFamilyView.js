/**
 * 088 T013: the New Family screen, drawn from `FamilyScreen`'s `model` (data-model.md) on the 084
 * frame: `NewPage`, `NewHeader` ("Family", calendar, bell, picture), `UnderlineTabs` (Branch `me`,
 * Everyone `members`), then the heading row "YOUR FAMILY" with three round icons on the viewer's
 * own family, or today's `ViewingBar` on someone else's. The body is chosen by tab.
 *
 * The Branch and Everyone bodies here are minimal stand-ins for `NewBranch` and `NewEveryone`
 * (T014, T015), which replace them at the `BODIES` seam below.
 */
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import { useFrameColours } from '../frame/useFrameColours';
import ViewingBar from '../../components/family/ViewingBar';
import { useEveryoneRows } from '../../hooks/useEveryoneRows';
import { AddRelativeIcon, InviteIcon, RequestsIcon } from './icons';

const TABS = [{ id: 'me', label: 'Branch' }, { id: 'members', label: 'Everyone' }];

const layout = {
  content: { paddingHorizontal: 10 },
  tabsGap: { marginBottom: 9 },
  headingGap: { marginBottom: 8 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 10, paddingBottom: 16 },
  state: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  stateText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  retry: { minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  retryText: { fontSize: 12.5, fontWeight: '600' },
  row: { paddingVertical: 6, fontSize: 13 },
};

/** A centred message, with "Try again" when `onRetry` is given. */
export function NewFamilyState({ text, onRetry, testID }) {
  const { panel } = useFrameColours();
  return (
    <View style={layout.state} testID={testID}>
      <Text style={[layout.stateText, { color: panel.text }]}>{text}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Try again"
          style={[layout.retry, { borderColor: panel.line, backgroundColor: panel.card[0] }]}
        >
          <Text style={[layout.retryText, { color: panel.text }]}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Stand-in for `NewBranch` (T014): today's loading and failed states, then the household heads. */
function BranchBody({ model }) {
  const { panel } = useFrameColours();
  const { branchData, isLoading, error, refresh, standInOwner } = model.tree;
  if (!branchData && isLoading) return <NewFamilyState text="Loading your family…" />;
  if (!branchData && error) return <NewFamilyState text="Couldn't load your family" onRetry={refresh} />;
  const fromTree = branchData?.branches || [];
  const heads = fromTree.length > 0 ? fromTree : standInOwner ? [standInOwner] : [];
  return heads.map((head) => (
    <Text key={head.id ?? head.name} style={[layout.row, { color: panel.text }]}>{head.name}</Text>
  ));
}

/** Stand-in for `NewEveryone` (T015): rows read only while Everyone shows, as Classic's. */
function OwnEveryoneBody({ model }) {
  const { panel } = useFrameColours();
  const { accessToken, treeVersion, everyoneReload } = model.everyone;
  const state = useEveryoneRows(accessToken, treeVersion, everyoneReload);
  if (state.status === 'loading') return <NewFamilyState text="Loading your family…" />;
  if (state.status === 'error') return <NewFamilyState text="Couldn't load your family" onRetry={state.retry} />;
  if (state.rows.length === 0) return <NewFamilyState text="No family yet" />;
  return state.rows.map((row) => (
    <Text key={row.key} style={[layout.row, { color: panel.text }]}>{row.name}</Text>
  ));
}

/** Someone else's family: that tree's people only, as Classic's `MembersView`. */
function TheirEveryoneBody({ model }) {
  const { panel } = useFrameColours();
  return (model.tree.peopleData?.people || []).map((p) => (
    <Text key={p.id} style={[layout.row, { color: panel.text }]}>{p.name}</Text>
  ));
}

function EveryoneBody({ model }) {
  return model.who.isFamilyOf ? <TheirEveryoneBody model={model} /> : <OwnEveryoneBody model={model} />;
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
