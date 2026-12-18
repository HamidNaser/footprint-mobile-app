/**
 * HomeScreen -- one page of the reader's, their family's and their friends' memories and events
 * (028 User Story 1; research R1, R4, R6).
 *
 * Top to bottom (FR-001): the header (Home, a calendar icon that opens Events, the bell exactly
 * as it was, the reader's picture opening Profile); For You · Suggestions · Following; the chips
 * All · Family · Friends · ★ Favorites; the date bar; the page. Everything above the page sits
 * outside the list, so it stays in place while the page scrolls (FR-004).
 *
 * ## Where the page comes from
 *
 * `useHomeBook({ chip })` answers who the chip covers (self, family, friends, at most 50) and
 * whose each memory is. Those people go to `usePeopleCalendar` with nobody chosen, opening on
 * today -- the same calendar 019's Family and Friends screens read, so a memory is shown here
 * only if the server shows it there (SC-004). `useHomeEvents` adds the reader's own events and
 * invitations (never drafts), which go into the page as pseudo-entries
 * `{ kind: 'event', localId: 'event-<id>', date, datePrecision: 'day', event }`, after the day's
 * memories (FR-008, R6), drawn as `HomeEventLine`.
 *
 * ## Fails closed
 *
 * - Family and friends that cannot be read: the message and Try again, and **no memory at all**
 *   -- no date bar, no page -- never a partial "everything" (FR-022). The same on ★ Favorites when
 *   the favourites cannot be read.
 * - A calendar that cannot be read: a failure with Try again, never an empty page (FR-023).
 * - Events that cannot be read: the memories stay, with one quiet line and Try again.
 *
 * ## Always on today (FR-010, FR-011, FR-015)
 *
 * The book opens on today every visit, whether or not today holds anything; an empty today shows
 * its date and *"Nothing here yet today."*. The events' days go to the calendar as `extraDays`,
 * so ◄ ► stop on event-only days and reach future invitations.
 *
 * ## Coming back to Home (FR-014)
 *
 * Home is a tab screen that never unmounts, so each focus after the first calls the calendar's
 * `reopen()` (and re-reads the events). The focus callback depends only on those two stable
 * functions -- never on error or result state. The old screen learned why the hard way:
 * React Navigation's `useFocusEffect` re-runs its callback whenever the callback's identity
 * changes while the screen is focused, so a callback keyed on a fresh error object retried on
 * every failure, unbounded -- a retry storm on the app's landing screen.
 *
 * ## The calendar, months and years (FR-012, FR-013, US3)
 *
 * Tapping the date opens 016's `CalendarSheet` -- Date · Month · Year -- exactly as 019's Family
 * and Friends screens open it: only with an index in hand (a sheet on a null index would draw a
 * wholly faded calendar), closed by this screen on a pick, given the hook's `today` so today is
 * ringed even when empty, and given the events' days as `extraDays` so a day holding only an
 * event can be picked on Date (Month and Year stay as the memory counts say, R3). A month page
 * is one list under small grey day headings; a year page is month headings that open and close
 * through the hook's `openMonths` / `toggleMonth`, scrolled by the one `usePinnedHeadingScroll`.
 *
 * **Every count is of memories** (FR-013, R6: "the year page counts nothing extra"). The date
 * bar's is the hook's own. A year's month headings are recounted from the memories alone, since
 * `buildRows` counts every row it is handed and the events are handed to it too; a month holding
 * only events keeps its heading, with no memories, and opens and closes like any other.
 *
 * ## The faces (US4; FR-016 -- FR-019, R7)
 *
 * The calendar is always asked with nobody chosen, so the page holds everyone's memories for the
 * period; the faces and their counts come from that whole page, and choosing faces narrows **on
 * screen**: the memories are filtered to the chosen people, **every event stays**, and the rows
 * are rebuilt with `buildRows`, so a day with neither a chosen memory nor an event drops out.
 * `FacesRow` draws busiest first, five and "+N", opening in place below the date bar, and says
 * "Showing Rana and Karim" with Show everyone. The choice and the open row are held against the
 * period and the chip they were made on, so any move clears both in the same render. No row while
 * loading, after a failure, or on an empty today.
 *
 * ## ★ Favorites and a chip change (US5; FR-005, FR-011a, FR-022)
 *
 * ★ Favorites is the starred people still connected, from `useHomeBook`, which listens to the
 * favourites cache -- so a star given on Family or Friends is on Home when the person comes back.
 * Nobody starred: the chip's empty line. Favourites that cannot be read: the connections message
 * and Try again on ★ alone; the other chips are untouched. On a chip change the calendar keeps or
 * moves the page (FR-011a); `useHomeEvents` refilters the events in the same render, so the new
 * chip's event days are the `extraDays` the move is judged against.
 *
 * ## Suggestions (037 FR-027)
 *
 * Suggestions renders `SuggestionsView` -- the cards, Not now, No and Maybe later -- in place of
 * the chips and the page. A server with suggestions switched off keeps today's coming-soon note.
 * Following stays "coming soon".
 *
 * ## The Home note (053 T011 fix, US2 5)
 *
 * One answered-and-not-yet-seen sent Hub question, drawn above the page on every view (For
 * You/Suggestions/Following alike): "<name> answered your question." with Open and a close
 * (`MemoryAnsweredNote`, fed by `useAnsweredMemoryNote`). Open reads the memory through the
 * phone's own cross-feature route (`contracts/journal-open.md`, the same one Timeline's "Open in
 * Journal" uses); closing marks it seen (`POST memory-requests/{id}/seen`) so it does not show
 * again.
 *
 * Every line this screen words itself comes from `homeScreenWording.js`. The shared pieces word
 * their own: `FacesRow` its "Showing ..." label, `HomeEventLine` its 'Untitled event', and the
 * date bar its own label.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

import { useAuth } from '../context/AuthContext';
import { JournalEntryCard } from '../components/journal/JournalEntryCard';
import { JournalDateBar } from '../components/journal/JournalDateBar';
import { CalendarSheet } from '../components/journal/CalendarSheet';
import { DateSwipeContainer } from '../components/journal/DateSwipeContainer';
import CalendarListHeading from '../components/journal/CalendarListHeading';
import { ViewportFlatList } from '../components/media/ViewportLists';
import { useViewableKeys } from '../hooks/mediaVisibility';
import { usePinnedHeadingScroll } from '../hooks/usePinnedHeadingScroll';
import { usePeopleCalendar } from '../hooks/usePeopleCalendar';
import { useHomeBook } from '../hooks/useHomeBook';
import { useHomeEvents } from '../hooks/useHomeEvents';
import { getDay } from '../services/JournalCalendarService';
import { buildRows, compareCreated } from '../utils/calendarModel';
import { memoryAnswerParams } from '../utils/memoryAnswerParams';
import { useWaitingCount } from '../hooks/useWaitingCount';
import { useOpenMemoryEdit } from '../hooks/useOpenMemoryEdit';
import { useAnsweredMemoryNote } from '../hooks/useAnsweredMemoryNote';
import HomeFilterBar from '../components/home/HomeFilterBar';
import HomeChips from '../components/home/HomeChips';
import StoryCard from '../components/home/StoryCard';
import HomeEventLine from '../components/home/HomeEventLine';
import { FacesRow } from '../components/journal/FacesRow';
import SuggestionsView from '../components/suggestions/SuggestionsView';
import MemoryAnsweredNote from '../components/requests/MemoryAnsweredNote';
import { senderNameOf } from '../components/requests/invitationShare';
import {
  HOME_CALENDAR_ERROR_TEXT,
  HOME_CONNECTIONS_ERROR_TEXT,
  HOME_EVENTS_ERROR_TEXT,
  HOME_RETRY_BUTTON_TEXT,
  HOME_SUGGESTIONS_OFF_TEXT,
  HOME_TODAY_EMPTY_TEXT,
  homeCappedNoteFor,
  homeComingSoonLine,
  homeEmptyLineFor,
} from '../components/home/homeScreenWording';

/** Nobody chosen, as one array, so the calendar never sees a fresh one (R7: Home never chooses). */
const NOBODY_CHOSEN = [];

/** A period with no memories read yet, as one array. */
const EMPTY_LIST = [];

/** Faces shown on the closed row before the "+N" circle (FR-018). */
const FACES_SHOWN_CLOSED = 5;

/** No month open: a year's headings alone, which is all the memory recount below needs. */
const NO_MONTHS_OPEN = new Set();

const isEventEntry = (item) => item?.kind === 'event';

/** The event as a page entry: on its civil day, read as a string, never through `new Date`. */
const eventEntry = (event) => ({
  kind: 'event',
  localId: `event-${event.id}`,
  date: String(event.date).slice(0, 10),
  datePrecision: 'day',
  event,
});

/**
 * Within one day: memories first, in `buildRows`' own created-time order, then events, in the
 * order of their dates (FR-008 "after that day's memories").
 */
function memoriesThenEvents(a, b) {
  const aEvent = isEventEntry(a);
  const bEvent = isEventEntry(b);
  if (aEvent !== bEvent) return aEvent ? 1 : -1;
  if (aEvent) {
    const da = String(a.event?.date ?? '');
    const db = String(b.event?.date ?? '');
    if (da < db) return -1;
    return da > db ? 1 : 0;
  }
  return compareCreated(a?.createdAt, b?.createdAt);
}

/** A failure with Try again: the connections, the favourites or the calendar. */
const Failure = ({ message, onRetry, testID }) => {
  const styles = useStyles();
  return (
    <View style={styles.failure} testID={testID}>
      <Text style={styles.failureText}>{message}</Text>
      <TouchableOpacity
        style={styles.retryButton}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <Text style={styles.retryText}>{HOME_RETRY_BUTTON_TEXT}</Text>
      </TouchableOpacity>
    </View>
  );
};

const Note = ({ text, testID }) => {
  const styles = useStyles();
  return <Text style={styles.note} testID={testID}>{text}</Text>;
};

export default function HomeScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { user, accessToken } = useAuth();
  const waitingCount = useWaitingCount(accessToken, navigation); // 039 T041

  // 067: the pencil on a card's own memory (FR-001, FR-018) -- without this, `JournalEntryCard`
  // rendered the pencil over the reader's own memories here (the gate is `isOwnEntry`, which
  // Home's cards satisfy) with no handler at all, so a tap did nothing.
  const openEdit = useOpenMemoryEdit(navigation, user?.id);

  // The Home note (053 T011 fix, US2 5): one answered-and-not-yet-seen sent Hub question,
  // "<name> answered your question." with Open and a close, drawn above the page on every view
  // (contracts/screens.md's "Home note" row is not tied to For You/Suggestions/Following).
  const answeredNote = useAnsweredMemoryNote(accessToken);
  const openAnsweredMemory = useCallback((item) => {
    if (!item?.answerEntryId) return;
    navigation.navigate('Journal', {
      openMemory: { entryId: item.answerEntryId, returnTo: 'Home', requestedAt: Date.now() },
    });
  }, [navigation]);

  const [view, setView] = useState('foryou');
  const [chip, setChip] = useState('all');

  // -------------------------------------------------------------------------
  // Who the chip covers, and their events
  // -------------------------------------------------------------------------

  const book = useHomeBook({ chip });
  const bookReady = book.status === 'ready';

  /**
   * The chip's people, kept stable across renders by their ids: both hooks below key work on
   * this array, and a fresh one each render would refilter events every render.
   */
  const peopleKey = book.people.map((p) => p.id).join(',');
  const people = useMemo(
    () => book.people,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [peopleKey],
  );
  const bookIds = useMemo(() => people.map((p) => p.id), [people]);

  const {
    events,
    status: eventsStatus,
    days: eventDays,
    retry: retryEvents,
  } = useHomeEvents({ people, chip });

  // -------------------------------------------------------------------------
  // The calendar
  // -------------------------------------------------------------------------

  const loadDay = useCallback(
    (day) => getDay(accessToken, bookIds, day),
    [accessToken, bookIds],
  );

  const {
    index,
    picked,
    selectedDay,
    periodKind,
    label,
    count,
    entries,
    pageEntries,
    openMonths,
    toggleMonth,
    pick,
    step,
    hasPrevious,
    hasNext,
    pageStatus,
    loading,
    openFailed,
    refresh,
    today,
    reopen,
  } = usePeopleCalendar({
    people,
    chosen: NOBODY_CHOSEN,
    loadDay,
    openOn: 'today',
    peopleLoading: book.status === 'loading',
    // The events' civil days (R3, FR-011): the arrows stop on a day holding only an event, and
    // ► reaches a future invitation. `useHomeEvents` memoises `days` on its events, so the
    // identity is stable across renders that change nothing; a chip change refilters it in the
    // same render, so the hook judges the new people's index against the new chip's days.
    extraDays: eventDays,
  });

  // -------------------------------------------------------------------------
  // Coming back to Home (FR-014)
  // -------------------------------------------------------------------------

  /**
   * The first focus is the mount, where both hooks are already reading; every later one opens
   * the book again on today and re-reads the events. Depends only on the two stable functions,
   * never on error state (see the file comment).
   */
  const retryBook = book.retry;
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      reopen();
      retryEvents();
      // 048 (contracts/screens.md): after a remove or block elsewhere, who the chips cover is read again.
      retryBook();
    }, [reopen, retryEvents, retryBook]),
  );

  // -------------------------------------------------------------------------
  // The page's rows
  // -------------------------------------------------------------------------

  const eventEntries = useMemo(
    () => (events || []).filter((e) => e && e.date).map(eventEntry),
    [events],
  );

  // Events join the page only once its memories are read. A page still loading or failed draws
  // no rows, so the list's spinner or its failure + Try again shows instead of an event alone,
  // which would pass for a day with no memories (FR-023), and memories never pop in under an
  // event that came first.
  const pageReady = pageStatus === 'ready';

  /** The name and picture a memory is drawn with -- its card's, and its face's. */
  const userForEntry = useCallback((entry) => {
    if (entry?.author?.name) {
      return { name: entry.author.name, avatarUrl: entry.author.avatarUrl ?? null };
    }
    if (user && entry?.userId === user.id) {
      return { name: user.name, avatarUrl: user.avatarUrl ?? null };
    }
    return { name: entry?.author?.name ?? null, avatarUrl: entry?.author?.avatarUrl ?? null };
  }, [user]);

  // -------------------------------------------------------------------------
  // The faces (T019; FR-016 -- FR-019, R7, data-model *Faces*)
  // -------------------------------------------------------------------------

  /** The whole period's memories, before any narrowing: what the faces and counts come from. */
  const periodMemories = useMemo(() => {
    if (!pageReady) return EMPTY_LIST;
    return (picked ? pageEntries : entries) || EMPTY_LIST;
  }, [pageReady, picked, pageEntries, entries]);

  /**
   * Who wrote in the period, each once, with how many memories (FR-016). Someone with no account
   * has no user id and so never becomes a face. Name and picture from their memories' author;
   * given in book order, so `FacesRow`'s busiest-first sort breaks ties that way.
   */
  const { faces, counts } = useMemo(() => {
    const tally = new Map();
    const byId = new Map();
    periodMemories.forEach((entry) => {
      const id = entry?.userId;
      if (!id) return;
      tally.set(id, (tally.get(id) || 0) + 1);
      const known = byId.get(id);
      if (!known || (!known.name && entry?.author?.name)) {
        const { name, avatarUrl } = userForEntry(entry);
        // A memory whose author has no name still makes a face; `Avatar` needs a string, and
        // `FacesRow` words a choice it cannot name without one.
        byId.set(id, { id, name: name || '', avatarUrl });
      }
    });
    const bookOrder = new Map(bookIds.map((id, i) => [id, i]));
    const rank = (id) => (bookOrder.has(id) ? bookOrder.get(id) : bookIds.length);
    const list = [...byId.values()].sort((a, b) => rank(a.id) - rank(b.id));
    return { faces: list, counts: tally };
  }, [periodMemories, userForEntry, bookIds]);

  /**
   * The choice and the open "+N" belong to one period on one chip: held with the key they were
   * made on, they read as nothing chosen and closed the moment the key moves (FR-019) -- in the
   * same render, so the new period never draws narrowed for a frame. Opening or closing a month
   * on a year page is not a move.
   */
  const facesKey = [
    chip,
    picked ? `${picked.kind}:${picked.year}-${picked.month ?? ''}` : `day:${selectedDay}`,
  ].join('|');
  const [faceChoice, setFaceChoice] = useState(() => ({ key: facesKey, ids: NOBODY_CHOSEN, expanded: false }));
  const choiceHere = faceChoice.key === facesKey;
  const expanded = choiceHere && faceChoice.expanded;

  /** Only people on the page now: a choice whose people have all gone reads as everyone. */
  const chosenIds = useMemo(() => {
    if (!choiceHere || faceChoice.ids.length === 0) return NOBODY_CHOSEN;
    const present = faceChoice.ids.filter((id) => counts.has(id));
    return present.length ? present : NOBODY_CHOSEN;
  }, [choiceHere, faceChoice.ids, counts]);

  const updateChoice = useCallback((change) => {
    setFaceChoice((prev) => {
      const base = prev.key === facesKey ? prev : { key: facesKey, ids: NOBODY_CHOSEN, expanded: false };
      return { ...base, ...change(base) };
    });
  }, [facesKey]);

  const toggleFace = useCallback((id) => updateChoice((base) => ({
    ids: base.ids.includes(id) ? base.ids.filter((x) => x !== id) : [...base.ids, id],
  })), [updateChoice]);
  const showEveryone = useCallback(() => updateChoice(() => ({ ids: NOBODY_CHOSEN })), [updateChoice]);
  const toggleExpanded = useCallback(
    () => updateChoice((base) => ({ expanded: !base.expanded })),
    [updateChoice],
  );

  /** Narrowed on screen (R7): the chosen people's memories; every event stays (FR-017). */
  const narrow = useCallback((memories) => {
    if (chosenIds.length === 0) return memories;
    const chosenSet = new Set(chosenIds);
    return memories.filter((entry) => chosenSet.has(entry?.userId));
  }, [chosenIds]);

  // Hidden while loading, after a failure, and on an empty today (FR-010): no memories, no faces.
  const showFaces = !loading && pageReady && faces.length > 0;

  const dayRows = useMemo(() => {
    if (picked) return null;
    if (!pageReady) return [];
    const onDay = eventEntries
      .filter((e) => e.date === selectedDay)
      .sort(memoriesThenEvents);
    return [...narrow(entries || []), ...onDay];
  }, [picked, pageReady, entries, eventEntries, selectedDay, narrow]);

  const built = useMemo(() => {
    if (!picked) return null;
    // Days with neither a chosen person's memory nor an event have no rows, so they drop out.
    const memories = pageReady ? narrow(pageEntries || []) : [];
    const page = pageReady ? [...memories, ...eventEntries] : [];
    const all = buildRows(page, picked, openMonths, memoriesThenEvents);
    if (picked.kind !== 'year' || eventEntries.length === 0) return all;

    // A year's month headings count memories only (FR-013, R6): `buildRows` counts every row it
    // is handed, events too, so the counts are taken from the memories alone -- headings only,
    // nothing open, so no month's rows are built for it. A month holding only events has no
    // memory heading at all, and so no memories.
    const memoryCounts = new Map(
      buildRows(memories, picked, NO_MONTHS_OPEN).rows
        .filter((row) => row.kind === 'monthHeading')
        .map((row) => [row.key, row.count]),
    );
    return {
      ...all,
      rows: all.rows.map((row) => (row.kind === 'monthHeading'
        ? { ...row, count: memoryCounts.get(row.key) ?? 0 }
        : row)),
    };
  }, [picked, pageReady, pageEntries, eventEntries, openMonths, narrow]);

  const rows = picked ? built.rows : dayRows;

  // -------------------------------------------------------------------------
  // Drawing a row
  // -------------------------------------------------------------------------

  const keyExtractor = useCallback((item) => {
    if (item?.kind === 'entry') return item.key;
    if (isEventEntry(item)) return item.localId;
    if (item?.kind) return `heading:${item.key}`;
    return item.localId;
  }, []);

  const { onViewableItemsChanged, isViewable } = useViewableKeys(keyExtractor);

  const { listRef, measureHeading, scrollPieceIntoView, onScrollToIndexFailed } =
    usePinnedHeadingScroll({
      rows: picked ? built.rows : [],
      headingsPinned: picked?.kind === 'year',
      screenName: 'HomeScreen',
    });

  const { relationOf } = book;

  const renderMemory = useCallback((entry, rowIndex) => (
    <JournalEntryCard
      entry={entry}
      user={userForEntry(entry)}
      currentUserId={user?.id}
      relationLabel={relationOf(entry?.userId)}
      isVisible={isViewable(entry.localId)}
      onRequestScrollTo={(offset) => scrollPieceIntoView(rowIndex, offset)}
      onEdit={openEdit}
      primaryColor={palette.primary}
    />
  ), [userForEntry, user?.id, relationOf, isViewable, scrollPieceIntoView, openEdit, palette]);

  const renderRow = useCallback(({ item, index: rowIndex }) => {
    if (item?.kind === 'dayHeading' || item?.kind === 'monthHeading') {
      const isMonth = item.kind === 'monthHeading';
      return (
        <CalendarListHeading
          kind={item.kind}
          label={item.label}
          count={item.count}
          open={item.open}
          onPress={isMonth ? () => toggleMonth(item.key) : undefined}
          onLayout={isMonth ? (e) => measureHeading(item.key, e) : undefined}
        />
      );
    }
    const entry = item?.kind === 'entry' ? item.entry : item;
    if (isEventEntry(entry)) return <HomeEventLine event={entry.event} />;
    return renderMemory(entry, rowIndex);
  }, [renderMemory, toggleMonth, measureHeading]);

  const goToNext = useCallback(() => step(1), [step]);
  const goToPrevious = useCallback(() => step(-1), [step]);

  // -------------------------------------------------------------------------
  // The calendar sheet (FR-012), as 019's screens open it
  // -------------------------------------------------------------------------

  const [showCalendarSheet, setShowCalendarSheet] = useState(false);

  /**
   * Only ever with an index in hand: the sheet's counts are two-valued, so a sheet on a null
   * index would draw every day, month and year faded -- a dead calendar that reads as "nobody
   * has recorded anything". An index still being read: the tap does nothing, the spinner under
   * the date says why. An index that failed is `openFailed`, which shows the calendar failure
   * and Try again in place of the date bar, so there is no date to tap.
   */
  const openCalendar = useCallback(() => {
    if (index) setShowCalendarSheet(true);
  }, [index]);

  /** A day, a month or a year chosen: this screen closes the sheet (the sheet never does). */
  const handleCalendarPick = useCallback((period) => {
    setShowCalendarSheet(false);
    pick(period);
  }, [pick]);

  /** Dismissed with nothing chosen: the page is left exactly as it was. */
  const closeCalendar = useCallback(() => setShowCalendarSheet(false), []);

  /** Suggestions' empty invitation: Profile, where a missing detail can be added (037 FR-029). */
  const openProfile = useCallback(() => navigation.navigate('Profile'), [navigation]);

  // -------------------------------------------------------------------------
  // What the body shows
  // -------------------------------------------------------------------------

  const listEmpty = () => {
    if (loading || pageStatus === 'loading') {
      return (
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={palette.primaryText} />
        </View>
      );
    }
    if (pageStatus === 'failed') {
      return <Failure message={HOME_CALENDAR_ERROR_TEXT} onRetry={refresh} testID="home-calendar-failure" />;
    }
    // An empty today (FR-010): the date bar above names it, this line says so, and no faces.
    // Only a ready page with nothing on it -- never while loading or after a failure (FR-023).
    // The only empty page the arrows can land on is today, but say it on today alone anyway.
    if (pageReady && !picked && selectedDay === today) {
      return <Note text={HOME_TODAY_EMPTY_TEXT} testID="home-today-empty" />;
    }
    return null;
  };

  const renderBody = () => {
    if (view === 'suggestions') {
      // 037 FR-027: the real list. A server with the setting off keeps today's note.
      return (
        <SuggestionsView
          accessToken={accessToken}
          senderName={senderNameOf(user)}
          offContent={<Note text={HOME_SUGGESTIONS_OFF_TEXT} testID="home-coming-soon" />}
          onAddDetail={openProfile}
          onSeeAll={() => navigation.navigate('Requests')}
          // Answer (053 T011): the Home note's own Hub question card opens PlaceMemory locked
          // to the asker, same as Requests' "For you" and "Declined" do themselves.
          onAnswerQuestion={(item) => navigation.navigate('PlaceMemory', memoryAnswerParams(item))}
        />
      );
    }
    if (view !== 'foryou') {
      return <Note text={homeComingSoonLine(view)} testID="home-coming-soon" />;
    }

    let page;
    if (book.status === 'failed') {
      // Fails closed (FR-022): no date bar, no page, nothing partial. Favourites that cannot be
      // read say the same, on ★ Favorites alone.
      page = (
        <Failure
          message={HOME_CONNECTIONS_ERROR_TEXT}
          onRetry={book.retry}
          testID="home-connections-failure"
        />
      );
    } else if (book.status === 'loading') {
      page = (
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={palette.primaryText} />
        </View>
      );
    } else if (people.length === 0) {
      page = <Note text={homeEmptyLineFor(chip)} testID="home-chip-empty" />;
    } else if (openFailed) {
      // FR-023: a calendar that cannot be read is a failure, never an empty page.
      page = <Failure message={HOME_CALENDAR_ERROR_TEXT} onRetry={refresh} testID="home-calendar-failure" />;
    } else {
      page = (
        <>
          <JournalDateBar
            date={selectedDay ?? today}
            label={label}
            count={count}
            periodKind={periodKind}
            hasPrevious={hasPrevious}
            hasNext={hasNext}
            onPrevious={goToPrevious}
            onNext={goToNext}
            onDatePress={openCalendar}
          />
          {/* Between the date bar and the page, outside the list: "+N" opens it downward in
              place, so the memories move down and the date bar does not (FR-018). */}
          {showFaces && (
            <View testID="home-faces">
              <FacesRow
                people={faces}
                counts={counts}
                order="busiest"
                collapseAfter={FACES_SHOWN_CLOSED}
                expanded={expanded}
                onToggleExpanded={toggleExpanded}
                chosenIds={chosenIds}
                onToggle={toggleFace}
                onShowEveryone={showEveryone}
              />
            </View>
          )}
          {eventsStatus === 'failed' && (
            <View style={styles.eventsFailure} testID="home-events-failure">
              <Text style={styles.eventsFailureText}>{HOME_EVENTS_ERROR_TEXT}</Text>
              <TouchableOpacity onPress={retryEvents} accessibilityRole="button">
                <Text style={styles.retryInline}>{HOME_RETRY_BUTTON_TEXT}</Text>
              </TouchableOpacity>
            </View>
          )}
          <DateSwipeContainer
            enabled
            onNextDate={goToNext}
            onPreviousDate={goToPrevious}
            hasNext={hasNext}
            hasPrevious={hasPrevious}
          >
            <ViewportFlatList
              ref={listRef}
              data={loading ? [] : rows}
              renderItem={renderRow}
              keyExtractor={keyExtractor}
              stickyHeaderIndices={picked ? built.stickyIndices : undefined}
              onViewableItemsChanged={onViewableItemsChanged}
              onScrollToIndexFailed={onScrollToIndexFailed}
              contentContainerStyle={styles.pageContent}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={listEmpty()}
            />
          </DateSwipeContainer>
          <CalendarSheet
            visible={showCalendarSheet}
            picked={picked || { kind: 'day', date: selectedDay ?? today }}
            index={index}
            today={today}
            extraDays={eventDays}
            onPick={handleCalendarPick}
            onClose={closeCalendar}
          />
        </>
      );
    }

    return (
      <>
        <HomeChips value={chip} onChange={setChip} />
        <StoryCard navigation={navigation} />
        {bookReady && book.capped && people.length > 0 && (
          <Note text={homeCappedNoteFor(chip)} testID="home-capped-note" />
        )}
        {page}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topHeader} testID="home-header">
        <Text style={styles.headerTitle}>Home</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.headerIcon}
            onPress={() => navigation.navigate('Events')}
            accessibilityRole="button"
            testID="home-events-button"
          >
            <Ionicons name="calendar-outline" size={24} color={palette.text} />
          </TouchableOpacity>
          {/* The bell, exactly as it was: there is no Notifications route yet (R1). */}
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="notifications-outline" size={24} color={palette.text} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Profile')}
            testID="home-profile-button"
          >
            <Image
              source={{ uri: user?.avatarUrl }}
              style={styles.headerAvatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      <HomeFilterBar value={view} onChange={setView} suggestionsCount={waitingCount} />

      <MemoryAnsweredNote item={answeredNote.item} onOpen={openAnsweredMemory} onClose={answeredNote.close} />

      {renderBody()}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.backgroundBlue,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.backgroundBlue,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: p.textInk,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIcon: {
    padding: 4,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: p.primary,
  },
  note: {
    fontSize: 14,
    color: p.textSlateMuted,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  centred: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  failure: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: p.card,
  },
  failureText: {
    fontSize: 15,
    color: p.text,
    marginBottom: 12,
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: p.primary,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.primaryText,
  },
  eventsFailure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  eventsFailureText: {
    fontSize: 13,
    color: p.textSlateMuted,
  },
  retryInline: {
    fontSize: 13,
    fontWeight: '600',
    color: p.primaryText,
  },
  pageContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    flexGrow: 1,
  },
}));
