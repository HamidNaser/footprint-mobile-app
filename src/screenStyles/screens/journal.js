/**
 * 090 T011: New Journal plugs in here (084 contract `phone-plug-in.md`, 090 `journal-screen.md`).
 *
 * `Screen` is today's `JournalScreen` under the New look (`NewJournalScreen`); it opens no pages
 * of its own, so there are no `routes`. `Preview` is the scaled Today tab with invented memories.
 */
import Screen from '../journal/NewJournalScreen';
import Preview from '../journal/NewJournalPreview';

export default { Screen, Preview };
