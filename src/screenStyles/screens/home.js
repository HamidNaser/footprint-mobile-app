/**
 * 086 T010: New Home plugs in here (084 contract `phone-plug-in.md`, 086 plan "Plug-in and screen").
 *
 * `Screen` is the New Home (header "Aqrava", For You · Suggestions · To write); it opens no pages
 * of its own, so there are no `routes`. `Preview` is `NewHomePreview` (T023): the picker's 74 x 104
 * picture, with no navigator, request or timer.
 */
import NewHomeScreen from '../home/NewHomeScreen';
import NewHomePreview from '../home/NewHomePreview';

export default { Screen: NewHomeScreen, Preview: NewHomePreview };
