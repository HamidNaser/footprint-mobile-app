/**
 * SaveAudienceSheet (013 T028) -- "Who can see it?", the one tap that saves a new memory.
 *
 * FR-010: Only me, Family, Friends, Family & Friends, with **Family pre-selected**; choosing
 * one saves the memory, and no title or any other field is asked for. The values handed up are
 * today's (research R13): `private`, `family`, `friends`, `family_friends` -- the same four as
 * `VisibilityOptions` in `src/components/journal/JournalComposeModal.js`. They are restated
 * here rather than imported so that this sheet does not pull that whole modal (and its media
 * tree) into every screen that opens it; `AUDIENCE_OPTIONS` below is the single list, and the
 * values must stay in step with that file.
 *
 * FR-011, and this project's standing rule that **sharing fails closed**: dismissing the sheet
 * saves nothing. There is no default choice on the way out, no "most likely" audience, and
 * nothing is reported upward at all -- a dismissal calls `onDismiss` and never `onChoose`. The
 * pre-selected Family is a visual hint about where a tap is expected; it is not a value this
 * component will ever send on its own. Every route out does exactly the same thing: the
 * backdrop, Cancel, and Android's back button through `Modal`'s `onRequestClose`.
 *
 * It is **presentational, and driven entirely by props**. It performs no save, knows nothing
 * about drafts or the network, and cannot tell a new memory from a refused one being re-shared
 * -- because the card's re-share reuses this very component (T035/T036, FR-011). FR-010's
 * *"Save on an edit MUST save straight away, keeping the memory's existing audience, no sheet"*
 * is the **caller's** rule: an edit never opens this sheet, so there is deliberately no edit
 * mode here to get wrong.
 *
 * The copy is the prototype's: "Who can see it?", "One tap saves. You can change it later.",
 * and "Only me" -- note the lower-case "me", as spec FR-010 and the prototype write it, where
 * the older `JournalComposeModal`/`JournalEntryCard` labels read "Only Me".
 *
 * There is no swipe-to-dismiss: this is a React Native `Modal`, and the app carries no gesture
 * library to implement one. Should one be added, it must call `onDismiss` and nothing else.
 *
 * **058 T007 -- the person's own groups, under the four.** The sheet is no longer purely
 * presentational: when it opens it reads the groups (`AudienceService.listGroups`) with the
 * signed-in token from `useAuth()`, as the screens read it. Outside an `AuthProvider`
 * `useAuth` throws; here that means only "no token", so the sheet says its groups could not
 * be read instead of taking the four choices down with it. The
 * four choices never wait for that read. Tapping a group asks the Hub who it means **now**
 * (`groupPeople`) and hands up `{ visibility: 'custom', sharedWith }` -- never an empty list
 * (FR-005). While that is waiting a second group tap does nothing; a failure, or a group that
 * means nobody, saves nothing and says so in the sheet. Leaving the sheet while it is waiting,
 * by any route, or tapping one of the four instead, makes the late answer count for nothing
 * (FR-004): every request carries a generation number and only the current one may report.
 * Nothing is cached: each opening reads afresh.
 *
 * **058 T011 -- Specific people.** A last row, after the groups, swaps the sheet's list (and
 * Cancel) for the `PeopleChooser`, as the prototype does. Each time it opens it reads the
 * person's connections afresh (`AudienceService.connections`) and mounts a fresh chooser, so no
 * tick survives a Back. Save hands up `{ visibility: 'custom', sharedWith }` with the ticked ids
 * (the chooser never offers an empty Save). Back returns to the list and saves nothing; leaving
 * the sheet while the chooser is open is a dismissal like any other and saves nothing; a read
 * that answers after Back or after the sheet closed is dropped by the same generation number.
 * Closing the sheet also forgets the groups and the chooser, so a reopening never shows the
 * last opening's rows while its own read is waiting.
 *
 * **071 T012 -- `lockedIds` (FR-016).** An optional list of people the screen has locked in
 * (Places Answer mode; Interview "can always see it"); default none, so every existing caller is
 * unchanged. The chooser shows them ticked and unremovable. When the sheet hands up a group or
 * specific people, the locked ids are merged in without repeats: a group's people, then the locked
 * ones; the ticked people, then the locked ones not listed. A word choice (Only me, Close family,
 * All family, Friends, Family & Friends) is handed up as the word, exactly as before: the screen
 * keeps its locked person separately, as it does today, and merges them itself (research R5).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import GroupPicture from '../groups/GroupPicture';
import { listGroups, groupPeople, connections, previewFamily } from '../../services/AudienceService';
import PeopleChooser from './PeopleChooser';
import { NetworkMonitor } from '../../sync/NetworkMonitor';

/** FR-010, in the order the sheet shows them. Values: research R13. */
export const AUDIENCE_OPTIONS = [
  { value: 'private', label: 'Only me', icon: 'lock-closed-outline' },
  // 065: Close family is a named audience the Hub resolves (`audience {kind: immediate_family}`),
  // handed up as `{ audienceKind }`; All family is the word `family`, as Family always was.
  { value: 'immediate_family', label: 'Close family', icon: 'heart-outline' },
  { value: 'family', label: 'All family', icon: 'people-outline' },
  { value: 'friends', label: 'Friends', icon: 'person-add-outline' },
  { value: 'family_friends', label: 'Family & Friends', icon: 'globe-outline' },
];

/**
 * FR-010, 065 FR-009: Close family is pre-selected, for a caller that carries no choice of its
 * own. A hint only -- it is never sent without a tap.
 */
export const PRE_SELECTED_AUDIENCE = 'immediate_family';

/** The audience a choice stands for, when the sheet hands it up as a named kind rather than a word. */
export const NAMED_KINDS = ['immediate_family'];
/** The two choices that show who they reach (065 FR-007). */
export const FAMILY_CHOICES = ['immediate_family', 'family'];

/** 065 wording (draft; the spec does not settle it). */
export const FAMILY_LINES = {
  empty: 'Nobody would receive this. Please choose again.',
  leftOut: (names) => `Left out, no relationship set: ${names}`,
  checking: 'Checking who’s included…',
};

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {(choice: 'private'|'family'|'friends'|'family_friends'|{visibility: 'custom', sharedWith: string[]}|{audienceKind: 'immediate_family'}) => void} props.onChoose
 *   The explicit choice FR-011 requires. Called with one of the four words, or (058) with
 *   `{ visibility: 'custom', sharedWith }` for a group or specific people -- `sharedWith` is never empty --
 *   or (065) with `{ audienceKind: 'immediate_family' }` for Close family.
 * @param {() => void} props.onDismiss Left without choosing. Nothing is saved (FR-011).
 * @param {'private'|'family'|'friends'|'family_friends'|null} [props.preSelected]
 *   Which option opens ticked. Defaults to Family (FR-010). `null` ticks nothing (058: the card's
 *   retry of a memory meant for chosen people).
 *
 *   **It exists so that a choice the person has already made somewhere else is not silently
 *   replaced by a wider one** (fix round 1 after the whole-branch review, Important 2). The
 *   Journal's quick bar carries its own "Who can see this?" picker; somebody who set it to
 *   **Only me** and tapped Send used to land on this sheet pre-selecting **Family**, with their
 *   own choice discarded and the replacement wider than what they asked for -- the one direction
 *   this project's "sharing fails closed" rule rules out. `CaptureScreen` now passes the
 *   audience the bar was left on straight through to here.
 *
 *   A value this sheet does not offer ticks **nothing**, rather than falling back to Family: an
 *   unrecognised audience is a caller's bug, and the safe shape of that bug is a sheet that
 *   makes the person say what they mean, not one quietly suggesting an audience that may be
 *   wider than they wanted. Either way nothing is ever sent without a tap.
 * @param {string[]} [props.lockedIds]
 *   (071) People locked in by the screen: ticked and not removable in Specific people, and merged
 *   into what a group or Specific people hands up. Words are handed up unchanged. Default none.
 * @param {React.ReactNode} [props.confirmation]
 *   (071) Shown in place of the choices while set -- `ChangeAudienceFlow`'s "will no longer see
 *   this memory" line with its two buttons. The backdrop and the back button still call
 *   `onDismiss`, and nothing is chosen. Callers that do not pass it are unchanged.
 */
/**
 * 065: what the preview says about one choice, or `null` for a choice that is not a family one or
 * while nothing is known. `{ people, blocked, names, leftOut }`; `blocked` means it reaches nobody.
 */
export function describeFamilyChoice(value, preview) {
  if (preview.status !== 'ready' || !FAMILY_CHOICES.includes(value)) return null;
  const people = value === 'immediate_family' ? preview.close : preview.all;
  return {
    people,
    blocked: people.length === 0,
    names: people.map((p) => p.displayName).filter(Boolean),
    leftOut: value === 'immediate_family' ? preview.notSet ?? [] : [],
  };
}

/**
 * 065 FR-012: whether a family choice must wait -- online, the preview is still loading, so nobody
 * knows yet whether it reaches anyone. A tap then saves nothing; offline or a failed preview never waits.
 */
export function familyChoiceChecking(value, preview) {
  return preview.status === 'loading' && FAMILY_CHOICES.includes(value);
}

/** "3 people", "1 person"; a group with nobody says so rather than "0 people". */
export const peopleCount = (n) => (n === 0 ? 'Nobody yet' : n === 1 ? '1 person' : `${n} people`);

/** Draft wording (058): the spec does not settle it. */
export const GROUP_LINES = {
  loading: 'Getting your groups…',
  none: 'No groups yet. You can make groups in Settings.',
  failed: 'Your groups could not be loaded. The choices above still work.',
  offline: 'Groups and specific people need a connection.',
  nobody: (name) => `Nobody is in ${name} right now. Nothing was saved.`,
  failedPeople: (name) => `The people in ${name} could not be loaded. Nothing was saved.`,
};

/**
 * The signed-in token, or null. `useAuth` is always called (so the hook order never changes);
 * only its throw -- no `AuthProvider` above this sheet -- is turned into "no token".
 */
export function useSignedInToken() {
  try {
    return useAuth()?.accessToken ?? null;
  } catch {
    return null;
  }
}

/** Whether there is a connection, live. Unknown (monitor not started yet) counts as online. */
export function useOnline() {
  const [online, setOnline] = useState(() => NetworkMonitor.isOnline());
  useEffect(() => {
    const sync = () => setOnline(NetworkMonitor.isOnline());
    const unsubscribe = NetworkMonitor.addListener(sync);
    sync();
    return unsubscribe;
  }, []);
  return online;
}

/**
 * 065: who Close family and All family would reach, read once per opening, online only.
 * Shared with the compose modal's picker.
 * `status` is `ready` only with a full answer, and `loading` while that answer is being read (online,
 * signed in): a family choice then waits (FR-012, `familyChoiceChecking`). Offline and signed out read
 * as `unknown` and a failed read as `failed`; both show no names and no counts (nothing invented) and
 * never block -- the save goes unchecked.
 */
export function useFamilyPreview(visible, accessToken, online) {
  const [state, setState] = useState({ status: 'unknown', close: [], all: [], notSet: [] });
  const wanted = !!(visible && online && accessToken);

  useEffect(() => {
    const unknown = { status: 'unknown', close: [], all: [], notSet: [] };
    if (!visible || !online || !accessToken) {
      setState(unknown);
      return undefined;
    }
    let current = true;
    setState(unknown);
    previewFamily(accessToken).then(
      (answer) => {
        if (current) setState({ status: 'ready', close: answer.close, all: answer.all, notSet: answer.notSet });
      },
      () => {
        if (current) setState({ ...unknown, status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [visible, accessToken, online]);

  // Derived, so the very first render of an opening already waits: asked for and not yet answered.
  return wanted && state.status === 'unknown' ? { ...state, status: 'loading' } : state;
}

/**
 * The groups, read once per opening. `status` is `loading`, `ready`, `failed` or `offline`
 * (058 T012: no connection means no read and its own line; groups already read stay, disabled;
 * the connection coming back reads afresh).
 */
function useGroups(visible, accessToken, online) {
  const [state, setState] = useState({ status: 'loading', groups: [] });

  useEffect(() => {
    if (!visible) {
      // Forget this opening's groups, so the next one never shows them while its own read waits.
      setState({ status: 'loading', groups: [] });
      return undefined;
    }
    if (!online) {
      setState((prev) => (prev.status === 'ready' ? prev : { status: 'offline', groups: [] }));
      return undefined;
    }
    let current = true;
    setState({ status: 'loading', groups: [] });
    if (!accessToken) {
      // Not signed in (or rendered outside an AuthProvider): there is nobody to ask for.
      setState({ status: 'failed', groups: [] });
      return undefined;
    }
    listGroups(accessToken).then(
      (groups) => {
        if (current) setState({ status: 'ready', groups });
      },
      () => {
        if (current) setState({ status: 'failed', groups: [] });
      },
    );
    return () => {
      current = false;
    };
  }, [visible, accessToken, online]);

  // Derived, not waited for: with no connection and nothing read, the very first render already
  // says offline (the effect above only keeps the state in step), so there is no loading flash.
  if (!online && state.status !== 'ready') return { status: 'offline', groups: [] };
  return state;
}

const NO_LOCKED = [];

/** The ids, then any locked id not already among them -- no repeats, the given order kept. */
const withLocked = (ids, lockedIds) => [...new Set([...ids, ...lockedIds])];

export default function SaveAudienceSheet({
  visible,
  onChoose,
  onDismiss,
  preSelected = PRE_SELECTED_AUDIENCE,
  confirmation = null,
  lockedIds = NO_LOCKED,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const accessToken = useSignedInToken();
  const online = useOnline();
  const groupsState = useGroups(visible, accessToken, online);
  const familyPreview = useFamilyPreview(visible, accessToken, online);
  const previewOf = (value) => {
    if (familyPreview.status !== 'ready' || !FAMILY_CHOICES.includes(value)) return null;
    return value === 'immediate_family' ? familyPreview.close : familyPreview.all;
  };

  // The group whose people are being read, and what went wrong with the last one.
  const [pendingGroupId, setPendingGroupId] = useState(null);
  const [groupError, setGroupError] = useState(null);
  // 058 T011: Specific people. `null` while the sheet shows its list; otherwise the chooser's
  // read, with `opening` as the chooser's key so every opening mounts a fresh one (no old ticks).
  const [peopleView, setPeopleView] = useState(null);
  // Synchronous twins of the above: a second tap can land before React re-renders.
  const pendingRef = useRef(null);
  // Bumped by every way out and every other choice; a group answer from an older generation
  // is ignored (FR-004).
  const generationRef = useRef(0);

  const abandonPending = useCallback(() => {
    generationRef.current += 1;
    pendingRef.current = null;
  }, []);

  // Closing (from inside or by the caller) abandons whatever was waiting, and the next
  // opening starts clean.
  useEffect(() => {
    if (!visible) {
      abandonPending();
      setPendingGroupId(null);
      setGroupError(null);
      setPeopleView(null);
    }
  }, [visible, abandonPending]);
  useEffect(() => abandonPending, [abandonPending]);

  const dismiss = useCallback(() => {
    abandonPending();
    onDismiss?.();
  }, [abandonPending, onDismiss]);

  const chooseWord = useCallback(
    (value) => {
      // 065 FR-012: a family choice the preview shows reaches nobody is never saved, and tapping
      // it changes nothing else (a group save in flight carries on).
      if (previewOf(value)?.length === 0) return;
      // Online, nobody knows yet whether it reaches anyone: wait for the preview (FR-012).
      if (familyChoiceChecking(value, familyPreview)) return;
      // A word tapped while a group was waiting is the person's latest choice; the group's
      // late answer must not save a second time.
      abandonPending();
      setPendingGroupId(null);
      onChoose?.(NAMED_KINDS.includes(value) ? { audienceKind: value } : value);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [abandonPending, onChoose, familyPreview],
  );

  const chooseGroup = useCallback(
    async (group) => {
      if (!online || pendingRef.current || group.memberCount === 0) return;
      const generation = generationRef.current;
      pendingRef.current = group.id;
      setPendingGroupId(group.id);
      setGroupError(null);

      let people = null;
      let message = null;
      try {
        people = await groupPeople(group.id, accessToken);
        if (!Array.isArray(people) || people.length === 0) {
          people = null;
          message = GROUP_LINES.nobody(group.name);
        }
      } catch (err) {
        message =
          err?.code === 'nobody_in_group'
            ? GROUP_LINES.nobody(group.name)
            : GROUP_LINES.failedPeople(group.name);
      }

      if (generation !== generationRef.current) return; // left, or chose otherwise, meanwhile
      pendingRef.current = null;
      setPendingGroupId(null);
      if (people) {
        onChoose?.({ visibility: 'custom', sharedWith: withLocked(people, lockedIds) });
      } else {
        setGroupError(message);
      }
    },
    [accessToken, onChoose, online, lockedIds],
  );

  const openPeople = useCallback(async () => {
    if (!online) return;
    // Opening the people is a different choice: a group still being read no longer counts.
    abandonPending();
    setPendingGroupId(null);
    setGroupError(null);
    const generation = generationRef.current;
    const opening = generation;
    if (!accessToken) {
      setPeopleView({ opening, status: 'failed', people: [] });
      return;
    }
    setPeopleView({ opening, status: 'loading', people: [] });
    let next;
    try {
      const people = await connections(accessToken);
      next = { opening, status: 'ready', people: Array.isArray(people) ? people : [] };
    } catch {
      next = { opening, status: 'failed', people: [] };
    }
    if (generation !== generationRef.current) return; // went back, or left, meanwhile
    setPeopleView(next);
  }, [abandonPending, accessToken, online]);

  const backFromPeople = useCallback(() => {
    abandonPending();
    setPeopleView(null);
  }, [abandonPending]);

  // Android's back button: from the chooser it goes back to the list (as Back does), else it dismisses.
  // 071: with a confirmation showing, back leaves the sheet like the backdrop.
  const requestClose = peopleView && !confirmation ? backFromPeople : dismiss;

  const savePeople = useCallback(
    (userIds) => {
      if (!Array.isArray(userIds) || userIds.length === 0) return; // never an empty audience
      abandonPending();
      onChoose?.({ visibility: 'custom', sharedWith: withLocked(userIds, lockedIds) });
    },
    [abandonPending, onChoose, lockedIds],
  );

  // Closed means nothing of it exists -- not a hidden `Modal` still holding its subtree, and
  // so nothing that could be reached while it is not on screen.
  if (!visible) return null;

  const renderGroups = () => {
    if (groupsState.status === 'loading') {
      return (
        <View testID="audience-groups-loading" style={styles.noteRow}>
          <ActivityIndicator size="small" color={palette.textMuted} />
          <Text style={styles.note}>{GROUP_LINES.loading}</Text>
        </View>
      );
    }
    if (groupsState.status === 'offline') return null; // the one offline line sits under Specific people
    if (groupsState.status === 'failed') {
      return (
        <Text testID="audience-groups-failed" style={styles.note}>
          {GROUP_LINES.failed}
        </Text>
      );
    }
    if (groupsState.groups.length === 0) {
      return (
        <Text testID="audience-groups-none" style={styles.note}>
          {GROUP_LINES.none}
        </Text>
      );
    }
    return groupsState.groups.map((group) => {
      const empty = group.memberCount === 0 || !online;
      const waiting = pendingGroupId === group.id;
      const count = peopleCount(group.memberCount);
      return (
        <TouchableOpacity
          key={group.id}
          testID={`audience-group-${group.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${group.name}, ${count}`}
          accessibilityState={{ selected: false, disabled: empty, busy: waiting }}
          disabled={empty}
          style={[styles.option, empty && styles.optionDisabled]}
          onPress={() => chooseGroup(group)}
        >
          <GroupPicture picture={group.picture} name={group.name} size={28} />
          <Text style={[styles.optionLabel, empty && styles.labelDisabled]}>{group.name}</Text>
          {waiting ? (
            <ActivityIndicator size="small" color={palette.textMuted} />
          ) : (
            <Text style={styles.optionCount}>{count}</Text>
          )}
        </TouchableOpacity>
      );
    });
  };

  return (
    <Modal
      testID="audience-sheet-modal"
      visible={visible}
      transparent
      animationType="slide"
      // Android's back button. The one way out with no control on screen, and it must save
      // no more than the other two (FR-011).
      onRequestClose={requestClose}
    >
      {/* 058 review: on iOS the keyboard must not cover the search box or Save (as JournalComposeModal). */}
      <KeyboardAvoidingView
        testID="audience-sheet-keyboard"
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity
          testID="audience-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close without saving"
          style={styles.backdrop}
          onPress={dismiss}
        />

        <View testID="audience-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.sheetInner}>
            <View style={styles.handleRow}>
              <View style={styles.handle} />
            </View>

            {confirmation ? (
              confirmation
            ) : peopleView ? (
              <PeopleChooser
                key={peopleView.opening}
                status={peopleView.status}
                people={peopleView.people}
                lockedIds={lockedIds}
                onSave={savePeople}
                onBack={backFromPeople}
              />
            ) : (
              <>
                <Text style={styles.title}>Who can see it?</Text>
                <Text style={styles.subtitle}>One tap saves. You can change it later.</Text>

                {/* Many groups scroll; Cancel sits outside the list so it is always reachable. */}
                <ScrollView testID="audience-sheet-scroll" style={styles.scroll} bounces={false}>
                  {AUDIENCE_OPTIONS.map(({ value, label, icon }) => {
                    const isPreSelected = value === preSelected;
                    const people = previewOf(value);
                    const blocked = people?.length === 0;
                    const checking = familyChoiceChecking(value, familyPreview);
                    const names = (people ?? []).map((p) => p.displayName).filter(Boolean);
                    const leftOut =
                      value === 'immediate_family' && familyPreview.status === 'ready'
                        ? familyPreview.notSet ?? []
                        : [];
                    return (
                      <TouchableOpacity
                        key={value}
                        testID={`audience-option-${value}`}
                        accessibilityRole="button"
                        accessibilityLabel={label}
                        accessibilityState={{ selected: isPreSelected, disabled: blocked }}
                        style={[
                          styles.option,
                          isPreSelected && styles.optionSelected,
                          blocked && styles.optionDisabled,
                        ]}
                        onPress={() => chooseWord(value)}
                      >
                        <Ionicons name={icon} size={20} color={palette.textLabel} />
                        <View style={styles.optionBody}>
                          <Text style={styles.optionLabel}>
                            {label}
                            {people && !blocked ? ` (${people.length})` : ''}
                          </Text>
                          {people && !blocked && (
                            <Text testID={`audience-option-${value}-people`} style={styles.optionPeople}>
                              {peopleCount(people.length)}
                              {names.length > 0 ? `: ${names.join(', ')}` : ''}
                            </Text>
                          )}
                          {blocked && (
                            <Text testID={`audience-option-${value}-empty`} style={styles.error}>
                              {FAMILY_LINES.empty}
                            </Text>
                          )}
                          {checking && (
                            <Text testID={`audience-option-${value}-checking`} style={styles.optionPeople}>
                              {FAMILY_LINES.checking}
                            </Text>
                          )}
                          {leftOut.length > 0 && (
                            <Text testID={`audience-option-${value}-left-out`} style={styles.optionPeople}>
                              {FAMILY_LINES.leftOut(leftOut.map((p) => p.name).join(', '))}
                            </Text>
                          )}
                        </View>
                        {isPreSelected && (
                          <Ionicons
                            testID={`audience-option-${value}-selected`}
                            name="checkmark"
                            size={20}
                            color={palette.brand}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}

                  <View style={styles.divider} />
                  {renderGroups()}
                  {groupError && (
                    <Text testID="audience-group-error" style={styles.error} accessibilityLiveRegion="polite">
                      {groupError}
                    </Text>
                  )}

                  <View style={styles.divider} />
                  <TouchableOpacity
                    testID="audience-specific-people"
                    accessibilityRole="button"
                    accessibilityLabel="Specific people"
                    accessibilityHint="Opens a list of your people to choose from"
                    accessibilityState={{ disabled: !online }}
                    disabled={!online}
                    style={[styles.option, !online && styles.optionDisabled]}
                    onPress={openPeople}
                  >
                    <Text style={[styles.optionLabel, !online && styles.labelDisabled]}>
                      Specific people
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                  </TouchableOpacity>
                  {!online && (
                    <Text testID="audience-offline-note" style={styles.note}>
                      {GROUP_LINES.offline}
                    </Text>
                  )}
                </ScrollView>

                <TouchableOpacity
                  testID="audience-sheet-cancel-button"
                  accessibilityRole="button"
                  accessibilityLabel="Cancel without saving"
                  style={styles.cancel}
                  onPress={dismiss}
                >
                  <Text style={styles.cancelLabel}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlayLight,
  },
  sheet: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 8,
    // 058: with many groups the list scrolls inside this height, Cancel below it.
    maxHeight: '85%',
  },
  sheetInner: {
    flexShrink: 1,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: p.sheetHandle,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: p.textLabel,
  },
  subtitle: {
    marginTop: 4,
    marginBottom: 12,
    fontSize: 13,
    color: p.textMuted,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  optionSelected: {
    borderColor: p.brand,
    backgroundColor: p.selectedTint,
  },
  optionBody: {
    flex: 1,
  },
  optionPeople: {
    marginTop: 2,
    fontSize: 13,
    color: p.textMuted,
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  optionDisabled: {
    backgroundColor: p.background,
  },
  labelDisabled: {
    color: p.textMuted,
  },
  optionCount: {
    fontSize: 13,
    color: p.textMuted,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: p.line,
    marginTop: 2,
    marginBottom: 10,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  note: {
    fontSize: 13,
    color: p.textMuted,
    marginBottom: 8,
  },
  error: {
    fontSize: 13,
    color: p.danger,
    marginBottom: 8,
  },
  cancel: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  cancelLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textMuted,
  },
}));

/** (071) The sheet's styles, for a view shown inside it (`confirmation`) to look like its rows. */
export const useSheetStyles = useStyles;

export { SaveAudienceSheet };
