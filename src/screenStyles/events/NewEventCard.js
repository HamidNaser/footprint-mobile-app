/**
 * 096 T005 (FR-007 to FR-011, FR-016, FR-018, FR-019; brief "Card"): one card of the New Events
 * list.
 *
 * A `TouchableOpacity` (dims to 0.85 on press, as today; no selected state) around the frame's
 * `Gradient` in the `te` card colours: 10px side margins, 7x9 padding, 7 below, 10 gap, 1.5px
 * `te.border`, 11 corners, `te.shadow` (0 1px 3px of the cover colour at 18%), items centred.
 * - left: 54px square picture, 8 corners: the event's cover, else its template's cover, else the
 *   template icon (as today's `EventCard`). With `preview` always the template icon, so the
 *   Settings thumbnail never loads a remote picture.
 * - middle: title (13.5, 600, two lines) with the mark tag beside it, outside the truncated text;
 *   subtitle (one line); date and place (may wrap); guest faces and "N going".
 * - right: the pill (none when `eventPillText` gives none) and an 18px chevron.
 * No calendar, location or pill icon. Every colour comes from `useFrameColours().te`.
 */
import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { getTemplate } from '../../data/eventsData';
import { eventMarkText } from '../../components/events/eventMark';
import { Gradient } from '../frame/Gradient';
import { useFrameColours } from '../frame/useFrameColours';
import { NewGuestFaces } from './NewGuestFaces';
import {
  eventDateAndPlace,
  eventGoingText,
  eventPillText,
  eventTitleText,
} from './newEventsModel';

const RADIUS = 11;
const BORDER = 1.5;

const layout = {
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 10,
    marginBottom: 7,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderWidth: BORDER,
    borderRadius: RADIUS,
    elevation: 1, // as the frame's te Card, so Android draws a shadow
  },
  picture: {
    width: 54,
    height: 54,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: { width: '100%', height: '100%' },
  middle: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { flexShrink: 1, fontSize: 13.5, fontWeight: '600' },
  mark: {
    flexShrink: 0,
    marginLeft: 5,
    borderRadius: 8,
    paddingVertical: 1,
    paddingHorizontal: 6,
  },
  markText: { fontSize: 10, fontWeight: '700' },
  quiet: { fontSize: 11.5, fontWeight: '400' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  pill: { borderRadius: 10, paddingVertical: 2, paddingHorizontal: 9 },
  pillText: { fontSize: 11, fontWeight: '600' },
};

export function NewEventCard({ event, tab, onPress, preview = false }) {
  const { te } = useFrameColours();
  const template = getTemplate(event?.templateId);
  const coverUri = preview ? null : event?.coverImage || template?.cover || null;
  const mark = eventMarkText(event);
  const subtitle = typeof event?.subtitle === 'string' ? event.subtitle.trim() : '';
  const dateAndPlace = eventDateAndPlace(event);
  const going = eventGoingText(event);
  const pill = eventPillText(event, tab);
  const quiet = [layout.quiet, { color: te.quiet }];

  return (
    <TouchableOpacity
      testID="new-event-card"
      accessibilityRole="button"
      activeOpacity={0.85}
      onPress={() => onPress?.(event)}
      style={[layout.card, te.shadow, { borderColor: te.border }]}
    >
      <Gradient colors={te.card} radius={RADIUS - BORDER} />

      <View testID="new-event-picture" style={[layout.picture, { backgroundColor: te.pill }]}>
        {coverUri ? (
          <Image testID="new-event-cover" source={{ uri: coverUri }} style={layout.cover} />
        ) : (
          <Ionicons testID="new-event-template-icon" name={template?.icon} size={24} color={te.text} />
        )}
      </View>

      <View style={layout.middle}>
        <View style={layout.titleRow}>
          <Text testID="new-event-title" numberOfLines={2} style={[layout.title, { color: te.text }]}>
            {eventTitleText(event)}
          </Text>
          {mark ? (
            <View testID="new-event-mark" style={[layout.mark, { backgroundColor: te.pill }]}>
              <Text testID="new-event-mark-text" numberOfLines={1} style={[layout.markText, { color: te.text }]}>
                {mark}
              </Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text testID="new-event-subtitle" numberOfLines={1} style={quiet}>
            {subtitle}
          </Text>
        ) : null}
        {dateAndPlace ? (
          <Text testID="new-event-date" style={quiet}>
            {dateAndPlace}
          </Text>
        ) : null}
        <View testID="new-event-faces" style={layout.footer}>
          <NewGuestFaces guests={event?.guests || []} />
          {going ? (
            <Text testID="new-event-going" style={quiet}>
              {going}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={layout.right}>
        {pill ? (
          <View testID="new-event-pill" style={[layout.pill, { backgroundColor: te.pill }]}>
            <Text testID="new-event-pill-text" numberOfLines={1} style={[layout.pillText, { color: te.text }]}>
              {pill}
            </Text>
          </View>
        ) : null}
        <Ionicons testID="new-event-chevron" name="chevron-forward" size={18} color={te.quiet} />
      </View>
    </TouchableOpacity>
  );
}

export default NewEventCard;
