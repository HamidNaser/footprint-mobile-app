/**
 * SuggestionsView -- Home's Suggestions tab on the phone (037 FR-027): people who may be family
 * or a friend, with Maybe later beside them (FR-018).
 *
 * Top to bottom: Waiting for you (039); Suggestions | Maybe later; a line saying what the list is; the cards. Each list
 * is asked for when it is opened, and only then (FR-028: pull-only).
 *
 * - **Not now** takes the card off the main list at once and tells the server; the card is in
 *   Maybe later the next time that list is opened (and at once, if it is already loaded).
 * - **No** takes the card off whichever list it is on, at once (FR-017).
 * - An answer the server did not take puts the card back where it was and says so -- never a
 *   silent loss.
 * - **Yes** opens the send-request sheet for that person.
 *   Backing out of the sheet sends nothing and leaves the card where it was. **Send** posts the
 *   request; a 201 -- or a final answer (409 `link_exists`, 409 `already_answered`, 404
 *   `not_suggestable`, FR-020: a retry could never succeed) -- takes the card off both lists. Any other failure keeps the card and the sheet and says so.
 * - **Fails closed:** a list that cannot be read is a failure with Try again, never an empty list.
 * - **Waiting for you** (039) sits at the very top, above the switch, on both lists and while they load
 *   (prototype home-suggestions), with `onSeeAll` opening Requests.
 * - **Off:** a server with the setting off (`{ off: true }`) shows `offContent` -- Home passes its
 *   coming-soon note -- below Waiting for you and the confirmed notes, which stay.
 * - **Nobody:** the empty line and the invitation to add a missing detail, which opens
 *   `onAddDetail` when given (FR-029: invited, never required).
 *
 * Every line comes from `suggestionsWording.js`.
 *
 * **`colours`** (086 T021, FR-041, research R9; optional): the New frame's panel set, i.e.
 * `useFrameColours().panel` -- keys used: `card` ([top, bottom] gradient), `line`, `strong`,
 * `text`, `selected`. Given, it reaches the cards (here and in Maybe later), the switch, the
 * failure and empty boxes, Waiting for you and the invite buttons: 1px line edges over the card
 * gradient, pills of 12px words with 16px corners, and the chosen switch and **Yes** `strong` with
 * white (`palette.onPrimary`). The bottom sheets never take it: they keep today's look. Absent:
 * today's rendering exactly.
 * With `colours` the switch also reads "Suggestions N" / "Maybe later N" (FR-023; word alone for 0
 * or unknown), Maybe later is read once on mount for its count, and the intro line sits above the
 * switch (prototype phone-homes).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getSuggestions, later, dismiss, accept } from '../../services/SuggestionsService';
import WaitingForYou from '../requests/WaitingForYou';
import SuggestionCard from './SuggestionCard';
import MaybeLaterList from './MaybeLaterList';
import SendRequestSheet from './SendRequestSheet';
import AddSomeoneSheet, { InviteButton } from '../requests/AddSomeoneSheet';
import InviteLinkSheet from '../requests/InviteLinkSheet';
import { TOO_MANY_WAITING_TEXT } from '../requests/requestsWording';
import {
  MAYBE_LATER_TEXT,
  SUGGESTION_ANSWER_FAILED_TEXT,
  SUGGESTIONS_EMPTY_INVITE_TEXT,
  SUGGESTIONS_EMPTY_TEXT,
  SUGGESTIONS_ERROR_TEXT,
  SUGGESTIONS_INTRO_TEXT,
  SUGGESTIONS_RETRY_TEXT,
  SUGGESTIONS_TAB_TEXT,
  switchLabelWithCount,
} from './suggestionsWording';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import { ColourFill, colouredStyles } from '../requests/RequestCard';

const LISTS = [
  { key: 'main', label: SUGGESTIONS_TAB_TEXT },
  { key: 'later', label: MAYBE_LATER_TEXT },
];

/** Accept answers after which no request can ever be sent: the card leaves both lists. */
const FINAL_ANSWERS = new Set(['link_exists', 'already_answered', 'not_suggestable']);

const NOT_LOADED = { status: 'idle', items: [] };

const without = (items, id) => items.filter((s) => s.userId !== id);

/** Put a card back at `index`, unless a reload already brought it back. */
const restore = (items, suggestion, index) => {
  if (items.some((s) => s.userId === suggestion.userId)) return items;
  const at = Math.min(Math.max(index, 0), items.length);
  return [...items.slice(0, at), suggestion, ...items.slice(at)];
};

export default function SuggestionsView({
  accessToken, senderName = '', offContent = null, onAddDetail, onSeeAll, onAnswerQuestion, colours,
}) {
  const { palette } = useLook();
  const styles = useStyles();
  const nl = colouredStyles(colours, palette.onPrimary);
  const [tab, setTab] = useState('main');
  const [lists, setLists] = useState({ main: NOT_LOADED, later: NOT_LOADED });
  const [off, setOff] = useState(false);
  /** True once the server has answered anything but off: until then, no switch is drawn. */
  const [answered, setAnswered] = useState(false);
  const [answerFailed, setAnswerFailed] = useState(false);
  /** The suggestion whose send-request sheet is open, and where that send has got to. */
  const [sheet, setSheet] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  /** 039 T048: the invite sheet (null, 'family' or 'friend'); its Send invitation is wired in T053. */
  const [inviteKind, setInviteKind] = useState(null);
  const [linkKind, setLinkKind] = useState(null); // 039 T053: Send invitation's link mode
  const [tooManyWaiting, setTooManyWaiting] = useState(false);

  const mounted = useRef(true);
  const requests = useRef({ main: 0, later: 0 });
  useEffect(() => () => { mounted.current = false; }, []);

  const setList = useCallback((list, update) => {
    setLists((prev) => ({ ...prev, [list]: update(prev[list]) }));
  }, []);

  const load = useCallback(async (list) => {
    requests.current[list] += 1;
    const ticket = requests.current[list];
    setList(list, (prev) => ({ ...prev, status: 'loading' }));
    try {
      const result = await getSuggestions(list, accessToken);
      if (!mounted.current || ticket !== requests.current[list]) return;
      if (result.off) {
        setOff(true);
        return;
      }
      setAnswered(true);
      setList(list, () => ({ status: 'ready', items: result.suggestions, counted: true }));
    } catch {
      if (!mounted.current || ticket !== requests.current[list]) return;
      setAnswered(true);
      setList(list, () => ({ status: 'failed', items: [] }));
    }
  }, [accessToken, setList]);

  useEffect(() => {
    setAnswerFailed(false);
    load(tab);
  }, [tab, load]);

  // 086 T021 (FR-023): the New look's "Maybe later N" needs that list's length, so with `colours`
  // it is read once on mount too. A failed or pending read leaves the count unknown (word alone).
  const hasColours = Boolean(colours);
  useEffect(() => {
    if (hasColours) load('later');
  }, [hasColours, load]);

  /** Take the card off `list` at once; put it back, and say so, if the server did not take it. */
  const answer = useCallback(async (list, suggestion, send) => {
    const index = lists[list].items.findIndex((s) => s.userId === suggestion.userId);
    setAnswerFailed(false);
    setList(list, (prev) => ({ ...prev, items: without(prev.items, suggestion.userId) }));
    try {
      const result = await send(suggestion.userId, accessToken);
      if (!mounted.current) return;
      if (result?.off) {
        setOff(true);
        return;
      }
      if (send === later) {
        setList('later', (prev) => (prev.status === 'ready'
          ? { ...prev, items: restore(prev.items, suggestion, 0) }
          : prev));
      }
    } catch (err) {
      if (!mounted.current) return;
      if (FINAL_ANSWERS.has(err?.code)) {
        // Final: the person can no longer be suggested, so the card stays gone from both lists.
        setLists((prev) => ({
          main: { ...prev.main, items: without(prev.main.items, suggestion.userId) },
          later: { ...prev.later, items: without(prev.later.items, suggestion.userId) },
        }));
        return;
      }
      setList(list, (prev) => ({ ...prev, items: restore(prev.items, suggestion, index) }));
      setAnswerFailed(true);
    }
  }, [accessToken, lists, setList]);

  const notNow = useCallback((s) => answer('main', s, later), [answer]);
  const noFromMain = useCallback((s) => answer('main', s, dismiss), [answer]);
  const noFromLater = useCallback((s) => answer('later', s, dismiss), [answer]);
  const yes = useCallback((s) => {
    setSendFailed(false);
    setTooManyWaiting(false);
    setSheet(s);
  }, []);
  const closeSheet = useCallback(() => {
    if (sending) return;
    setSheet(null);
    setSendFailed(false);
    setTooManyWaiting(false);
  }, [sending]);

  /** After a request is sent (or found already linked) the person is on neither list. */
  const sendRequest = useCallback(async (body) => {
    if (!sheet || sending) return;
    const suggestion = sheet;
    const gone = () => {
      setSheet(null);
      setLists((prev) => ({
        main: { ...prev.main, items: without(prev.main.items, suggestion.userId) },
        later: { ...prev.later, items: without(prev.later.items, suggestion.userId) },
      }));
    };
    setSending(true);
    setSendFailed(false);
    setTooManyWaiting(false);
    try {
      const result = await accept(suggestion.userId, body, accessToken);
      if (!mounted.current) return;
      if (result?.off) {
        setSheet(null);
        setOff(true);
        return;
      }
      gone();
    } catch (err) {
      if (!mounted.current) return;
      if (FINAL_ANSWERS.has(err?.code)) gone();
      else {
        // 039 FR-008: the same line as the invite sheet; the card stays.
        setTooManyWaiting(err?.code === 'too_many_waiting');
        setSendFailed(true);
      }
    } finally {
      if (mounted.current) setSending(false);
    }
  }, [accessToken, sheet, sending]);

  // 039 FR-026a: Waiting for you is drawn above everything, also when suggestions are off.
  // `onAnswerQuestion` (053 T011): this view has no navigation of its own, so Answer on a Hub
  // question is Home's call, passed straight through.
  const waiting = <WaitingForYou accessToken={accessToken} onSeeAll={onSeeAll} onAnswerQuestion={onAnswerQuestion} colours={colours} />;
  // 039 FR-026c: Invite family / Invite a friend at the foot, also when suggestions are off.
  const invite = (
    <>
      <View style={styles.inviteRow}>
        <InviteButton kind="family" onPress={() => setInviteKind('family')} style={styles.inviteItem} colours={colours} />
        <InviteButton kind="friend" onPress={() => setInviteKind('friend')} style={styles.inviteItem} colours={colours} />
      </View>
      <AddSomeoneSheet
        visible={inviteKind !== null}
        kind={inviteKind ?? 'family'}
        accessToken={accessToken}
        senderName={senderName}
        onClose={() => setInviteKind(null)}
        onSendInvitation={(k) => { setInviteKind(null); setLinkKind(k); }}
      />
      <InviteLinkSheet
        visible={linkKind !== null}
        kind={linkKind ?? 'family'}
        accessToken={accessToken}
        senderName={senderName}
        onClose={() => setLinkKind(null)}
      />
    </>
  );

  if (off) {
    return (
      <ScrollView contentContainerStyle={[styles.content, nl && styles.contentNew]} testID="suggestions-off">
        {waiting}
        {offContent}
        {invite}
      </ScrollView>
    );
  }

  const current = lists[tab];

  const renderList = () => {
    if (current.status === 'failed') {
      return (
        <View style={[styles.box, nl?.card]} testID="suggestions-failure">
          <ColourFill colours={colours} radius={nl?.cardRadius} />
          <Text style={[styles.boxText, nl?.text]}>{SUGGESTIONS_ERROR_TEXT}</Text>
          <TouchableOpacity style={[styles.retryButton, nl && { borderColor: colours.line }]} onPress={() => load(tab)} accessibilityRole="button">
            <Text style={styles.retryText}>{SUGGESTIONS_RETRY_TEXT}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (current.status !== 'ready') {
      return (
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      );
    }
    if (tab === 'later') {
      return <MaybeLaterList suggestions={current.items} onYes={yes} onNo={noFromLater} colours={colours} />;
    }
    if (current.items.length === 0) {
      return (
        <>
          <Text style={[styles.empty, nl?.quiet]} testID="suggestions-empty">{SUGGESTIONS_EMPTY_TEXT}</Text>
          {onAddDetail ? (
            <TouchableOpacity
              style={[styles.box, nl?.card]}
              onPress={onAddDetail}
              accessibilityRole="link"
              testID="suggestions-empty-invite"
            >
              <ColourFill colours={colours} radius={nl?.cardRadius} />
              <Text style={styles.inviteText}>{SUGGESTIONS_EMPTY_INVITE_TEXT}</Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.box, nl?.card]} testID="suggestions-empty-invite">
              <ColourFill colours={colours} radius={nl?.cardRadius} />
              <Text style={[styles.boxText, nl?.text]}>{SUGGESTIONS_EMPTY_INVITE_TEXT}</Text>
            </View>
          )}
        </>
      );
    }
    return (
      <>
        {!nl && <Text style={styles.intro}>{SUGGESTIONS_INTRO_TEXT}</Text>}
        {current.items.map((s) => (
          <SuggestionCard key={s.userId} suggestion={s} onYes={yes} onNotNow={notNow} onNo={noFromMain} colours={colours} />
        ))}
      </>
    );
  };

  return (
    <View style={styles.container} testID="suggestions-view">
      <ScrollView contentContainerStyle={[styles.content, nl && styles.contentNew]} showsVerticalScrollIndicator={false}>
        {waiting}
        {nl && tab === 'main' && <Text style={[styles.intro, styles.introAbove, nl.quiet]}>{SUGGESTIONS_INTRO_TEXT}</Text>}
        <View style={styles.switchRow}>
          {LISTS.map(({ key, label }) => {
            const selected = key === tab;
            const known = lists[key].status === 'ready' || (lists[key].status === 'loading' && lists[key].counted);
            const count = known ? lists[key].items.length : null;
            return (
              <TouchableOpacity
                key={key}
                style={nl
                  ? [styles.switchItem, nl.pill, selected && nl.strong]
                  : [styles.switchItem, selected && styles.switchItemSelected]}
                onPress={() => setTab(key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                testID={`suggestions-tab-${key}`}
              >
                <ColourFill colours={colours} radius={nl?.pillRadius} hidden={selected} />
                <Text
                  style={nl
                    ? [styles.switchLabel, nl.pillText, selected && nl.strongText]
                    : [styles.switchLabel, selected && styles.switchLabelSelected]}
                >
                  {nl ? switchLabelWithCount(label, count) : label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {answerFailed && (
          <Text style={styles.answerFailed} testID="suggestions-answer-failed">{SUGGESTION_ANSWER_FAILED_TEXT}</Text>
        )}
        {answered ? (
          <>
            {renderList()}
            {invite}
          </>
        ) : (
          <View style={styles.centred}>
            <ActivityIndicator size="large" color={palette.primary} />
          </View>
        )}
      </ScrollView>
      <SendRequestSheet
        visible={sheet !== null}
        suggestion={sheet}
        sending={sending}
        failed={sendFailed}
        failedText={tooManyWaiting ? TOO_MANY_WAITING_TEXT : null}
        onSend={sendRequest}
        onDismiss={closeSheet}
      />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1 },
  // Inside the scrolling content, which already has the side padding.
  switchRow: { flexDirection: 'row', paddingVertical: 8, gap: 8 },
  switchItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: p.background,
  },
  switchItemSelected: { backgroundColor: p.accent },
  switchLabel: { fontSize: 14, fontWeight: '600', color: p.textLabelSecondary },
  switchLabelSelected: { color: p.onPrimary },
  answerFailed: { fontSize: 13, color: p.dangerStrong, paddingVertical: 4 },
  // 110 T012 (FR-017): the New look's outer margin is 12.
  contentNew: { paddingHorizontal: 12 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, flexGrow: 1 },
  inviteRow: { flexDirection: 'row', gap: 8, marginTop: 20 },
  inviteItem: { flex: 1 },
  intro: { fontSize: 14, color: p.textSlateMuted, marginBottom: 12 },
  introAbove: { marginTop: 8, marginBottom: 0 },
  empty: { fontSize: 15, color: p.textSlateMuted, textAlign: 'center', paddingVertical: 24 },
  centred: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  box: { padding: 16, borderRadius: 16, backgroundColor: p.surface },
  boxText: { fontSize: 15, color: p.text, marginBottom: 12 },
  inviteText: { fontSize: 15, color: p.primaryText },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: p.primary,
  },
  retryText: { fontSize: 15, fontWeight: '600', color: p.primaryText },
}));
