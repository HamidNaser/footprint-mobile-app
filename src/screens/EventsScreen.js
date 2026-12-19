/**
 * EventsScreen — the events list.
 *
 * Mirrors the web Events sidebar: a segmented control (My / Invites / Drafts),
 * a scrollable list of event cards, and a FAB to create a new event. Data comes
 * from `useEvents(tab)` which uses the Hub API when authenticated and falls back
 * to mock data otherwise.
 *
 * The list body (loading / empty / error states, the rows themselves) is
 * `EventsList` (T064, research R11) — the same component the Timeline tab's
 * Events pane uses, in its flat-list mode. `route.params.initialTab` is read as a
 * plain prop, not via `useRoute()`, so a direct render with no navigator (as this
 * screen's own FR-035 regression guard, `EventsScreen.route.test.js`, does) still
 * works and still defaults to 'my' — additive only, every existing way of reaching
 * this screen keeps working unchanged.
 */

import React, { useState, useCallback, useEffect, useRef, memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { EVENT_TABS } from '../data/eventsData';
import { EventsApi } from '../api';
import { useEvents } from '../hooks/useEvents';
import { EventsList } from '../components/events';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const Header = memo(({ onBack }) => {
  const styles = useStyles();
  const { palette } = useLook();
  return (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBtn} onPress={onBack}>
      <Ionicons name="arrow-back" size={24} color={palette.textSlate} />
    </TouchableOpacity>
    <Text style={styles.headerTitle}>Events</Text>
    {/* The "Demo" badge is gone: there is no demo mode any more, only live
        data with honest empty and error states. */}
    <View style={styles.headerBtn} />
  </View>
  );
});
Header.displayName = 'EventsHeader';

const SegmentedTabs = memo(({ active, onChange }) => {
  const styles = useStyles();
  return (
  <View style={styles.tabs}>
    {EVENT_TABS.map((tab) => {
      const isActive = active === tab.id;
      return (
        <TouchableOpacity
          key={tab.id}
          style={[styles.tab, isActive && styles.tabActive]}
          onPress={() => onChange(tab.id)}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
  );
});
SegmentedTabs.displayName = 'SegmentedTabs';

export default function EventsScreen({ route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const navigation = useNavigation();
  const requestedTab = route?.params?.initialTab;
  const initialTab = EVENT_TABS.some((t) => t.id === requestedTab) ? requestedTab : 'my';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [refreshing, setRefreshing] = useState(false);
  const { events, isLoading, error, refresh } = useEvents(activeTab);

  const handleSelect = useCallback(
    (event) => {
      // A guest opening a New or Changed event clears its mark. Best effort: opening never waits
      // on it and never fails because of it; the next load shows whatever the Hub has.
      if (
        event.tab !== 'my' && event.tab !== 'drafts' && event.status !== 'cancelled' &&
        (event.mark === 'new' || event.mark === 'changed')
      ) {
        Promise.resolve(EventsApi.markSeen(event.id)).catch(() => {});
      }
      navigation.navigate('EventDetail', { eventId: event.id, event });
    },
    [navigation]
  );

  // Coming back from an event reloads the list, so a cleared mark or a new answer shows. Only
  // after the person has left once, so the first focus does not load twice.
  const hasLeft = useRef(false);
  useEffect(() => {
    if (typeof navigation.addListener !== 'function') return undefined;
    const offBlur = navigation.addListener('blur', () => {
      hasLeft.current = true;
    });
    const offFocus = navigation.addListener('focus', () => {
      if (hasLeft.current) {
        hasLeft.current = false;
        refresh();
      }
    });
    return () => {
      offBlur?.();
      offFocus?.();
    };
  }, [navigation, refresh]);

  const handleCreate = useCallback(
    () => navigation.navigate('EventForm', { mode: 'create' }),
    [navigation]
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    refresh();
    // useEvents flips isLoading; clear the spinner shortly after.
    setTimeout(() => setRefreshing(false), 600);
  }, [refresh]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header onBack={() => navigation.goBack()} />
      <SegmentedTabs active={activeTab} onChange={setActiveTab} />

      <EventsList
        events={events}
        tab={activeTab}
        isLoading={isLoading}
        error={error}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onRetry={refresh}
        onSelect={handleSelect}
      />

      <TouchableOpacity style={styles.fab} onPress={handleCreate} activeOpacity={0.85}>
        <Ionicons name="add" size={30} color={palette.onPrimary} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.backgroundBlue,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: p.textSlate,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: p.trackSlate,
    borderRadius: 12,
    padding: 4,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: p.segmentActive,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textSlateMuted,
  },
  tabTextActive: {
    color: p.primaryText,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 28,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: p.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
}));
