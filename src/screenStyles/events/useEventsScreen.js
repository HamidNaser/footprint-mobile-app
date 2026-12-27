/**
 * useEventsScreen -- the Events list screen's state and handlers, moved as they were from
 * `EventsScreen` so Classic and New share one set (096 T002).
 *
 * `route.params.initialTab` is read as a plain argument, not via `useRoute()`, so a direct render
 * with no navigator still works and defaults to 'my'.
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { EVENT_TABS } from '../../data/eventsData';
import { useEvents } from '../../hooks/useEvents';

export function useEventsScreen(route) {
  const navigation = useNavigation();
  const requestedTab = route?.params?.initialTab;
  const initialTab = EVENT_TABS.some((t) => t.id === requestedTab) ? requestedTab : 'my';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [refreshing, setRefreshing] = useState(false);
  const { events, isLoading, error, refresh } = useEvents(activeTab);

  const onSelect = useCallback(
    (event) => {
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

  const onCreate = useCallback(
    () => navigation.navigate('EventForm', { mode: 'create' }),
    [navigation]
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refresh();
    // useEvents flips isLoading; clear the spinner shortly after.
    setTimeout(() => setRefreshing(false), 600);
  }, [refresh]);

  return {
    activeTab,
    setActiveTab,
    events,
    isLoading,
    error,
    refreshing,
    onRefresh,
    onRetry: refresh,
    onSelect,
    onCreate,
  };
}

export default useEventsScreen;
