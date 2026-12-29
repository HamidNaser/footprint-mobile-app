/**
 * 098 follow-up (098-Q1): where a guessed place came from, for the note under the guess row.
 *
 * <p>
 * The guess carries `fromEntryId` and `minutesApart` only. The time shown is the lending memory's
 * own `timeOfDay`, or else the moment its position was taken (`location.capturedAt`, read on the
 * phone's own clock). `minutesApart` has no sign, so "earlier"/"later" comes from comparing that
 * time with this memory's own `timeOfDay` -- and is given only when the two really are that far
 * apart. A position's instant and a typed time of day can sit on different clocks (097's contract,
 * "Known limit"), and then only the time is said.
 * </p>
 */
import { timeOfDayFromWire } from '../../utils/timeOfDay';

// "00:00" counts as no time at all, the Hub's own rule.
function typedTime(entry) {
  const time = timeOfDayFromWire(entry?.timeOfDay);
  return time && (time.hour || time.minute) ? time : null;
}

function capturedTime(entry) {
  const at = new Date(entry?.location?.capturedAt || NaN);
  return Number.isNaN(at.getTime()) ? null : { hour: at.getHours(), minute: at.getMinutes() };
}

const minutesOf = (time) => time.hour * 60 + time.minute;

export function locationGuessSource(guess, ownEntry, fromEntry) {
  const time = typedTime(fromEntry) || capturedTime(fromEntry);
  if (!time) return null;

  const own = typedTime(ownEntry);
  const difference = own ? minutesOf(time) - minutesOf(own) : null;
  const agrees = own !== null && Math.abs(Math.abs(difference) - guess?.minutesApart) <= 1;

  return {
    time,
    minutesApart: agrees ? guess.minutesApart : null,
    direction: agrees ? (difference < 0 ? 'earlier' : 'later') : null,
  };
}
