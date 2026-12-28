/**
 * 086 T008: "Coming up" at the top of the New Home's For You (FR-010, US1 scenario 6).
 *
 * The frame's heading row "Coming up" with "All events ›" at its right (opens `Events`), then
 * the frame's panel card holding at most three upcoming events, soonest first, each today's
 * `HomeEventLine` unchanged (opens the event card in place with RSVP; a second tap closes it).
 * Nothing is drawn when none is upcoming. `today` is the phone's "YYYY-MM-DD" (injected for
 * tests; defaults to the local civil day). Colours: `useFrameColours().panel`, inline.
 */
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { Card } from '../frame/Card';
import { HeadingRow } from '../frame/HeadingRow';
import { useFrameColours } from '../frame/useFrameColours';
import HomeEventLine from '../../components/home/HomeEventLine';
import { todayKey } from '../../utils/journalDate';
import { upcomingEvents } from './listRows';
import { HOME_ALL_EVENTS, HOME_COMING_UP } from './wording';

const layout = {
  link: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  linkText: { fontSize: 12, fontWeight: '600' },
  card: { overflow: 'hidden', paddingVertical: 2 },
};

export function ComingUp({ events, today }) {
  const navigation = useNavigation();
  const { panel } = useFrameColours();
  const day = today || todayKey();
  const upcoming = useMemo(() => upcomingEvents(events, day), [events, day]);

  if (upcoming.length === 0) return null;

  return (
    <View testID="coming-up">
      <HeadingRow title={HOME_COMING_UP}>
        <Pressable
          testID="coming-up-all-events"
          accessibilityRole="button"
          accessibilityLabel={HOME_ALL_EVENTS}
          onPress={() => navigation.navigate('Events')}
          style={layout.link}
        >
          <Text testID="coming-up-all-events-text" style={[layout.linkText, { color: panel.strong }]}>
            {HOME_ALL_EVENTS}
            {' ›'}
          </Text>
        </Pressable>
      </HeadingRow>
      <Card tone="panel" style={layout.card}>
        {upcoming.map((event) => (
          <HomeEventLine key={event.id} event={event} />
        ))}
      </Card>
    </View>
  );
}

export default ComingUp;
