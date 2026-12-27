/** 096 -- the values a New event card shows, derived at render (data-model.md). Pure functions. */
import { getGuestCounts, getStatusMeta } from '../../data/eventsData';
import { parseDateKey, toDateKey } from '../../utils/journalDate';

export const UNTITLED_EVENT = 'Untitled event';

/** "Sat, Jan 16" from the saved calendar day (never shifted by the time zone), or '' when unreadable. */
export function eventDayText(date) {
  const d = parseDateKey(toDateKey(date));
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "Sat, Jan 16 · Place"; either part alone without "·"; '' when both are missing. */
export function eventDateAndPlace(event) {
  const day = eventDayText(event?.date);
  const place = typeof event?.location?.name === 'string' ? event.location.name.trim() : '';
  return [day, place].filter(Boolean).join(' · ');
}

export function eventTitleText(event) {
  const title = typeof event?.title === 'string' ? event.title.trim() : '';
  return title || UNTITLED_EVENT;
}

/** The pill's words, or null: host tabs show Published/Draft (none when cancelled); guests their answer. */
export function eventPillText(event, tab) {
  if (tab === 'my' || tab === 'drafts') {
    if (event?.status === 'cancelled') return null;
    return event?.status === 'draft' ? 'Draft' : 'Published';
  }
  return getStatusMeta(event?.rsvp || 'invited').label;
}

/** "N going" only above 0, else null. */
export function eventGoingText(event) {
  const { going } = getGuestCounts(event);
  return going > 0 ? `${going} going` : null;
}
