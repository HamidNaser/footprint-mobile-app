/**
 * 088 T003 -- the Requests screen's logic, moved out of Classic's RequestsScreen with its behaviour
 * unchanged: the three lists (For you, Sent, Declined), the Hub's own question lists beside them, the
 * counts, and every action (answer, withdraw, send again, accept later, remove, block, answer a
 * suggestion), with `agreeNotes`, `word_required` and the 404 handling. Navigation and the chosen
 * tab stay with the screen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getWaiting, respondFamily, respondFriend, getSent, getDeclined, withdraw, withdrawInvitation, acceptLater, remove, block, changeMyWord, letGo, sendAgain, confirmClaim, rejectClaim, confirmProposal, declineProposal,
} from '../services/RequestsService';
import { shareInvitation, senderNameOf } from '../components/requests/invitationShare';
import { acceptSuggestion, declineSuggestion } from '../services/FamilyService';
import { useBoxSuggestions } from './useBoxSuggestions';
import { useMemoryQuestionsSummary } from './useMemoryQuestionsSummary';
import { useSentMemoryQuestions } from './useSentMemoryQuestions';
import { clearFamilyTreeCache } from './useFamilyTree';
import { checkInvitation } from '../components/requests/blockRules';
import {
  INVITATION_ALREADY_OPENED_TEXT,
  suggestionErrorText,
} from '../components/requests/requestsWording';

export const isCarded = (item) => !item.type || item.type === 'request' || item.type === 'counter_question' || item.type === 'word_change' || item.type === 'claim';

export function useRequestsLists(accessToken, user) {
  const [items, setItems] = useState(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const [blockFailedId, setBlockFailedId] = useState(null);
  const [wordRequiredId, setWordRequiredId] = useState(null); // a word change whose answer needs my own word (T056)
  const [agreeNotes, setAgreeNotes] = useState([]); // answered, now waiting on the sender (FR-013)
  const [sent, setSent] = useState(null); // null = not loaded
  const [sentFailed, setSentFailed] = useState(false);
  const [sentNotice, setSentNotice] = useState(null); // why a Send again did nothing
  const [declined, setDeclined] = useState(null);
  const [declinedFailed, setDeclinedFailed] = useState(false);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  // The Hub's own memory-request questions (053, R9) -- read, and failing, independently of the
  // Users lists: pending joins "For you", the viewer's own put-off ones join "Declined".
  const hub = useMemoryQuestionsSummary(accessToken);

  // The asker's own sent Hub questions (053 T011 fix, US2 5, R9) -- read on its own.
  const sentMemory = useSentMemoryQuestions(accessToken);

  // 072 T027 (R10): suggested corrections to a hand-added box -- to answer as the adder, and the ones I sent.
  const suggestions = useBoxSuggestions(accessToken);
  const [suggestionBusy, setSuggestionBusy] = useState(null);
  const [suggestionNotes, setSuggestionNotes] = useState({}); // id -> plain sentence for a failed answer
  const answerSuggestion = useCallback(async (item, accept) => {
    if (suggestionBusy) return;
    setSuggestionBusy(item.id);
    setSuggestionNotes((prev) => ({ ...prev, [item.id]: null }));
    try {
      await (accept ? acceptSuggestion : declineSuggestion)(accessToken, item.id);
      if (mounted.current) suggestions.refresh();
    } catch (err) {
      if (!mounted.current) return;
      setSuggestionNotes((prev) => ({ ...prev, [item.id]: suggestionErrorText(err) }));
      // Answered elsewhere, or the box is gone: what is listed is out of date.
      if (err?.status === 404 || (err?.status === 409 && err.reason !== 'no_longer_fits')) suggestions.refresh();
    } finally {
      if (mounted.current) setSuggestionBusy(null);
    }
  }, [accessToken, suggestionBusy, suggestions]);

  const load = useCallback(async () => {
    setAgreeNotes([]);
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const list = await getWaiting(accessToken);
      if (mounted.current && mine === ticket.current) { setItems(list); setFailed(false); }
    } catch {
      if (mounted.current && mine === ticket.current) { setItems(null); setFailed(true); }
    }
  }, [accessToken]);

  const loadSent = useCallback(async () => {
    try {
      const list = await getSent(accessToken);
      if (mounted.current) { setSent(list); setSentFailed(false); }
    } catch {
      if (mounted.current) { setSent(null); setSentFailed(true); }
    }
  }, [accessToken]);

  const loadDeclined = useCallback(async () => {
    try {
      const list = await getDeclined(accessToken);
      if (mounted.current) { setDeclined(list); setDeclinedFailed(false); }
    } catch {
      if (mounted.current) { setDeclined(null); setDeclinedFailed(true); }
    }
  }, [accessToken]);

  useEffect(() => { load(); loadSent(); loadDeclined(); }, [load, loadSent, loadDeclined]);

  // One action on a Sent or Declined row: the row leaves on success (or when it is already gone: 404).
  const act = useCallback(async (item, run, setList, reload) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    const leave = () => setList((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    try {
      await run();
      if (mounted.current) leave();
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) { leave(); reload(); } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [busyId]);

  const doWithdraw = (item) => act(
    item,
    () => (item.type === 'invitation' ? withdrawInvitation(item.id, accessToken) : withdraw(item.id, accessToken)),
    setSent,
    loadSent,
  );
  // Send again (T053, FR-006b): a new link on the same entry, then the share list. The entry stays; the old link stops.
  const doSendAgain = async (item) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    setSentNotice(null);
    try {
      const link = await sendAgain(item.id, accessToken);
      if (mounted.current) {
        setBusyId(null);
        loadSent();
      }
      try { await shareInvitation(senderNameOf(user), link?.url); } catch { /* share list dismissed */ }
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) {
        setSentNotice(INVITATION_ALREADY_OPENED_TEXT);
        setSent((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
        loadSent();
      } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  };
  const doAcceptLater = (item, body) => {
    const { accept: _accept, ...word } = body || {};
    return act(item, () => acceptLater(item.id, word, accessToken), setDeclined, loadDeclined);
  };
  // Block (T034): the sender is blocked, and the card leaves the list it was in.
  const doBlock = useCallback(async (item, setList) => {
    if (busyId) return;
    setBusyId(item.id);
    setBlockFailedId(null);
    try {
      await block(item.from?.userId, accessToken);
      await clearFamilyTreeCache(); // 048 FR-017
      if (mounted.current) setList((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    } catch {
      if (mounted.current) setBlockFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId]);
  const blockProps = (item, setList) => ({
    onBlock: () => doBlock(item, setList),
    blockFailed: blockFailedId === item.id,
    checkInvitation: () => checkInvitation(accessToken),
  });
  const doRemove = (item) => act(item, () => remove(item.id, accessToken), setDeclined, loadDeclined);

  const answer = useCallback(async (item, body) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    const leave = () => setItems((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    try {
      let result;
      if (item.type === 'claim') {
        // Yes, that's them (body) or Not them (accept: false) (T065). A rejected person is never told.
        result = body?.accept === false ? await rejectClaim(item.id, accessToken) : await confirmClaim(item.id, body, accessToken);
      } else if (item.type === 'word_change') {
        // Confirm (a body, my own word once it was asked for) or Decline (accept: false): the other person's proposal (T056). item.id is the link.
        result = body?.accept === false ? await declineProposal(item.id, accessToken) : await confirmProposal(item.id, body, accessToken);
      } else if (item.type === 'counter_question') {
        // Change my word (body is the word) or Withdraw request (no body): the sender's two answers (T044).
        result = body ? await changeMyWord(item.id, body, accessToken) : await letGo(item.id, accessToken);
      } else {
        result = await (item.kind === 'family' ? respondFamily : respondFriend)(item.id, body, accessToken);
      }
      if (mounted.current) {
        if (result?.status === 'awaiting_sender') setAgreeNotes((prev) => [...prev, { id: item.id, name: item.from?.name }]);
        leave();
      }
    } catch (err) {
      if (!mounted.current) return;
      if (item.type === 'word_change' && err?.status === 400 && err?.code === 'word_required') setWordRequiredId(item.id);
      else if (err?.status === 404) { leave(); load(); } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId, load]);

  const cards = (items || []).filter(isCarded);

  // 053 R9: each tab's count folds in the Hub's own count, only once the Hub itself is readable
  // -- `hub.pendingCount`/`hub.notNow.length` are 0 while it is still loading or has failed.
  // 053 T011 fix (R9): Sent folds in the asker's own sent Hub questions only once that source is readable.
  const suggestionsToAnswer = suggestions.toAnswer;
  const suggestionsSent = suggestions.sent;
  const sentMemoryCount = sentMemory.status === 'ready' ? sentMemory.items.length : 0;
  const counts = {
    forYou: cards.length + hub.pendingCount + suggestionsToAnswer.length,
    sent: sent ? sent.length + sentMemoryCount + suggestionsSent.length : null, // null = not loaded
    declined: declined ? declined.length + hub.notNow.length : null,
  };

  return {
    items, cards, failed, load,
    sent, sentFailed, loadSent, sentNotice, setSentNotice,
    declined, declinedFailed, loadDeclined,
    busyId, failedId, wordRequiredId, agreeNotes,
    hub, sentMemory, suggestions, suggestionsToAnswer, suggestionsSent, suggestionBusy, suggestionNotes,
    counts,
    answer, answerSuggestion, doWithdraw, doSendAgain, doAcceptLater, doRemove, doBlock, blockProps,
    setItems, setSent, setDeclined,
  };
}
