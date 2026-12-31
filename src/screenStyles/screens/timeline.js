/**
 * 094 T012: New Timeline plugs in here (084 contract `phone-plug-in.md`, 094 `timeline-phone.md`).
 *
 * `Screen` is today's `TimelineScreen` under the New palette and the New parts; its year and age
 * pages stay inside it, so there are no `routes`. `Preview` is the scaled Generations tab with
 * invented people and years.
 */
import NewTimelineScreen from '../timeline/NewTimelineScreen';
import NewTimelinePreview from '../timeline/NewTimelinePreview';

export default { Screen: NewTimelineScreen, Preview: NewTimelinePreview };
