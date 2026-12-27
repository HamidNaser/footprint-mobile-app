/**
 * 094 T019: Classic's dark-blue Timeline colours on White, the values New White must never draw
 * (SC-004, US3-1). One definition, read by the palette guard (`__tests__/newTimelinePalette.test.js`)
 * and the page render tests (`screenStyles/timeline/__tests__/newPages.test.js`). Not a test file.
 *
 *   classicTimelineDarkBlue()                       -> Set of lower-case values
 *   classicTimelineDarkBlue({ except: [roles] })    -> the same without those roles' values
 *
 * A Classic dark blue is any `timeline*` role whose White value has relative luminance under 0.1,
 * plus the calendar's picked blue. `except` leaves out roles kept on purpose (the media stage,
 * `timelineMedia`, is near-black and stays in New, FR-019).
 */
import { palettes, roles } from '../palettes';
import { relativeLuminance } from '../journalLook';

export const isClassicTimelineDarkBlue = (role) => role.startsWith('timeline')
  && relativeLuminance(palettes.white[role]) < 0.1;

export function classicTimelineDarkBlue({ except = [] } = {}) {
  const darkRoles = [...roles.filter(isClassicTimelineDarkBlue), 'calendarPicked'];
  return new Set(darkRoles
    .filter((r) => !except.includes(r))
    .map((r) => String(palettes.white[r]).toLowerCase()));
}
