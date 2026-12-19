/** 069 -- which mark an event carries for the person looking at it (texts live in eventWording.js). */
import { EVENT_MARK_NEW, EVENT_MARK_CHANGED, EVENT_MARK_CANCELLED } from './eventWording';

/**
 * The mark an event carries for the person looking at it, or null. Precedence (FR-007):
 * Cancelled (from `status`, which a guest taken off the event also sees) > New > Changed.
 * `mark` is the caller's own and is never set for the host; the host is also ignored here
 * so New and Changed can never show on their own event.
 */
export const eventMarkText = (event) => {
  if (!event) return null;
  if (event.status === 'cancelled') return EVENT_MARK_CANCELLED;
  if (event.tab === 'my' || event.tab === 'drafts') return null;
  if (event.mark === 'new') return EVENT_MARK_NEW;
  if (event.mark === 'changed') return EVENT_MARK_CHANGED;
  return null;
};
