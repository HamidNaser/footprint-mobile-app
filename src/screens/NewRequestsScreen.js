/**
 * 088 T011: Requests in the New look, shared by New Family and New Friends (route param `{ returnTab }`).
 * Three underline tabs (Waiting for you, Sent by you, Declined), not filtered by kind. Every list, count, request
 * and empty / failed / retry state is today's RequestsScreen's, read from `useRequestsLists`; only the look,
 * the tab names and the per-tab intro lines are New. "Answer" opens PlaceMemory; "Open" opens the memory in the
 * Journal and Back there returns to `returnTab`. The tab is local state. No sheet, no FamilyViewProvider.
 */
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { useRequestsLists } from '../hooks/useRequestsLists';
import { memoryAnswerParams } from '../utils/memoryAnswerParams';
import { InlineFailed } from '../components/newLook/inlineKit';
import { NewBackHeader } from '../components/newLook/NewBackHeader';
import { NewRequestCard } from '../components/newLook/NewRequestCard';
import { NewSentRow } from '../components/newLook/NewSentRow';
import { NewMemoryQuestionCard } from '../components/newLook/NewMemoryQuestionCard';
import { NewSuggestionCard } from '../components/newLook/NewSuggestionCard';
import { NewPage } from '../screenStyles/frame/NewPage';
import { UnderlineTabs } from '../screenStyles/frame/UnderlineTabs';
import { HeadingRow } from '../screenStyles/frame/HeadingRow';
import { useFrameColours } from '../screenStyles/frame/useFrameColours';
import {
  ACCEPT_BUTTON, DECLINED_EMAIL_LINE, NOTHING_DECLINED_TEXT, NOTHING_SENT_TEXT, NOTHING_WAITING_TEXT,
  REMOVE_BUTTON, REQUESTS_LOAD_FAILED_TEXT, REQUESTS_TITLE, RETRY_BUTTON, declinedLine, willBeAskedToAgree,
} from '../components/requests/requestsWording';

const TAB_WAITING = 'waiting';
const TAB_SENT = 'sent';
const TAB_DECLINED = 'declined';

const INTRO = {
  [TAB_WAITING]: 'People who asked you. Only you see this. Nobody is told if you decline.',
  [TAB_SENT]: 'Waiting for an answer. Email addresses are not kept.',
  [TAB_DECLINED]: "Requests you said no to. The person wasn't told. You can still accept.",
};
const QUESTIONS_HEADING = 'Questions for you';

const withCount = (label, count) => (count === null ? label : `${label} (${Number.isFinite(count) ? count : 0})`);

export default function NewRequestsScreen({ navigation, route }) {
  const { panel } = useFrameColours();
  const { accessToken, user } = useAuth();
  const returnTab = route?.params?.returnTab;
  const [tab, setTab] = useState(TAB_WAITING);
  const L = useRequestsLists(accessToken, user);
  const {
    items, failed, load, sent, sentFailed, loadSent, sentNotice, setSentNotice, declined, declinedFailed, loadDeclined,
    busyId, failedId, wordRequiredId, agreeNotes, hub, sentMemory, suggestions, suggestionsToAnswer, suggestionsSent,
    suggestionBusy, suggestionNotes, cards, counts, answer, answerSuggestion, doWithdraw, doSendAgain, doAcceptLater,
    doRemove, blockProps, setItems, setDeclined,
  } = L;

  const goAnswer = useCallback(
    (item) => navigation.navigate('PlaceMemory', memoryAnswerParams(item)),
    [navigation],
  );
  // Fails closed: no `answerEntryId` is never opened, never guessed.
  const openAnsweredMemory = useCallback((item) => {
    if (!item?.answerEntryId) return;
    navigation.navigate('Journal', {
      openMemory: { entryId: item.answerEntryId, returnTo: returnTab, requestedAt: Date.now() },
    });
  }, [navigation, returnTab]);

  const tabs = [
    { id: TAB_WAITING, label: withCount('Waiting for you', counts.forYou) },
    { id: TAB_SENT, label: withCount('Sent by you', counts.sent) },
    { id: TAB_DECLINED, label: withCount('Declined', counts.declined) },
  ];

  const note = (children, props = {}) => (
    <Text style={{ fontSize: 11, color: panel.text, opacity: 0.75, marginBottom: 8 }} {...props}>{children}</Text>
  );
  const renderFailed = (retry, testID = 'requests-retry', key) => (
    <View key={key} style={{ alignItems: 'center', marginVertical: 20 }}>
      <Text style={{ fontSize: 12.5, color: panel.text, opacity: 0.75 }}>{REQUESTS_LOAD_FAILED_TEXT}</Text>
      <Pressable
        onPress={retry}
        accessibilityRole="button"
        testID={testID}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}
      >
        <Text style={{ fontSize: 13, fontWeight: '600', color: panel.text }}>{RETRY_BUTTON}</Text>
      </Pressable>
    </View>
  );
  const empty = (text) => (
    <Text style={{ fontSize: 13, color: panel.text, opacity: 0.75, textAlign: 'center', marginVertical: 24 }}>{text}</Text>
  );
  // The "Questions for you" heading stands above the Hub's memory questions, never above nothing.
  const questionsHeading = (key) => <HeadingRow key={key} title={QUESTIONS_HEADING} />;

  const hubWaitingSection = () => (hub.status === 'failed'
    ? [renderFailed(hub.refresh, 'requests-hub-retry', 'hub-failed')]
    : hub.pending.length === 0 ? [] : [
      questionsHeading('hub-heading'),
      ...hub.pending.map((item) => (
        <NewMemoryQuestionCard
          key={`hub-${item.id}`}
          item={item}
          busy={hub.busyId === item.id}
          failed={hub.failedId === item.id}
          onAnswer={goAnswer}
          onNotNow={() => hub.sayNotNow(item)}
        />
      )),
    ]);
  const hubDeclinedSection = () => (hub.status === 'failed'
    ? [renderFailed(hub.refresh, 'requests-hub-retry', 'hub-declined-failed')]
    : hub.notNow.map((item) => (
      <NewMemoryQuestionCard
        key={`hub-${item.id}`}
        item={item}
        variant="notNow"
        busy={hub.busyId === item.id}
        failed={hub.failedId === item.id}
        onAnswer={goAnswer}
      />
    )));
  const sentMemorySection = () => (sentMemory.status === 'failed'
    ? [renderFailed(sentMemory.refresh, 'requests-sent-memory-retry', 'sent-memory-failed')]
    : sentMemory.items.map((item) => (
      <NewSentRow key={`mem-${item.id}`} kind="memory" item={item} onOpen={openAnsweredMemory} />
    )));
  const suggestionsWaitingSection = () => (suggestions.status === 'failed'
    ? [renderFailed(suggestions.refresh, 'requests-suggestions-retry', 'suggestions-failed')]
    : suggestionsToAnswer.map((item) => (
      <NewSuggestionCard
        key={`sug-${item.id}`}
        item={item}
        busy={suggestionBusy === item.id}
        message={suggestionNotes[item.id]}
        onAccept={() => answerSuggestion(item, true)}
        onDecline={() => answerSuggestion(item, false)}
      />
    )));
  const suggestionsSentSection = () => (suggestions.status === 'failed'
    ? [renderFailed(suggestions.refresh, 'requests-suggestions-retry', 'suggestions-sent-failed')]
    : suggestionsSent.map((item) => <NewSentRow key={`sug-${item.id}`} kind="suggestion" item={item} />));

  const renderSent = () => {
    const memSection = [...sentMemorySection(), ...suggestionsSentSection()];
    if (sentFailed) return [renderFailed(loadSent, 'requests-retry', 'users-sent-failed'), ...memSection];
    if (sent === null) return memSection.length ? memSection : null;
    if (sent.length === 0 && memSection.length === 0) return empty(NOTHING_SENT_TEXT);
    return [
      ...sent.map((item) => (
        <NewSentRow
          key={item.id}
          kind="request"
          item={item}
          busy={busyId === item.id}
          failed={failedId === item.id}
          onWithdraw={doWithdraw}
          onSendAgain={doSendAgain}
        />
      )),
      ...memSection,
    ];
  };

  const renderDeclined = () => {
    if (declinedFailed) return [renderFailed(loadDeclined, 'requests-retry', 'users-declined-failed'), ...hubDeclinedSection()];
    if (declined === null) {
      const hubSection = hubDeclinedSection();
      return (hub.status === 'failed' || hub.notNow.length > 0) ? hubSection : null;
    }
    if (declined.length === 0 && hub.status !== 'failed' && hub.notNow.length === 0) return empty(NOTHING_DECLINED_TEXT);
    return [
      ...declined.map((item) => (
        <NewRequestCard
          key={item.id}
          item={item}
          subtitle={declinedLine(item)}
          confirmLabel={ACCEPT_BUTTON}
          declineLabel={REMOVE_BUTTON}
          busy={busyId === item.id}
          failed={failedId === item.id}
          onConfirm={(body) => doAcceptLater(item, body)}
          onDecline={() => doRemove(item)}
          {...blockProps(item, setDeclined)}
        />
      )),
      ...hubDeclinedSection(),
    ];
  };

  const renderWaiting = () => {
    if (failed) return [renderFailed(load, 'requests-retry', 'users-failed'), ...hubWaitingSection(), ...suggestionsWaitingSection()];
    const rest = [...hubWaitingSection(), ...suggestionsWaitingSection()];
    if (items === null) {
      return (hub.status === 'failed' || hub.pending.length > 0 || suggestions.status === 'failed' || suggestionsToAnswer.length > 0) ? rest : null;
    }
    const notes = agreeNotes.map((n) => (
      <View key={n.id}>{note(willBeAskedToAgree(n.name), { testID: `request-agree-${n.id}` })}</View>
    ));
    if (cards.length === 0 && rest.length === 0) {
      return <>{notes}{empty(NOTHING_WAITING_TEXT)}</>;
    }
    return [
      ...notes,
      ...cards.map((item) => (
        <NewRequestCard
          key={item.id}
          item={item}
          busy={busyId === item.id}
          failed={failedId === item.id}
          onConfirm={(body) => answer(item, body)}
          onDecline={() => answer(item, { accept: false })}
          onWithdraw={() => answer(item, null)}
          wordRequired={wordRequiredId === item.id}
          {...(item.type === 'counter_question' ? {} : blockProps(item, setItems))}
        />
      )),
      ...rest,
    ];
  };

  return (
    <NewPage testID="new-requests-screen">
      <NewBackHeader title={REQUESTS_TITLE} onBack={() => navigation.goBack()} />
      <UnderlineTabs
        tabs={tabs}
        activeId={tab}
        onChange={(id) => { setSentNotice(null); setTab(id); }}
      />
      <ScrollView contentContainerStyle={{ padding: 10 }} automaticallyAdjustKeyboardInsets>
        {note(INTRO[tab], { testID: 'requests-intro' })}
        {tab === TAB_WAITING && renderWaiting()}
        {tab === TAB_SENT && sentNotice && (
          <InlineFailed testID="sent-notice">{sentNotice}</InlineFailed>
        )}
        {tab === TAB_SENT && renderSent()}
        {tab === TAB_DECLINED && (
          <>
            {note(DECLINED_EMAIL_LINE)}
            {renderDeclined()}
          </>
        )}
      </ScrollView>
    </NewPage>
  );
}
