/**
 * Answers to an invitation that the Hub has not received yet (the phone was offline).
 *
 * Lives outside any screen so that pressing Back does not lose an answer the screen said would be
 * tried again. One entry per event id, the latest answer wins; the entry remembers the answer the
 * Hub last confirmed (`previous`), so a refusal on a later try reverts to the real one.
 * Sent again when the phone reconnects and when the event is next opened.
 */
import { EventsApi } from '../api';
import { isOffline } from '../utils/isOffline';

const pending = new Map(); // eventId -> { status, previous, userId }
const inflight = new Set();
const listeners = new Set();
let stopWatching = null;
let owner = null; // id of the person signed in now; AuthContext keeps it current

const notify = (change) => listeners.forEach((fn) => fn(change));

export function subscribeToAnswers(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const pendingAnswerFor = (eventId) => pending.get(eventId) || null;

function watchConnection() {
  if (stopWatching) return;
  try {
    // Required here, not at the top: a suite that never mocks NetInfo must still load this file.
    const NetInfo = require('@react-native-community/netinfo').default;
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state?.isConnected && state?.isInternetReachable !== false) flushAllAnswers();
    });
    stopWatching = typeof unsubscribe === 'function' ? unsubscribe : () => {};
  } catch {
    stopWatching = null; // no connectivity source: the next open still sends it
  }
}

function unwatchIfIdle() {
  if (pending.size === 0 && stopWatching) {
    stopWatching();
    stopWatching = null;
  }
}

/** Sends the pending answer for one event. Resolves once the outcome has been announced. */
export async function flushAnswer(eventId) {
  const entry = pending.get(eventId);
  if (!entry || inflight.has(eventId)) return;
  if (entry.userId !== owner) {
    if (owner == null) {
      // Nobody signed in: hold it for them, and say it is not sent so the screen shows that.
      notify({ type: 'offline', eventId });
      return;
    }
    // Somebody else's answer must never go out with this person's sign-in.
    pending.delete(eventId);
    unwatchIfIdle();
    return;
  }
  inflight.add(eventId);
  const { status, previous } = entry;
  try {
    const event = await EventsApi.rsvpEvent(eventId, status);
    if (pending.get(eventId) === entry) {
      pending.delete(eventId);
      notify({ type: 'sent', eventId, event });
    } // else a newer answer is waiting: it announces its own outcome
  } catch (err) {
    if (isOffline(err)) {
      notify({ type: 'offline', eventId });
    } else {
      if (pending.get(eventId) === entry) {
        pending.delete(eventId);
        notify({ type: 'refused', eventId, previous, error: err });
      }
    }
  } finally {
    inflight.delete(eventId);
    unwatchIfIdle();
    // A newer answer arrived while this one was on its way: send that one too.
    const newer = pending.get(eventId);
    if (newer && newer !== entry) flushAnswer(eventId);
  }
}

export function flushAllAnswers() {
  return Promise.all([...pending.keys()].map(flushAnswer));
}

/** Records an answer and tries to send it now. `previous` is the answer shown before this tap. */
export function submitAnswer(eventId, status, previous) {
  const earlier = pending.get(eventId);
  pending.set(eventId, { status, previous: earlier ? earlier.previous : previous, userId: owner });
  watchConnection();
  return flushAnswer(eventId);
}

/** Who is signed in now (null when nobody is). Called by AuthContext whenever that changes. */
export function setAnswerOwner(userId) {
  owner = userId ?? null;
}

/** Sign-out: forget every unsent answer and stop listening for the connection. */
export function clearPendingAnswers() {
  pending.clear();
  inflight.clear();
  if (stopWatching) stopWatching();
  stopWatching = null;
}

/** For tests. */
export function resetPendingAnswers() {
  clearPendingAnswers();
  owner = null;
}
