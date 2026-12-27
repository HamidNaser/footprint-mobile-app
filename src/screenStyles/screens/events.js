/**
 * 096 T009: New Events plugs in here (084 contract `phone-plug-in.md`, 096 `events-new-phone.md`).
 *
 * `Screen` is today's events list (My events, Invites, Drafts) under the New palette and the New
 * parts; the event pages stay as they are, so there are no `routes`. `Preview` is the scaled
 * list with invented events.
 */
import NewEventsScreen from '../events/NewEventsScreen';
import NewEventsPreview from '../events/NewEventsPreview';

export default { Screen: NewEventsScreen, Preview: NewEventsPreview };
