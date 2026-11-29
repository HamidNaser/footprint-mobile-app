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
 * Later tasks extend this screen: T017 (the calendar sheet),
 * T019 (the faces row) and T024 (★ Favorites' stars). Their places are marked below.
 *
 * Every line Home says comes from `homeScreenWording.js`.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { JournalEntryCard } from '../components/journal/JournalEntryCard';
import { JournalDateBar } from '../components/journal/JournalDateBar';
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
import HomeFilterBar from '../components/home/HomeFilterBar';
import HomeChips from '../components/home/HomeChips';
import HomeEventLine from '../components/home/HomeEventLine';
import {
  HOME_CALENDAR_ERROR_TEXT,
  HOME_CONNECTIONS_ERROR_TEXT,
  HOME_EVENTS_ERROR_TEXT,
  HOME_RETRY_BUTTON_TEXT,
  HOME_TODAY_EMPTY_TEXT,
  homeCappedNoteFor,
  homeComingSoonLine,
  homeEmptyLineFor,
} from '../components/home/homeScreenWording';

const PRIMARY_COLOR = '#4361ee';
const BACKGROUND_COLOR = '#F0F4FF';
const TEXT_MUTED = '#64748b';

/** Nobody chosen, as one array, so the calendar never sees a fresh one (R7: Home never chooses). */
const NOBODY_CHOSEN = [];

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
const Failure = ({ message, onRetry, testID }) => (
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

const Note = ({ text, testID }) => (
  <Text style={styles.note} testID={testID}>{text}</Text>
);

export default function HomeScreen({ navigation }) {
  const { user, accessToken } = useAuth();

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
    picked,
    selectedDay,
    periodKind,
    label,
    count,
    entries,
    pageEntries,
    openMonths,
    toggleMonth,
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
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      reopen();
      retryEvents();
    }, [reopen, retryEvents]),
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

  const dayRows = useMemo(() => {
    if (picked) return null;
    if (!pageReady) return [];
    const onDay = eventEntries
      .filter((e) => e.date === selectedDay)
      .sort(memoriesThenEvents);
    return [...(entries || []), ...onDay];
  }, [picked, pageReady, entries, eventEntries, selectedDay]);

  const built = useMemo(() => {
    if (!picked) return null;
    const page = pageReady ? [...(pageEntries || []), ...eventEntries] : [];
    return buildRows(page, picked, openMonths, memoriesThenEvents);
  }, [picked, pageReady, pageEntries, eventEntries, openMonths]);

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

  const userForEntry = useCallback((entry) => {
    if (entry?.author?.name) {
      return { name: entry.author.name, avatarUrl: entry.author.avatarUrl ?? null };
    }
    if (user && entry?.userId === user.id) {
      return { name: user.name, avatarUrl: user.avatarUrl ?? null };
    }
    return { name: entry?.author?.name ?? null, avatarUrl: entry?.author?.avatarUrl ?? null };
  }, [user]);

  const { relationOf } = book;

  const renderMemory = useCallback((entry, rowIndex) => (
    <JournalEntryCard
      entry={entry}
      user={userForEntry(entry)}
      currentUserId={user?.id}
      relationLabel={relationOf(entry?.userId)}
      isVisible={isViewable(entry.localId)}
      onRequestScrollTo={(offset) => scrollPieceIntoView(rowIndex, offset)}
      primaryColor={PRIMARY_COLOR}
    />
  ), [userForEntry, user?.id, relationOf, isViewable, scrollPieceIntoView]);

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
  // What the body shows
  // -------------------------------------------------------------------------

  const listEmpty = () => {
    if (loading || pageStatus === 'loading') {
      return (
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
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
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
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
            // T017: `onDatePress` opens the calendar sheet.
          />
          {/* T019: the faces row goes here, between the date bar and the page. */}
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
        </>
      );
    }

    return (
      <>
        <HomeChips value={chip} onChange={setChip} />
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
            <Ionicons name="calendar-outline" size={24} color="#333" />
          </TouchableOpacity>
          {/* The bell, exactly as it was: there is no Notifications route yet (R1). */}
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="notifications-outline" size={24} color="#333" />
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

      <HomeFilterBar value={view} onChange={setView} />

      {renderBody()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: BACKGROUND_COLOR,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a2e',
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
    borderColor: PRIMARY_COLOR,
  },
  note: {
    fontSize: 14,
    color: TEXT_MUTED,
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
    backgroundColor: '#fff',
  },
  failureText: {
    fontSize: 15,
    color: '#333',
    marginBottom: 12,
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: PRIMARY_COLOR,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '600',
    color: PRIMARY_COLOR,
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
    color: TEXT_MUTED,
  },
  retryInline: {
    fontSize: 13,
    fontWeight: '600',
    color: PRIMARY_COLOR,
  },
  pageContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
    flexGrow: 1,
  },
});
