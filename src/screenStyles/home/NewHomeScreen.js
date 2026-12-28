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
 * - **Suggestions** (T022) and **To write** (T020) have no body yet: nothing is drawn under the
 *   note on those tabs until their tasks fill them. To write carries no badge until T020.
 * - **Coming back to Home** (FR-013): every focus after the first re-reads people and events;
 *   `useHomeTimeline` re-reads the newest memories on focus itself. While people are re-read the
 *   last ready people for the same chip stay shown, so the list keeps its place and is not
 *   reloaded from nothing; a failure still replaces it. The focus callback depends only on the
 *   two stable retry functions, never on result or error state (see `HomeScreen.js`).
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
 * keep the previous choice. Narrowing the list to the chosen people and their tag is T015's.
 *
 * No date bar, calendar, day swipe, chips, faces row or story card (FR-033). The round add button is the navigator's, hidden on New Home (FR-004).
 *
 * Colours: `useFrameColours().panel`, inline; every Text sets its colour.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../../context/AuthContext';
import { useHomeBook } from '../../hooks/useHomeBook';
import { useHomeEvents } from '../../hooks/useHomeEvents';
import { useWaitingCount } from '../../hooks/useWaitingCount';
import { useAnsweredMemoryNote } from '../../hooks/useAnsweredMemoryNote';
import MemoryAnsweredNote from '../../components/requests/MemoryAnsweredNote';
import { homeCappedNoteFor, homeEmptyLineFor } from '../../components/home/homeScreenWording';
import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { useFrameColours } from '../frame/useFrameColours';
import { ForYouList } from './ForYouList';
import { useHomeTimeline } from './useHomeTimeline';
import { FilterSheet } from './FilterSheet';
import { FilterIcon } from './icons';
import { HOME_FILTER, HOME_PEOPLE_ERROR, HOME_TABS, HOME_TRY_AGAIN } from './wording';

/** Each Filter option as today's chip (FR-016). */
const OPTION_CHIP = Object.freeze({ everyone: 'all', family: 'family', friends: 'friends', favorites: 'favorites' });
const NOBODY = Object.freeze([]);
const renderFilterIcon = ({ color, size, strokeWidth }) => <FilterIcon color={color} size={size} strokeWidth={strokeWidth} />;

const layout = {
  tabs: { paddingHorizontal: 10, marginBottom: 4 },
  body: { flex: 1 },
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
  const { accessToken } = useAuth();
  const waitingCount = useWaitingCount(accessToken, navigation);

  const [tab, setTab] = useState('foryou');
  const [option, setOption] = useState('everyone');
  const [chosen, setChosen] = useState(NOBODY);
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
  const applyChosen = useCallback((next) => {
    setChosen(Object.freeze([...next]));
    setPanel('closed');
  }, []);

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
  const shown = book.status === 'loading' && lastReady.current?.chip === chip ? lastReady.current.book : book;

  const peopleKey = shown.people.map((p) => p.id).join(',');
  const people = useMemo(
    () => shown.people,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [peopleKey],
  );
  const authorIds = useMemo(() => people.map((p) => p.id), [people]);

  const { events, status: eventsStatus, retry: retryEvents } = useHomeEvents({ people, chip });
  const timeline = useHomeTimeline(authorIds);

  // -------------------------------------------------------------------------
  // Coming back to Home (FR-013)
  // -------------------------------------------------------------------------

  const retryBook = book.retry;
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      retryEvents();
      retryBook();
    }, [retryEvents, retryBook]),
  );

  // -------------------------------------------------------------------------
  // The chosen tab's body
  // -------------------------------------------------------------------------

  const renderForYou = () => {
    if (shown.status === 'failed') {
      return (
        <View style={layout.failure} testID="new-home-people-failure">
          <Text style={[layout.failureText, { color: colours.text }]}>{HOME_PEOPLE_ERROR}</Text>
          <Pressable
            testID="new-home-people-retry"
            onPress={() => shown.retry()}
            accessibilityRole="button"
            accessibilityLabel={HOME_TRY_AGAIN}
            style={[layout.button, { borderColor: colours.line, backgroundColor: colours.card[0] }]}
          >
            <Text style={[layout.buttonText, { color: colours.text }]}>{HOME_TRY_AGAIN}</Text>
          </Pressable>
        </View>
      );
    }
    if (shown.status !== 'ready') {
      return (
        <View style={layout.centred} testID="new-home-loading">
          <ActivityIndicator size="large" color={colours.strong} />
        </View>
      );
    }
    if (people.length === 0) {
      return <Text style={[layout.note, { color: colours.text }]} testID="new-home-chip-empty">{homeEmptyLineFor(chip)}</Text>;
    }
    return (
      <ForYouList
        timeline={timeline}
        events={events}
        eventsFailed={eventsStatus === 'failed'}
        onRetryEvents={retryEvents}
        peopleNote={shown.capped ? homeCappedNoteFor(chip) : null}
        relationOf={shown.relationOf}
        navigation={navigation}
        emptyText={homeEmptyLineFor(chip)}
      />
    );
  };

  const trailing = tab === 'foryou'
    ? { label: HOME_FILTER, renderIcon: renderFilterIcon, onPress: openFilter, active: filterOn }
    : undefined;
  const tabs = HOME_TABS.map((t) => (t.id === 'suggestions' ? { ...t, count: waitingCount } : t));

  return (
    <NewPage testID="new-home">
      <NewHeader title="Aqrava" />
      <View style={layout.tabs}>
        <UnderlineTabs tabs={tabs} activeId={tab} onChange={setTab} trailing={trailing} />
      </View>
      <MemoryAnsweredNote item={answeredNote.item} onOpen={openAnsweredMemory} onClose={answeredNote.close} />
      <View style={layout.body}>
        {tab === 'foryou' ? renderForYou() : null}
      </View>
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
    </NewPage>
  );
}
