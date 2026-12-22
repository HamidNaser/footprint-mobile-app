/**
 * RequestsScreen (039 T024, FR-027; 053 T010/T011 fix, R9) -- Requests: For you · Sent ·
 * Declined.
 *
 * "For you" lists every waiting request (`GET requests/waiting`) as a RequestCard, answerable in
 * place, and -- since 053 -- the Hub's own pending memory-request questions as a
 * `MemoryQuestionCard` beside them, under the same combined "For you (n)" count. Other waiting
 * item types get their cards in later tasks; until then they are not shown.
 * Sent (T028) shows what the caller sent -- an ID, "Invitation" or "Request", never a name or address --
 * with Withdraw, and -- since 053 T011 fix -- the caller's own sent Hub questions as "Waiting for
 * <name>" / "<name> answered" with Open on an answered one (contracts/screens.md's "Sender's
 * view" row). Declined shows what the caller declined, with Accept and Remove and the 37-day
 * line, and the Hub's own put-off questions (status `declined`, the viewer's own view) labelled
 * **Not now** (contracts/screens.md) rather than the connection-request "declined" wording.
 * Fails closed: a list that cannot be read says so, and is never shown as an empty list -- each
 * of the Users-side lists and each Hub-side list (`GET memory-requests?type=received|sent`) is
 * read independently (R9), so one failing never blanks another.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import {
  getWaiting, respondFamily, respondFriend, getSent, getDeclined, withdraw, withdrawInvitation, acceptLater, remove, block, changeMyWord, letGo, sendAgain, confirmClaim, rejectClaim, confirmProposal, declineProposal,
} from '../services/RequestsService';
import { shareInvitation, senderNameOf } from '../components/requests/invitationShare';
import RequestCard from '../components/requests/RequestCard';
import MemoryQuestionCard from '../components/requests/MemoryQuestionCard';
import BoxSuggestionCard from '../components/requests/BoxSuggestionCard';
import { acceptSuggestion, declineSuggestion } from '../services/FamilyService';
import { useBoxSuggestions } from '../hooks/useBoxSuggestions';
import { useMemoryQuestionsSummary } from '../hooks/useMemoryQuestionsSummary';
import { useSentMemoryQuestions } from '../hooks/useSentMemoryQuestions';
import { clearFamilyTreeCache } from '../hooks/useFamilyTree';
import { checkInvitation } from '../components/requests/blockRules';
import { memoryAnswerParams } from '../utils/memoryAnswerParams';
import {
  ACCEPT_BUTTON,
  BACK_LABEL,
  DECLINED_EMAIL_LINE,
  NOTHING_DECLINED_TEXT,
  NOTHING_SENT_TEXT,
  NOTHING_WAITING_TEXT,
  OPEN_BUTTON,
  REQUESTS_LOAD_FAILED_TEXT,
  REQUESTS_PRIVACY_LINE,
  REMOVE_BUTTON,
  SEND_AGAIN_BUTTON,
  REQUESTS_TITLE,
  REQUEST_ACTION_FAILED_TEXT,
  RETRY_BUTTON,
  SEGMENT_DECLINED,
  SEGMENT_SENT,
  SENT_NOT_FOR_THEM_TEXT,
  WITHDRAW_BUTTON,
  declinedLine,
  segmentDeclined,
  segmentForYou,
  segmentSent,
  sentLine,
  sentMemoryLine,
  sentSuggestionLine,
  suggestionErrorText,
  sentTitle,
  INVITATION_ALREADY_OPENED_TEXT,
  willBeAskedToAgree,
} from '../components/requests/requestsWording';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const isCarded = (item) => !item.type || item.type === 'request' || item.type === 'counter_question' || item.type === 'word_change' || item.type === 'claim';

export default function RequestsScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken, user } = useAuth();
  const [tab, setTab] = useState('forYou');
  const [items, setItems] = useState(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const [blockFailedId, setBlockFailedId] = useState(null);
  const [wordRequiredId, setWordRequiredId] = useState(null); // a word change whose answer needs my own word (T056)
  const [agreeNotes, setAgreeNotes] = useState([]); // answered, now waiting on the sender (FR-013)
  const [sent, setSent] = useState(null); // null = not loaded
  const [sentFailed, setSentFailed] = useState(false);
  const [sentNotice, setSentNotice] = useState(null); // why a Send again did nothing
  const [declined, setDeclined] = useState(null);
  const [declinedFailed, setDeclinedFailed] = useState(false);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  // The Hub's own memory-request questions (053, R9) -- read, and failing, independently of the
  // Users lists above: pending joins "For you", the viewer's own put-off ones join "Declined".
  const hub = useMemoryQuestionsSummary(accessToken);

  // The asker's own sent Hub questions (053 T011 fix, US2 5, R9) -- read on its own, independent
  // of both `hub` above (the recipient side) and the Users-side `sent` list below.
  const sentMemory = useSentMemoryQuestions(accessToken);

  // 072 T027 (R10): suggested corrections to a hand-added box -- to answer as the adder, and the ones I sent.
  const suggestions = useBoxSuggestions(accessToken);
  const [suggestionBusy, setSuggestionBusy] = useState(null);
  const [suggestionNotes, setSuggestionNotes] = useState({}); // id -> plain sentence for a failed answer
  const answerSuggestion = useCallback(async (item, accept) => {
    if (suggestionBusy) return;
    setSuggestionBusy(item.id);
    setSuggestionNotes((prev) => ({ ...prev, [item.id]: null }));
    try {
      await (accept ? acceptSuggestion : declineSuggestion)(accessToken, item.id);
      if (mounted.current) suggestions.refresh();
    } catch (err) {
      if (!mounted.current) return;
      setSuggestionNotes((prev) => ({ ...prev, [item.id]: suggestionErrorText(err) }));
      // Answered elsewhere, or the box is gone: what is listed is out of date.
      if (err?.status === 404 || (err?.status === 409 && err.reason !== 'no_longer_fits')) suggestions.refresh();
    } finally {
      if (mounted.current) setSuggestionBusy(null);
    }
  }, [accessToken, suggestionBusy, suggestions]);

  // Answer (053 T011): this screen already has its own `navigation`, so it opens PlaceMemory
  // itself rather than waiting on a caller-supplied prop -- nothing registers this screen with
  // one (AppNavigator mounts it as a plain route component), which is exactly why Answer did
  // nothing here before this task.
  const goAnswer = useCallback(
    (item) => navigation.navigate('PlaceMemory', memoryAnswerParams(item)),
    [navigation],
  );

  // Open on an answered sent question (053 T011 fix, US2 5): the phone's own cross-feature
  // "open a memory by server id" route (contracts/journal-open.md), the same one Timeline's own
  // "Open in Journal" uses -- the Journal opens the local copy if there is one, else the
  // server's own copy to read. Fails closed: `answerEntryId` is null when the asker may not see
  // it (contracts/api.md), which the Hub already keeps out of `fulfilled` for its own caller --
  // but a missing id here is simply not opened, never a guess.
  const openAnsweredMemory = useCallback((item) => {
    if (!item?.answerEntryId) return;
    navigation.navigate('Journal', {
      openMemory: { entryId: item.answerEntryId, returnTo: 'Requests', requestedAt: Date.now() },
    });
  }, [navigation]);

  const load = useCallback(async () => {
    setAgreeNotes([]);
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const list = await getWaiting(accessToken);
      if (mounted.current && mine === ticket.current) { setItems(list); setFailed(false); }
    } catch {
      if (mounted.current && mine === ticket.current) { setItems(null); setFailed(true); }
    }
  }, [accessToken]);

  const loadSent = useCallback(async () => {
    try {
      const list = await getSent(accessToken);
      if (mounted.current) { setSent(list); setSentFailed(false); }
    } catch {
      if (mounted.current) { setSent(null); setSentFailed(true); }
    }
  }, [accessToken]);

  const loadDeclined = useCallback(async () => {
    try {
      const list = await getDeclined(accessToken);
      if (mounted.current) { setDeclined(list); setDeclinedFailed(false); }
    } catch {
      if (mounted.current) { setDeclined(null); setDeclinedFailed(true); }
    }
  }, [accessToken]);

  useEffect(() => { load(); loadSent(); loadDeclined(); }, [load, loadSent, loadDeclined]);

  // One action on a Sent or Declined row: the row leaves on success (or when it is already gone: 404).
  const act = useCallback(async (item, run, setList, reload) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    const leave = () => setList((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    try {
      await run();
      if (mounted.current) leave();
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) { leave(); reload(); } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [busyId]);

  const doWithdraw = (item) => act(
    item,
    () => (item.type === 'invitation' ? withdrawInvitation(item.id, accessToken) : withdraw(item.id, accessToken)),
    setSent,
    loadSent,
  );
  // Send again (T053, FR-006b): a new link on the same entry, then the share list. The entry stays; the old link stops.
  const doSendAgain = async (item) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    setSentNotice(null);
    try {
      const link = await sendAgain(item.id, accessToken);
      if (mounted.current) {
        setBusyId(null);
        loadSent();
      }
      try { await shareInvitation(senderNameOf(user), link?.url); } catch { /* share list dismissed */ }
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) {
        setSentNotice(INVITATION_ALREADY_OPENED_TEXT);
        setSent((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
        loadSent();
      } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  };
  const doAcceptLater = (item, body) => {
    const { accept: _accept, ...word } = body || {};
    return act(item, () => acceptLater(item.id, word, accessToken), setDeclined, loadDeclined);
  };
  // Block (T034): the sender is blocked, and the card leaves the list it was in.
  const doBlock = useCallback(async (item, setList) => {
    if (busyId) return;
    setBusyId(item.id);
    setBlockFailedId(null);
    try {
      await block(item.from?.userId, accessToken);
      await clearFamilyTreeCache(); // 048 FR-017
      if (mounted.current) setList((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    } catch {
      if (mounted.current) setBlockFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId]);
  const blockProps = (item, setList) => ({
    onBlock: () => doBlock(item, setList),
    blockFailed: blockFailedId === item.id,
    checkInvitation: () => checkInvitation(accessToken),
  });
  const doRemove = (item) => act(item, () => remove(item.id, accessToken), setDeclined, loadDeclined);

  const answer = useCallback(async (item, body) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    const leave = () => setItems((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    try {
      let result;
      if (item.type === 'claim') {
        // Yes, that's them (body) or Not them (accept: false) (T065). A rejected person is never told.
        result = body?.accept === false ? await rejectClaim(item.id, accessToken) : await confirmClaim(item.id, body, accessToken);
      } else if (item.type === 'word_change') {
        // Confirm (a body, my own word once it was asked for) or Decline (accept: false): the other person's proposal (T056). item.id is the link.
        result = body?.accept === false ? await declineProposal(item.id, accessToken) : await confirmProposal(item.id, body, accessToken);
      } else if (item.type === 'counter_question') {
        // Change my word (body is the word) or Withdraw request (no body): the sender's two answers (T044).
        result = body ? await changeMyWord(item.id, body, accessToken) : await letGo(item.id, accessToken);
      } else {
        result = await (item.kind === 'family' ? respondFamily : respondFriend)(item.id, body, accessToken);
      }
      if (mounted.current) {
        if (result?.status === 'awaiting_sender') setAgreeNotes((prev) => [...prev, { id: item.id, name: item.from?.name }]);
        leave();
      }
    } catch (err) {
      if (!mounted.current) return;
      if (item.type === 'word_change' && err?.status === 400 && err?.code === 'word_required') setWordRequiredId(item.id);
      else if (err?.status === 404) { leave(); load(); } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId, load]);

  const cards = (items || []).filter(isCarded);

  // 053 R9: each tab's count folds in the Hub's own count, only once the Hub itself is readable
  // -- `hub.pendingCount`/`hub.notNow.length` are 0 while it is still loading or has failed.
  // 053 T011 fix (R9): the Sent segment folds in the asker's own sent Hub questions only once
  // that source itself is readable -- `sentMemory.items.length` is 0 while it is still loading
  // or has failed, the same "only once ready" rule "For you"/"Declined" already follow above.
  const suggestionsToAnswer = suggestions.toAnswer;
  const suggestionsSent = suggestions.sent;
  const sentMemoryCount = sentMemory.status === 'ready' ? sentMemory.items.length : 0;
  const segments = [
    ['forYou', segmentForYou(cards.length + hub.pendingCount + suggestionsToAnswer.length)],
    ['sent', sent ? segmentSent(sent.length + sentMemoryCount + suggestionsSent.length) : SEGMENT_SENT],
    ['declined', declined ? segmentDeclined(declined.length + hub.notNow.length) : SEGMENT_DECLINED],
  ];

  const renderFailed = (retry, testID = 'requests-retry', key) => (
    <View key={key} style={styles.center}>
      <Text style={styles.muted}>{REQUESTS_LOAD_FAILED_TEXT}</Text>
      <TouchableOpacity onPress={retry} accessibilityRole="button" testID={testID}>
        <Text style={styles.link}>{RETRY_BUTTON}</Text>
      </TouchableOpacity>
    </View>
  );

  // The Hub's pending questions, for "For you": its own failure (Try again) never blocks the
  // Users list above, and the reverse (R9). Always an array, so callers can spread it in.
  const hubForYouSection = () => (hub.status === 'failed'
    ? [renderFailed(hub.refresh, 'requests-hub-retry', 'hub-failed')]
    : hub.pending.map((item) => (
      <MemoryQuestionCard
        key={`hub-${item.id}`}
        item={item}
        busy={hub.busyId === item.id}
        failed={hub.failedId === item.id}
        onAnswer={goAnswer}
        onNotNow={() => hub.sayNotNow(item)}
      />
    )));

  // The viewer's own put-off Hub questions, for "Declined" -- labelled Not now
  // (contracts/screens.md), never the connection-request "declined" wording.
  const hubDeclinedSection = () => (hub.status === 'failed'
    ? [renderFailed(hub.refresh, 'requests-hub-retry', 'hub-declined-failed')]
    : hub.notNow.map((item) => (
      <MemoryQuestionCard
        key={`hub-${item.id}`}
        item={item}
        variant="notNow"
        busy={hub.busyId === item.id}
        failed={hub.failedId === item.id}
        onAnswer={goAnswer}
      />
    )));

  // The asker's own sent Hub questions, for Sent (053 T011 fix, US2 5, R9): its own failure
  // (Try again) never blocks the Users-side Sent list above, and the reverse. "Waiting for
  // <name>" has no action; "<name> answered" offers Open (`sentMemoryLine`, requestsWording.js).
  const sentMemorySection = () => (sentMemory.status === 'failed'
    ? [renderFailed(sentMemory.refresh, 'requests-sent-memory-retry', 'sent-memory-failed')]
    : sentMemory.items.map((item) => (
      <View key={`mem-${item.id}`} style={styles.sentRow} testID={`sent-memory-row-${item.id}`}>
        <Text style={styles.sentTitle}>{sentMemoryLine(item)}</Text>
        {item.status === 'fulfilled' && !!item.answerEntryId && (
          <TouchableOpacity
            style={styles.sentButton}
            onPress={() => openAnsweredMemory(item)}
            accessibilityRole="button"
            testID={`sent-memory-open-${item.id}`}
          >
            <Text style={styles.sentButtonText}>{OPEN_BUTTON}</Text>
          </TouchableOpacity>
        )}
      </View>
    )));

  // 072 T027: suggested corrections. Its own failure (Try again) never blocks the lists beside it.
  const suggestionsForYouSection = () => (suggestions.status === 'failed'
    ? [renderFailed(suggestions.refresh, 'requests-suggestions-retry', 'suggestions-failed')]
    : suggestionsToAnswer.map((item) => (
      <BoxSuggestionCard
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
    : suggestionsSent.map((item) => (
      <View key={`sug-${item.id}`} style={styles.sentRow} testID={`sent-suggestion-row-${item.id}`}>
        <Text style={styles.sentTitle}>{sentSuggestionLine(item)}</Text>
      </View>
    )));

  const renderSent = () => {
    const memSection = [...sentMemorySection(), ...suggestionsSentSection()];
    if (sentFailed) return [renderFailed(loadSent, 'requests-retry', 'users-sent-failed'), ...memSection];
    if (sent === null) return memSection.length ? memSection : null;
    if (sent.length === 0 && memSection.length === 0) {
      return <Text style={styles.empty}>{NOTHING_SENT_TEXT}</Text>;
    }
    return [
      ...sent.map((item) => (
        <View key={item.id} style={styles.sentRow} testID={`sent-row-${item.id}`}>
          <Text style={styles.sentTitle}>{sentTitle(item)}</Text>
          <Text style={styles.sentLine}>{sentLine(item)}</Text>
          {item.notForThem === true && <Text style={styles.sentLine}>{SENT_NOT_FOR_THEM_TEXT}</Text>}
          {failedId === item.id && <Text style={styles.failed} testID={`sent-failed-${item.id}`}>{REQUEST_ACTION_FAILED_TEXT}</Text>}
          {item.type === 'invitation' && (
            <TouchableOpacity
              style={[styles.sentButton, busyId === item.id && styles.sentButtonDisabled]}
              onPress={() => doSendAgain(item)}
              disabled={busyId === item.id}
              accessibilityRole="button"
              testID={`sent-send-again-${item.id}`}
            >
              <Text style={styles.sentButtonText}>{SEND_AGAIN_BUTTON}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.sentButton, busyId === item.id && styles.sentButtonDisabled]}
            onPress={() => doWithdraw(item)}
            disabled={busyId === item.id}
            accessibilityRole="button"
            testID={`sent-withdraw-${item.id}`}
          >
            <Text style={styles.sentButtonText}>{WITHDRAW_BUTTON}</Text>
          </TouchableOpacity>
        </View>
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
    if (declined.length === 0 && hub.status !== 'failed' && hub.notNow.length === 0) {
      return <Text style={styles.empty}>{NOTHING_DECLINED_TEXT}</Text>;
    }
    return [
      ...declined.map((item) => (
        <RequestCard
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

  const renderForYou = () => {
    if (failed) return [renderFailed(load, 'requests-retry', 'users-failed'), ...hubForYouSection(), ...suggestionsForYouSection()];
    if (items === null) {
      const hubSection = [...hubForYouSection(), ...suggestionsForYouSection()];
      return (hub.status === 'failed' || hub.pending.length > 0 || suggestions.status === 'failed' || suggestionsToAnswer.length > 0) ? hubSection : null;
    }
    const notes = agreeNotes.map((n) => (
      <Text key={n.id} style={styles.muted} testID={`request-agree-${n.id}`}>{willBeAskedToAgree(n.name)}</Text>
    ));
    if (cards.length === 0 && hub.status !== 'failed' && hub.pending.length === 0 && suggestions.status !== 'failed' && suggestionsToAnswer.length === 0) {
      return <>{notes}<Text style={styles.empty}>{NOTHING_WAITING_TEXT}</Text></>;
    }
    return [
      ...notes,
      ...cards.map((item) => (
        <RequestCard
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
      ...hubForYouSection(),
      ...suggestionsForYouSection(),
    ];
  };

  return (
    <SafeAreaView style={styles.container} testID="requests-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={BACK_LABEL} testID="requests-back">
          <Ionicons name="chevron-back" size={26} color={palette.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title}>{REQUESTS_TITLE}</Text>
      </View>
      <View style={styles.segments}>
        {segments.map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.segment, tab === key && styles.segmentActive]}
            onPress={() => { setSentNotice(null); setTab(key); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            testID={`requests-tab-${key === 'forYou' ? 'for-you' : key}`}
          >
            <Text style={[styles.segmentText, tab === key && styles.segmentTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>{REQUESTS_PRIVACY_LINE}</Text>
        {tab === 'forYou' && renderForYou()}
        {tab === 'sent' && sentNotice && <Text style={styles.failed} testID="sent-notice">{sentNotice}</Text>}
        {tab === 'sent' && renderSent()}
        {tab === 'declined' && (
          <>
            <Text style={styles.muted}>{DECLINED_EMAIL_LINE}</Text>
            {renderDeclined()}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.pageSoft },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: '700', color: p.textInk, marginLeft: 4 },
  segments: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: p.fillTab, borderRadius: 10, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
  segmentActive: { backgroundColor: p.segmentActive },
  segmentText: { fontSize: 14, color: p.textSlateMuted, fontWeight: '500' },
  segmentTextActive: { color: p.textInk, fontWeight: '700' },
  body: { padding: 16 },
  muted: { fontSize: 13, color: p.textSlateMuted, marginBottom: 12 },
  empty: { fontSize: 15, color: p.textSlateMuted, textAlign: 'center', marginVertical: 24 },
  center: { alignItems: 'center', marginVertical: 24 },
  sentRow: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.card },
  sentTitle: { fontSize: 16, fontWeight: '600', color: p.textInk },
  sentLine: { fontSize: 14, color: p.textSlateMuted, marginTop: 2 },
  sentButton: { alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel, marginTop: 12 },
  sentButtonDisabled: { backgroundColor: p.fillDisabledSlate },
  sentButtonText: { fontSize: 15, fontWeight: '600', color: p.textSlateMuted },
  failed: { fontSize: 13, color: p.dangerStrong, marginTop: 8 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8 },
}));
