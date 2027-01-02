/**
 * 096 T007 (FR-002 to FR-005, FR-015, FR-017, FR-020; US1-2, US1-3): the New Events screen.
 *
 * `NewPage` → `NewHeader` "Events" with a back arrow (`navigation.goBack()`, as today) and no
 * calendar; the bell and the picture (opens Profile) are the frame's → `UnderlineTabs` from
 * `EVENT_TABS` (first tab by today's rule: `route.params.initialTab`, else My events) → the
 * heading row with the chosen tab's name (the row draws it in small capitals) and one round
 * "New event" button carrying the calendar-plus icon (opens today's `EventForm {mode:'create'}`)
 * → `NewEventsList`.
 *
 * State and handlers are `useEventsScreen` (T002), shared with Classic. Header, tabs and heading
 * row sit outside the list, so the loading, empty and error states all show them. No round "+",
 * no date control, no pop-up of its own. No bottom tab bar, as today (the navigator decides that).
 *
 * Spacing: side padding 10 around tabs and heading, 9 below the tabs, heading row margin 0 4 8
 * (brief "Tabs" and "Heading row"); the frame's own sizes win (common.md 11).
 */
import React from 'react';
import { View } from 'react-native';

import { EVENT_TABS } from '../../data/eventsData';
import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import { CalendarPlusIcon } from './CalendarPlusIcon';
import { NewEventsList } from './NewEventsList';
import { useEventsScreen } from './useEventsScreen';

const NEW_EVENT_LABEL = 'New event';

const layout = {
  // 110 final review fix round 2: above the list after it, so a heading-row icon's long-press name
  // is not drawn under the list on native (zIndex orders siblings only; the header's is 10).
  content: { paddingHorizontal: 10, zIndex: 5 },
  tabsGap: { marginBottom: 9 },
  heading: { marginHorizontal: 4, marginBottom: 8 },
  body: { flex: 1 },
};

const renderCalendarPlus = ({ color }) => <CalendarPlusIcon color={color} />;

export default function NewEventsScreen({ navigation, route }) {
  const {
    activeTab,
    setActiveTab,
    events,
    isLoading,
    error,
    refreshing,
    onRefresh,
    onRetry,
    onSelect,
    onCreate,
  } = useEventsScreen(route);

  const tabLabel = (EVENT_TABS.find((t) => t.id === activeTab) || EVENT_TABS[0]).label;
  const actions = [{ label: NEW_EVENT_LABEL, renderIcon: renderCalendarPlus, onPress: onCreate }];

  return (
    <NewPage testID="new-events">
      <NewHeader title="Events" onBack={() => navigation.goBack()} showCalendar={false} />
      <View style={layout.content}>
        <View style={layout.tabsGap}>
          <UnderlineTabs tabs={EVENT_TABS} activeId={activeTab} onChange={setActiveTab} paleLine />
        </View>
        <View style={layout.heading}>
          <HeadingRow title={tabLabel} actions={actions} />
        </View>
      </View>
      <View style={layout.body}>
        <NewEventsList
          events={events}
          tab={activeTab}
          isLoading={isLoading}
          error={error}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onRetry={onRetry}
          onSelect={onSelect}
        />
      </View>
    </NewPage>
  );
}

export { NewEventsScreen };
