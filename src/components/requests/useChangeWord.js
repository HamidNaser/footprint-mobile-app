/**
 * 088 T004 -- ChangeWordSheet's logic, moved out with its behaviour unchanged: the word choice, an own word, asking
 * the other person (`proposeWord`), the waiting proposal and Withdraw. The Classic sheet and New's inline
 * change-word both use it.
 */

import { useEffect, useRef, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { proposeWord, withdrawProposal } from '../../services/RequestsService';
import { FAMILY_WORD_CHOICES } from './requestsWording';

export const ELSE = 'else';

export function useChangeWord({ target, accessToken, pending, onProposed, onClose }) {
  const [choice, setChoice] = useState(null);
  const [own, setOwn] = useState('');
  const [waiting, setWaiting] = useState(null); // the word of a proposal that waits
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // 049 T015 (FR-007): held while it holds a typed word not yet sent, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!target && own.trim().length > 0, 'typing');
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    setChoice(null); setOwn(''); setBusy(false); setFailed(false);
    setWaiting(pending?.word ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.linkId, pending?.word]);

  const ownTrimmed = own.trim();
  const chosen = FAMILY_WORD_CHOICES.find((c) => c.relationship === choice);
  const canAsk = !busy && (choice === ELSE ? ownTrimmed.length > 0 : !!chosen);

  const ask = async () => {
    if (!canAsk) return;
    const body = choice === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship };
    setBusy(true);
    setFailed(false);
    try {
      await proposeWord(target.linkId, body, accessToken);
      if (!mounted.current) return;
      const word = choice === ELSE ? ownTrimmed : chosen.word;
      setWaiting(word);
      onProposed?.(target, word);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const withdraw = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await withdrawProposal(target.linkId, accessToken);
      if (mounted.current) onClose?.();
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return { choice, setChoice, own, setOwn, waiting, busy, failed, canAsk, ask, withdraw };
}
