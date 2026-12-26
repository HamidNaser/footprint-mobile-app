/**
 * 088 T004 -- RemoveSheet's logic, moved out with its behaviour unchanged: the steps (why, sure, done), the two
 * reasons, busy / failed, and the done line. `onRemove(reason)` does the removing (the screen's own call, which
 * is where the change signals fire) and resolves to the server's answer. The Classic sheet and New's inline
 * remove both use it.
 */

import { useEffect, useState } from 'react';
import {
  REMOVED_ENDED_DONE,
  REMOVED_WRONG_PERSON_DONE,
  removedStillConnected,
} from './requestsWording';

export function useRemovePerson({ visible = true, name, onRemove }) {
  const [step, setStep] = useState('why'); // why | sure | done
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [doneLine, setDoneLine] = useState('');

  useEffect(() => {
    if (visible) { setStep('why'); setBusy(false); setFailed(false); setDoneLine(''); }
  }, [visible]);

  const send = async (reason) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await onRemove?.(reason);
      const still = result?.stillConnected;
      setDoneLine(
        reason === 'wrong_person'
          ? REMOVED_WRONG_PERSON_DONE
          : still === 'family' || still === 'friend'
            ? removedStillConnected(name, still)
            : REMOVED_ENDED_DONE,
      );
      setStep('done');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return { step, setStep, busy, failed, doneLine, send };
}
