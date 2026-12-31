/**
 * 096 T006 (FR-006, FR-013, FR-020; US3-2): the New Events list body -- the same conditions as
 * today's `EventsList` flat mode, drawn in the New colours.
 *
 * - loading and not refreshing: a spinner in `panel.strong`; otherwise a `FlatList` of
 *   `NewEventCard`s in the order given (each told its `tab`, `onPress={onSelect}`).
 * - no rows: the error state when `error` is set (title, the message or a fallback, the
 *   `status · code` line, "Try again" calling `onRetry`), else the empty state of the tab.
 *   As Classic, this relies on the events hook never giving an error alongside rows.
 * - pull to refresh: `RefreshControl` in `panel.strong` (when `onRefresh` is given).
 * - the last card clears the home indicator: bottom padding = safe-area inset + 7 (the large
 *   space kept for the old "+" goes).
 * Colours: `useFrameColours()` (te and panel) and the theme palette's `onPrimary`; every Text
 * sets its colour.
 */
import React, { useCallback } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from '../frame/useFrameColours';
import { NewEventCard } from './NewEventCard';
import {
  NEW_EVENTS_EMPTY,
  NEW_EVENTS_ERROR_FALLBACK,
  NEW_EVENTS_ERROR_TITLE,
  NEW_EVENTS_RETRY,
} from './newEventsWording';

const layout = {
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingTop: 4, flexGrow: 1 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, paddingHorizontal: 40 },
  title: { fontSize: 17, fontWeight: '700', marginTop: 16 },
  hint: { fontSize: 14, textAlign: 'center', marginTop: 6 },
  detail: { marginTop: 6, fontSize: 12 },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  retryText: { fontSize: 14, fontWeight: '600' },
};

function EmptyState({ cfg }) {
  const { te } = useFrameColours();
  return (
    <View style={layout.empty}>
      <Ionicons name={cfg.icon} size={54} color={te.quiet} />
      <Text style={[layout.title, { color: te.text }]}>{cfg.title}</Text>
      <Text style={[layout.hint, { color: te.quiet }]}>{cfg.hint}</Text>
    </View>
  );
}

function ErrorState({ error, onRetry }) {
  const { te, panel } = useFrameColours();
  const { palette } = useLook();
  const detail = [error?.status, error?.code].filter(Boolean).join(' · ');
  return (
    <View style={layout.empty}>
      <Ionicons name="cloud-offline-outline" size={54} color={palette.eventDangerFaint} />
      <Text style={[layout.title, { color: te.text }]}>{NEW_EVENTS_ERROR_TITLE}</Text>
      <Text style={[layout.hint, { color: te.quiet }]}>{error?.message || NEW_EVENTS_ERROR_FALLBACK}</Text>
      {!!detail && <Text style={[layout.detail, { color: te.quiet }]}>{detail}</Text>}
      {!!onRetry && (
        <TouchableOpacity style={[layout.retry, { backgroundColor: panel.strong }]} onPress={onRetry}>
          <Ionicons name="refresh" size={18} color={palette.onPrimary} />
          <Text style={[layout.retryText, { color: palette.onPrimary }]}>{NEW_EVENTS_RETRY}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function NewEventsList({
  events,
  tab = 'my',
  isLoading,
  error,
  refreshing,
  onRefresh,
  onRetry,
  onSelect,
}) {
  const { panel } = useFrameColours();
  const insets = useSafeAreaInsets();

  const renderItem = useCallback(
    ({ item }) => <NewEventCard event={item} tab={tab} onPress={onSelect} />,
    [tab, onSelect]
  );
  const keyExtractor = useCallback((item) => item.id, []);

  if (isLoading && !refreshing) {
    return (
      <View style={layout.loading}>
        <ActivityIndicator size="large" color={panel.strong} />
      </View>
    );
  }

  return (
    <FlatList
      data={events || []}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      contentContainerStyle={[layout.list, { paddingBottom: insets.bottom + 7 }]}
      ListEmptyComponent={
        error ? <ErrorState error={error} onRetry={onRetry} /> : <EmptyState cfg={NEW_EVENTS_EMPTY[tab] || NEW_EVENTS_EMPTY.my} />
      }
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={panel.strong}
            colors={[panel.strong]}
          />
        ) : undefined
      }
      showsVerticalScrollIndicator={false}
    />
  );
}

export default NewEventsList;
