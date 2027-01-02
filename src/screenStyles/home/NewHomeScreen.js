/**
 * 086 T010 (FR-001 to FR-004, FR-012, FR-013, FR-016, FR-033, FR-035, FR-036, FR-037; US1-1): the
 * New Home screen.
 *
 * `NewPage` → `NewHeader` "Aqrava" (the frame draws the blue script, the coloured calendar with a
 * star opening Events, the gold bell with no action and the person's picture opening Profile;
 * FR-037's colours are the theme's, through the frame) → `UnderlineTabs` For You (first),
 * Suggestions (badge = `useWaitingCount`, none for 0 or unknown), To write → today's
 * `MemoryAnsweredNote`, under the tabs on every tab, with today's Open and close → the chosen
 * tab's body. Header and tabs are drawn at once, whatever is loading or failed.
 *
 * - **For You**: people from `useHomeBook` and events from `useHomeEvents`, both on the option's
 *   chip, exactly as today's chips (FR-016). People that cannot be read: "Couldn't load your
 *   family and friends" with Try again, no list (fails closed). Nobody in the chip: today's line
 *   for it, which is also the list's empty line. Otherwise `ForYouList` (T009) with the newest
 *   memories from `useHomeTimeline`, the events (and their failure with Try again), today's
 *   50-people note and each card's relation.
 * - **To write** (T020, FR-002, FR-029, FR-032, US3-3): one `useStoryBacklog(navigation)` read,
 *   shared by the tab's badge (`count`; none for 0 or unknown) and the shared `ToWriteList`
 *   (`returnTo="Home"`). The list is mounted the first time To write is opened and then stays
 *   mounted, hidden (`display: 'none'`) while another tab shows, so its open cards are kept, also
 *   while a memory opened from it is being written. The hook re-reads on every focus, so coming
 *   back from writing reloads the list and the badge together.
 * - **Suggestions** (T022, FR-023, US4-1): today's `SuggestionsView` with exactly the props
 *   today's Home (`HomeScreen.js`) passes -- the token, the sender's name, the coming-soon line as
 *   the off content, add a detail → Profile, see all → Requests, answer a question → PlaceMemory
 *   (`memoryAnswerParams`) -- plus `colours` (the New panel set). Like today's Home it is drawn
 *   only while Suggestions is chosen, so leaving the tab unmounts it and coming back reads it
 *   afresh.
 * - **Coming back to Home** (FR-013): every focus after the first re-reads people and events;
 *   `useHomeTimeline` re-reads the newest memories on focus itself. While people are re-read the
 *   last ready people for the same chip stay shown, so the list keeps its place and is not
 *   reloaded from nothing; a failure still replaces it. The focus callback never changes (it calls
 *   the re-reads through a ref), never keyed on result or error state (see `HomeScreen.js`).
 *
 * State (data-model.md): `tab`, `option` (everyone | family | friends | favorites), `chosen` (account
 * ids, set only by Choose people's bottom button) and `panel` (closed | options | choose).
 *
 * **Filter** (T013, FR-002, FR-015, FR-021, FR-038): on For You only the tab row's `trailing` round
 * button "Filter" (three lines of decreasing length), filled (`active`) while any filter is on
 * (option other than Everyone, or anyone chosen). It opens `FilterSheet`; picking one of the four
 * options sets `option` and closes, which re-reads people and events on that option's chip as
 * today's chips did; the dim and Android Back close with no change.
 *
 * **Choose people** (T014, FR-017 to FR-019): "Choose people ›" makes the same panel tall
 * (`panel: 'choose'`, `ChoosePeople` inside `FilterSheet`). Its back arrow returns to the options;
 * its bottom button sets `chosen` to the working copy and closes; the dim and Android Back close and
 * keep the previous choice. The bottom button also hands back the chosen people's grid names
 * (T015), kept in `names` with the choice, so the people tag never reads "Unknown".
 *
 * **Applying it** (T015, FR-016, FR-020 to FR-022, FR-035; data-model *Memory authors*):
 * - Nobody chosen: the option people's memories, exactly as before. With people chosen the screen
 *   reads the connections (and, for Favorites, the favourites) itself through the calls
 *   `useHomeBook` uses, and the memories are `memoryAuthors`: the chosen people inside the
 *   option's **uncapped** set, the reader left out, so a person past the first 50 still shows.
 *   (`useChosenSet`, its own file.) While that set is read: the spinner, and no memories are
 *   asked for. It cannot be read:
 *   "Couldn't load your family and friends" with Try again (fails closed, never a guess). It is
 *   re-read on every return to Home, the list kept meanwhile.
 * - Events always follow the OPTION's people and chip, never the chosen people (FR-012, R3).
 * - When the memories' people change, the timeline still holds the previous people's state for
 *   one render: that render counts as loading (the spinner), so "Nothing from the people you
 *   chose" never shows before their memories are known and the old list is never drawn.
 * - Chosen people with nothing under the filter (nobody of them in the option, which reads no
 *   calendar at all, or no memories from them): "Nothing from the people you chose" above the
 *   list; the events stay.
 * - `Tags` above the list, on For You only, under the answered note: the option ("Family ✕") and
 *   the chosen people; tapping one removes it (option → Everyone; people → nobody chosen).
 * - Filter, choice and names live in this component's state: kept across the three tabs and while
 *   Home stays mounted, never saved (FR-022).
 *
 * **People that fail** are never shown again from before: a failure forgets the last ready people,
 * so Try again shows the spinner, not the old list (fails closed).
 *
 * No date bar, calendar, day swipe, chips, faces row or story card (FR-033). The round add button is the navigator's, hidden on New Home (FR-004).
 *
 * **Who can see it** (110 T005, FR-004, US1-3; research R4): `ChangeAudienceFlow` is mounted once,
 * as `JournalScreen` mounts it, and `onChangeAudience` goes through `ForYouList` to every card
 * (the card shows the chip on the reader's own memories only). Home's memories carry the server's
 * id as their `localId` (`adaptEntry`), while the flow changes the phone's own row
 * (`JournalService.changeAudience(entry.localId)`), so the row is looked up first, as
 * `useOpenMemoryEdit` does: by local id, then by server id. No row: the memory is fetched and
 * stored as a pull would (`openMemoryToWrite`) and the flow opens with that row; if that fails,
 * the edit path's "hasn't finished syncing" line. A look-up that throws: the Journal's "nothing
 * was changed" line (fails closed). Only the latest tap can open the flow. Done: the Journal's
 * confirmation, and the memory is changed in the Home list through the timeline's `update` (its
 * visibility, chosen people and pending kind, from the row the server confirmed); with the count
 * not yet known, or no row in the answer, the list is re-read (`refresh`) too.
 * Cancel changes nothing; a failure says nothing changed, in the Journal's words.
 *
 * Colours: `useFrameColours().panel`, inline; every Text sets its colour.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../../context/AuthContext';
import { useHomeBook } from '../../hooks/useHomeBook';
import { useHomeEvents } from '../../hooks/useHomeEvents';
import { useWaitingCount } from '../../hooks/useWaitingCount';
import { useAnsweredMemoryNote } from '../../hooks/useAnsweredMemoryNote';
import MemoryAnsweredNote from '../../components/requests/MemoryAnsweredNote';
import SuggestionsView from '../../components/suggestions/SuggestionsView';
import ChangeAudienceFlow from '../../components/journal/ChangeAudienceFlow';
import { DatabaseService } from '../../services/DatabaseService';
import { openMemoryToWrite } from '../../services/openMemoryToWrite';
import { senderNameOf } from '../../components/requests/invitationShare';
import { memoryAnswerParams } from '../../utils/memoryAnswerParams';
import {
  HOME_SUGGESTIONS_OFF_TEXT, homeCappedNoteFor, homeEmptyLineFor,
} from '../../components/home/homeScreenWording';
import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { ForYouList } from './ForYouList';
import { useHomeTimeline } from './useHomeTimeline';
import { useChosenSet } from './useChosenSet';
import { FilterSheet } from './FilterSheet';
import { useStoryBacklog } from '../shared/toWrite/useStoryBacklog';
import { ToWriteList } from '../shared/toWrite/ToWriteList';
import { Tags } from './Tags';
import { filterTags, memoryAuthors } from './filterModel';
import { FilterIcon } from './icons';
import {
  HOME_FILTER, HOME_NOTHING_FROM_CHOSEN, HOME_PEOPLE_ERROR, HOME_TABS, HOME_TRY_AGAIN,
} from './wording';

/** `JournalScreen`'s own words for a change that did not happen (071). */
function audienceErrorBody(code) {
  if (code === 'offline') return 'Changing who can see a memory needs a connection. Nothing was changed.';
  if (code === 'sending') return 'This memory is still being sent. Please try again in a moment. Nothing was changed.';
  return 'Could not change who can see this memory. Nothing was changed.';
}
const AUDIENCE_ERROR_TITLE = "Couldn't change who can see it";
/** The edit path's words (`useOpenMemoryEdit`) for a memory the phone cannot get hold of yet. */
const AUDIENCE_NOT_SYNCED =
  "This memory hasn't finished syncing to this phone yet, so who can see it can't be changed here. " +
  'Please try again once it has.';

/** The phone's own row for a memory Home shows (its `localId` is the server's id), or null. */
async function localRowOf(entry) {
  const id = entry?.localId || entry?.serverId;
  if (!id) return null;
  const byLocalId = await DatabaseService.getEntryByLocalId(id);
  if (byLocalId) return byLocalId;
  const serverId = entry?.serverId || id;
  return DatabaseService.getEntryByServerId(serverId);
}

/** Each Filter option as today's chip (FR-016). */
const OPTION_CHIP = Object.freeze({ everyone: 'all', family: 'family', friends: 'friends', favorites: 'favorites' });
const NOBODY = Object.freeze([]);
const NO_NAMES = Object.freeze({});
const renderFilterIcon = ({ color, size, strokeWidth }) => <FilterIcon color={color} size={size} strokeWidth={strokeWidth} />;

const layout = {
  // 110 final review fix 2: above the body, so the Filter button's long-press name (hung below the
  // tabs) is not drawn under the list on native; below the header's 10, whose names drop over it.
  tabs: { paddingHorizontal: 10, marginBottom: 4, zIndex: 5 },
  body: { flex: 1 },
  hidden: { display: 'none' },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  note: { fontSize: 12, opacity: 0.75, paddingHorizontal: 14, paddingVertical: 12 },
  failure: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  failureText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  button: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 12.5, fontWeight: '600' },
};

export default function NewHomeScreen({ navigation }) {
  const { panel: colours } = useFrameColours();
  const { user, accessToken } = useAuth();
  const waitingCount = useWaitingCount(accessToken, navigation);

  const [tab, setTab] = useState('foryou');
  // To write (T020): one read for the badge and the list; the list, once opened, stays mounted.
  const backlog = useStoryBacklog(navigation);
  const [toWriteOpened, setToWriteOpened] = useState(false);
  const selectTab = useCallback((id) => {
    setTab(id);
    if (id === 'towrite') setToWriteOpened(true);
  }, []);
  const [option, setOption] = useState('everyone');
  const [chosen, setChosen] = useState(NOBODY);
  /** id -> the name Choose people's grid showed, for the people tag. */
  const [names, setNames] = useState(NO_NAMES);
  const [panel, setPanel] = useState('closed');
  const chip = OPTION_CHIP[option];
  const filterOn = option !== 'everyone' || chosen.length > 0;

  const openFilter = useCallback(() => setPanel('options'), []);
  const closePanel = useCallback(() => setPanel('closed'), []);
  const pickOption = useCallback((next) => {
    setOption(next);
    setPanel('closed');
  }, []);
  const openChoosePeople = useCallback(() => setPanel('choose'), []);
  const backToOptions = useCallback(() => setPanel('options'), []);
  const applyChosen = useCallback((next, namesById) => {
    const list = Object.freeze([...next]);
    setChosen(list);
    setNames((previous) => {
      const all = { ...previous, ...(namesById || {}) };
      return Object.fromEntries(list.filter((id) => all[id]).map((id) => [id, all[id]]));
    });
    setPanel('closed');
  }, []);
  const removeTag = useCallback((kind) => {
    if (kind === 'option') setOption('everyone');
    else {
      setChosen(NOBODY);
      setNames(NO_NAMES);
    }
  }, []);
  const tags = useMemo(() => filterTags({ option, chosen, names }), [option, chosen, names]);

  // -------------------------------------------------------------------------
  // The answered-question note (FR-003), as today
  // -------------------------------------------------------------------------

  const answeredNote = useAnsweredMemoryNote(accessToken);
  const openAnsweredMemory = useCallback((item) => {
    if (!item?.answerEntryId) return;
    navigation.navigate('Journal', {
      openMemory: { entryId: item.answerEntryId, returnTo: 'Home', requestedAt: Date.now() },
    });
  }, [navigation]);

  // -------------------------------------------------------------------------
  // Who the option covers, and their events
  // -------------------------------------------------------------------------

  const book = useHomeBook({ chip });
  /** The last ready people for a chip: kept on screen while the same chip is re-read on focus. */
  const lastReady = useRef(null);
  if (book.status === 'ready') lastReady.current = { chip, book };
  if (book.status === 'failed') lastReady.current = null;
  const shown = book.status === 'loading' && lastReady.current?.chip === chip ? lastReady.current.book : book;

  const peopleKey = shown.people.map((p) => p.id).join(',');
  const people = useMemo(
    () => shown.people,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [peopleKey],
  );
  const optionAuthorIds = useMemo(() => people.map((p) => p.id), [people]);

  // Whose memories: the option people, or the chosen ones inside the option (null = not known yet).
  const anyChosen = chosen.length > 0;
  const chosenSet = useChosenSet(anyChosen, option);
  let authors = optionAuthorIds;
  if (anyChosen) {
    authors = chosenSet.status === 'ready'
      ? memoryAuthors({ lists: chosenSet.lists, option, chosen, favourites: chosenSet.favourites })
      : null;
  }

  // Events follow the option only, never the chosen people (FR-012, R3).
  const { events, status: eventsStatus, retry: retryEvents } = useHomeEvents({ people, chip });
  const timelineIds = authors ?? NOBODY;
  const timeline = useHomeTimeline(timelineIds);

  // -------------------------------------------------------------------------
  // Who can see it (110 T005, R4): the Journal's flow, mounted once below
  // -------------------------------------------------------------------------

  const [audience, setAudience] = useState({ visible: false, entry: null, serverId: null });
  /** The latest chip tap: a slower look-up for an earlier tap never opens the flow. */
  const audienceTap = useRef(0);
  const updateTimeline = timeline.update;
  const refreshTimeline = timeline.refresh;

  const openAudience = useCallback(async (entry) => {
    audienceTap.current += 1;
    const tap = audienceTap.current;
    let row = null;
    try {
      row = await localRowOf(entry);
    } catch (error) {
      console.warn('[NewHomeScreen] could not find the memory on this phone', error);
      if (tap === audienceTap.current) Alert.alert(AUDIENCE_ERROR_TITLE, audienceErrorBody('change_failed'));
      return;
    }
    if (!row?.localId && entry?.serverId) {
      // Not on the phone yet: fetch it and store it as a pull would, then open that row (FR-004).
      try {
        row = await openMemoryToWrite(entry.serverId);
      } catch (error) {
        console.warn('[NewHomeScreen] could not fetch the memory to change who can see it', error);
        row = null;
      }
    }
    if (tap !== audienceTap.current) return;
    if (!row?.localId) {
      Alert.alert(AUDIENCE_ERROR_TITLE, AUDIENCE_NOT_SYNCED);
      return;
    }
    setAudience({ visible: true, entry: row, serverId: entry?.serverId ?? row.serverId ?? null });
  }, []);

  const closeAudience = useCallback(() => setAudience((previous) => ({ ...previous, visible: false })), []);

  const audienceDone = useCallback(({ entry: changed, countUnknown } = {}) => {
    const { serverId } = audience;
    setAudience((previous) => ({ ...previous, visible: false }));
    Alert.alert(
      'Who can see it is changed',
      countUnknown
        ? 'It was changed. Who can see it will show once it is confirmed.'
        : 'Who can see this memory is changed.',
    );
    if (changed && serverId) {
      updateTimeline?.(serverId, {
        visibility: changed.visibility,
        sharedWith: changed.sharedWith ?? null,
        pendingAudienceKind: changed.pendingAudienceKind ?? null,
      });
      // The chosen people are not confirmed yet: the patch alone could leave the chip on the old
      // word, so the list is re-read too and the server's copy settles it.
      if (countUnknown) refreshTimeline?.();
    } else {
      refreshTimeline?.();
    }
  }, [audience, updateTimeline, refreshTimeline]);

  const audienceError = useCallback((code) => {
    setAudience((previous) => ({ ...previous, visible: false }));
    Alert.alert(AUDIENCE_ERROR_TITLE, audienceErrorBody(code));
  }, []);

  // Whose people the timeline's state belongs to. A new list of ids only turns the timeline to
  // loading in its own effect, after the render that brought them, so on that render it still
  // holds the previous people's answer (ready-empty for nobody, or their list). The key is marked
  // settled in an effect that runs after the timeline's (same commit, same re-render), and until
  // then the timeline counts as loading: never "Nothing from the people you chose" or the old list
  // drawn as the answer for these people (fails closed).
  const timelineKey = timelineIds.join(',');
  const [settledKey, setSettledKey] = useState(timelineKey);
  useEffect(() => { setSettledKey(timelineKey); }, [timelineKey]);
  const timelineStale = settledKey !== timelineKey;

  // -------------------------------------------------------------------------
  // Coming back to Home (FR-013)
  // -------------------------------------------------------------------------

  const reloadChosen = chosenSet.reload;
  // The three re-reads through a ref: the focus callback never changes, so a retry function that is
  // not stable can never re-run it (a re-read is a state change, which would loop).
  const reReads = useRef(null);
  reReads.current = { retryEvents, retryBook: book.retry, reloadChosen };
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      reReads.current.retryEvents();
      reReads.current.retryBook();
      reReads.current.reloadChosen();
    }, []),
  );

  // -------------------------------------------------------------------------
  // The chosen tab's body
  // -------------------------------------------------------------------------

  const renderForYou = () => {
    const chosenFailed = anyChosen && chosenSet.status === 'failed';
    if (shown.status === 'failed' || chosenFailed) {
      const tryAgain = () => {
        if (shown.status === 'failed') shown.retry();
        if (chosenFailed) reloadChosen();
      };
      return (
        <View style={layout.failure} testID="new-home-people-failure">
          <Text style={[layout.failureText, { color: colours.text }]}>{HOME_PEOPLE_ERROR}</Text>
          <Pressable
            testID="new-home-people-retry"
            onPress={tryAgain}
            accessibilityRole="button"
            accessibilityLabel={HOME_TRY_AGAIN}
            style={[layout.button, { borderColor: colours.line, backgroundColor: colours.card[0] }]}
          >
            <Text style={[layout.buttonText, { color: colours.text }]}>{HOME_TRY_AGAIN}</Text>
          </Pressable>
        </View>
      );
    }
    if (shown.status !== 'ready' || authors === null || timelineStale) {
      return (
        <View style={layout.centred} testID="new-home-loading">
          <ActivityIndicator size="large" color={colours.strong} />
        </View>
      );
    }
    if (people.length === 0) {
      return <Text style={[layout.note, { color: colours.text }]} testID="new-home-chip-empty">{homeEmptyLineFor(chip)}</Text>;
    }
    const nothingFromChosen = anyChosen && (authors.length === 0
      || (timeline.status === 'ready' && timeline.entries.length === 0 && !timeline.hasOlder));
    return (
      <>
        {nothingFromChosen ? (
          <Text style={[layout.note, { color: colours.text }]} testID="new-home-nothing-chosen">
            {HOME_NOTHING_FROM_CHOSEN}
          </Text>
        ) : null}
        <ForYouList
          timeline={timeline}
          events={events}
          eventsFailed={eventsStatus === 'failed'}
          onRetryEvents={retryEvents}
          peopleNote={shown.capped ? homeCappedNoteFor(chip) : null}
          relationOf={shown.relationOf}
          navigation={navigation}
          emptyText={anyChosen ? null : homeEmptyLineFor(chip)}
          onChangeAudience={openAudience}
        />
      </>
    );
  };

  const openProfile = useCallback(() => navigation.navigate('Profile'), [navigation]);
  const openRequests = useCallback(() => navigation.navigate('Requests'), [navigation]);
  // Answer (053 T011): a Hub question card opens PlaceMemory locked to the asker, as today.
  const answerQuestion = useCallback(
    (item) => navigation.navigate('PlaceMemory', memoryAnswerParams(item)),
    [navigation],
  );
  const renderSuggestions = () => (
    <SuggestionsView
      accessToken={accessToken}
      senderName={senderNameOf(user)}
      offContent={(
        <Text style={[layout.note, { color: colours.text }]} testID="new-home-suggestions-off">
          {HOME_SUGGESTIONS_OFF_TEXT}
        </Text>
      )}
      onAddDetail={openProfile}
      onSeeAll={openRequests}
      onAnswerQuestion={answerQuestion}
      colours={colours}
    />
  );

  const trailing = tab === 'foryou'
    ? { label: HOME_FILTER, renderIcon: renderFilterIcon, onPress: openFilter, active: filterOn }
    : undefined;
  const tabs = HOME_TABS.map((t) => {
    if (t.id === 'suggestions') return { ...t, count: waitingCount };
    if (t.id === 'towrite') return { ...t, count: backlog.count };
    return t;
  });

  return (
    <NewPage testID="new-home">
      <NewHeader title="Aqrava" />
      <View testID="new-home-tabs" style={layout.tabs}>
        <UnderlineTabs tabs={tabs} activeId={tab} onChange={selectTab} trailing={trailing} />
      </View>
      <MemoryAnsweredNote item={answeredNote.item} onOpen={openAnsweredMemory} onClose={answeredNote.close} />
      {tab !== 'towrite' ? (
        <View style={layout.body}>
          {tab === 'foryou' ? (
            <>
              <Tags tags={tags} onRemove={removeTag} />
              {renderForYou()}
            </>
          ) : null}
          {tab === 'suggestions' ? renderSuggestions() : null}
        </View>
      ) : null}
      {toWriteOpened ? (
        <View testID="new-home-towrite" style={tab === 'towrite' ? layout.body : layout.hidden}>
          <ToWriteList backlog={backlog} navigation={navigation} returnTo="Home" />
        </View>
      ) : null}
      <FilterSheet
        visible={panel !== 'closed'}
        choosing={panel === 'choose'}
        option={option}
        chosenCount={chosen.length}
        chosen={chosen}
        onPick={pickOption}
        onClose={closePanel}
        onChoosePeople={openChoosePeople}
        onBack={backToOptions}
        onApplyChosen={applyChosen}
      />
      {/* 110 T005: change who can see an own memory, the Journal's sheet */}
      <ChangeAudienceFlow
        visible={audience.visible}
        entry={audience.entry}
        onClose={closeAudience}
        onDone={audienceDone}
        onError={audienceError}
      />
    </NewPage>
  );
}
