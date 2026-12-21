/**
 * Requests Service (039 T022)
 *
 * The caller's own relationship requests from the Users API (contracts/users-requests-api.md):
 * the Home summary, the Waiting for you list, answering a family or friend request, and
 * dismissing a "confirmed" note. The same calls as the web's requestsService.
 * Every call acts for the caller only. Failures reject with `status` and `code`.
 */

import { API_CONFIG } from '../config/api.config';
import { notifyWaitingChanged } from './waitingChanged';
import { notifyFamilyChanged } from './familyChanged';

const USERS = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/users/me`;

async function request(url, accessToken, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });

  if (response.ok) {
    if (response.status === 204) return null;
    return response.json().catch(() => ({}));
  }

  const data = await response.json().catch(() => ({}));
  const err = new Error(data?.message || `Request failed (${response.status})`);
  err.status = response.status;
  err.code = data?.code ?? null;
  throw err;
}

const post = (url, body, accessToken) =>
  request(url, accessToken, { method: 'POST', body: JSON.stringify(body ?? {}) });

/**
 * A write that changes what waits for the caller (SC-006): once the server takes it -- or answers 404, the item being
 * already gone -- every waiting count is told to read again. A refused write changed nothing and tells nobody.
 */
async function changing(write) {
  try {
    const result = await write;
    notifyWaitingChanged();
    return result;
  } catch (err) {
    if (err?.status === 404) notifyWaitingChanged();
    throw err;
  }
}

/**
 * 072: `changing` for a write that changes who is in the family tree. Once the server has taken it the mounted
 * tree reads again (US1.4); a failed write -- and a 404, nothing happened -- tells the tree nothing.
 */
async function changingFamily(write) {
  const result = await changing(write);
  notifyFamilyChanged();
  return result;
}

/** For Home: `{ waitingCount, newest, confirmedNotes }`, each always present. */
export async function getSummary(accessToken) {
  const data = await request(`${USERS}/requests/summary`, accessToken);
  return {
    waitingCount: Number.isFinite(data?.waitingCount) ? data.waitingCount : 0,
    newest: Array.isArray(data?.newest) ? data.newest : [],
    confirmedNotes: Array.isArray(data?.confirmedNotes) ? data.confirmedNotes : [],
  };
}

/** Everything waiting for the caller. */
export async function getWaiting(accessToken) {
  const data = await request(`${USERS}/requests/waiting`, accessToken);
  return Array.isArray(data) ? data : [];
}

/**
 * Answers a family request. `body` is `{ accept, relationship?, customLabel? }` (a word is needed to accept).
 * Resolves `{ status: 'connected' | 'awaiting_sender' | 'declined' }`.
 */
export function respondFamily(id, body, accessToken) {
  // Only an acceptance changes the tree; a decline changes nothing on it.
  const write = post(`${USERS}/family/invitations/${encodeURIComponent(id)}/respond`, body, accessToken);
  return body?.accept === false ? changing(write) : changingFamily(write);
}

/** Answers a friend request. `body` is `{ accept, category?, customCategory? }`. Resolves `{ status }`. */
export function respondFriend(id, body, accessToken) {
  return changing(post(`${USERS}/friends/requests/${encodeURIComponent(id)}/respond`, body, accessToken));
}

/** Dismisses a "confirmed" note on Home. */
export async function dismissNote(linkId, accessToken) {
  await post(`${USERS}/requests/notes/${encodeURIComponent(linkId)}/dismiss`, null, accessToken);
}

const list = async (url, accessToken) => {
  const data = await request(url, accessToken);
  return Array.isArray(data) ? data : [];
};

/** What the caller sent and is still waiting on: only a typed ID, "Invitation" or "Request" -- never a name or address. */
export const getSent = (accessToken) => list(`${USERS}/requests/sent`, accessToken);

/** Requests the caller declined and may still accept or remove. */
export const getDeclined = (accessToken) => list(`${USERS}/requests/declined`, accessToken);

/** The sender takes back a `type: id` or `request` item. */
export async function withdraw(id, accessToken) {
  await post(`${USERS}/requests/${encodeURIComponent(id)}/withdraw`, null, accessToken);
}

/** The sender takes back a `type: invitation` item (the invitation record is deleted). */
export async function withdrawInvitation(id, accessToken) {
  await request(`${USERS}/invitations/${encodeURIComponent(id)}`, accessToken, { method: 'DELETE' });
}

/** Accepts a declined request. `body` is `{ relationship?, customLabel?, category? }`. A request that has expired answers 404. */
export async function acceptLater(id, body, accessToken) {
  await changingFamily(post(`${USERS}/requests/${encodeURIComponent(id)}/accept-later`, body, accessToken));
}

/** Hides a declined request from the caller's list. */
export async function remove(id, accessToken) {
  await changing(post(`${USERS}/requests/${encodeURIComponent(id)}/remove`, null, accessToken));
}

/**
 * The sender answers a counter-question with a fitting word: `{ relationship?, customLabel? }`
 * (required when the sender chose no word). Resolves `{ status }`; a word that does not fit rejects.
 */
export function changeMyWord(id, body, accessToken) {
  return changingFamily(post(`${USERS}/requests/${encodeURIComponent(id)}/change-my-word`, body, accessToken));
}

/** The sender ends a counter-question (Withdraw request); the other person is not told. */
export async function letGo(id, accessToken) {
  await changingFamily(post(`${USERS}/requests/${encodeURIComponent(id)}/let-go`, null, accessToken));
}

/** Blocks a person (idempotent). Also stops the caller's invitations meant for or opened by them. */
export async function block(userId, accessToken) {
  await changing(post(`${USERS}/blocks/${encodeURIComponent(userId)}`, null, accessToken));
}

/** Lifts a block; the two are strangers again. */
export async function unblock(userId, accessToken) {
  await request(`${USERS}/blocks/${encodeURIComponent(userId)}`, accessToken, { method: 'DELETE' });
}

/** The people the caller blocked: `[ { userId, name, avatarUrl, blockedAt } ]`. */
export const getBlocks = (accessToken) => list(`${USERS}/blocks`, accessToken);

/**
 * Sends a family request. `body` is `{ relatedUserIdentifier, relationship?, customLabel?, notes? }`: an exact
 * email address or FootPrint ID. Resolves `{ status: 'sent', invitation? }` (an invitation only for an email);
 * rejects with `code` self, already_connected, too_many_waiting, too_many_requests or relationships_unavailable.
 */
export async function sendFamily(body, accessToken) {
  const result = await post(`${USERS}/family`, body, accessToken);
  notifyFamilyChanged(); // 072 US6.4: adding a removed link back; the tree reads the server's answer again
  return result;
}

/** Sends a friend request. `body` is `{ friendIdentifier, category?, customCategory?, nickname?, notes? }`. Same answers as `sendFamily`. */
export function sendFriend(body, accessToken) {
  return post(`${USERS}/friends`, body, accessToken);
}

/**
 * Makes an invitation link (Send invitation). `body` is `{ kind, relationship?, customLabel?, category? }`.
 * Resolves `{ code, url, expiresAt }`; rejects with `code` too_many_waiting, too_many_requests or relationships_unavailable.
 */
export function createLink(body, accessToken) {
  return post(`${USERS}/invitations/link`, body, accessToken);
}

/** Send again on an invitation nobody opened: a new link on the same entry, the old one stops. Resolves `{ code, url, expiresAt }`; 404 when it can no longer be sent again. */
export function sendAgain(id, accessToken) {
  return post(`${USERS}/invitations/${encodeURIComponent(id)}/send-again`, null, accessToken);
}

/** The inviter says "yes, that's them" to someone who opened their link. `body` is `{ relationship?, customLabel? }` (required for a family link with no word: 400 word_required). */
export function confirmClaim(id, body, accessToken) {
  return changingFamily(post(`${USERS}/invitations/${encodeURIComponent(id)}/confirm`, body, accessToken));
}

/** The inviter says "not them". The person who opened the link is never told. */
export async function rejectClaim(id, accessToken) {
  await changing(post(`${USERS}/invitations/${encodeURIComponent(id)}/reject`, null, accessToken));
}

const familyLink = (linkId) => `${USERS}/family/${encodeURIComponent(linkId)}`;

/** Proposes a new word for the caller's own side of a confirmed family link: `{ relationship, customLabel? }`. Nothing changes until the other person confirms. */
export function proposeWord(linkId, body, accessToken) {
  return post(`${familyLink(linkId)}/propose`, body, accessToken);
}

/**
 * Confirms the other side's proposal. `body` is `{ relationship?, customLabel? }`: the caller's own word, needed
 * when theirs no longer fits (without one: rejects `400 word_required`, nothing changes).
 */
export function confirmProposal(linkId, body, accessToken) {
  return changingFamily(post(`${familyLink(linkId)}/proposal/confirm`, body, accessToken));
}

/** Quietly declines a proposal; the proposer is not told. */
export async function declineProposal(linkId, accessToken) {
  await changing(post(`${familyLink(linkId)}/proposal/decline`, null, accessToken));
}

/** The proposer takes a proposal back. */
export async function withdrawProposal(linkId, accessToken) {
  await post(`${familyLink(linkId)}/proposal/withdraw`, null, accessToken);
}

/**
 * The caller's confirmed family link to a person: `{ id, proposedRelationship, proposedCustomLabel }` (the last two are
 * the caller's own waiting proposal, ruling W-3), or `null` when there is none. Rejects when the links cannot be
 * read, so a caller fails closed rather than guessing.
 */
export async function findFamilyLink(userId, accessToken) {
  const data = await request(`${USERS}/family?status=Accepted`, accessToken);
  const links = Array.isArray(data?.links) ? data.links : [];
  const link = links.find((l) => l?.relatedUser?.id === userId);
  return link
    ? { id: link.id, proposedRelationship: link.proposedRelationship ?? null, proposedCustomLabel: link.proposedCustomLabel ?? null }
    : null;
}

/** The id of the caller's confirmed friend link to a person (`null` when there is none); rejects when the links cannot be read. */
export async function findFriendLinkId(userId, accessToken) {
  const data = await request(`${USERS}/friends?status=Accepted`, accessToken);
  const links = Array.isArray(data?.links) ? data.links : [];
  return links.find((l) => l?.friend?.id === userId)?.id ?? null;
}
