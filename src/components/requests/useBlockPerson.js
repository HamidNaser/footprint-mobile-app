/**
 * 088 T004 -- the Block confirmation's logic, moved out with its behaviour unchanged. `useBlockPerson` is what
 * BlockSheet used to hold itself: the step (menu, confirm), the Sent by you reminder check, and when Block is
 * available (held until that check answers). `useBlockAction` is what BlockPersonSheet held: blocking the account,
 * dropping the saved family-tree copy, then closing and telling the screen. The Classic sheets and New's inline
 * block use them.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { block } from '../../services/RequestsService';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';

export function useBlockPerson({ visible = true, startAt = 'menu', checkInvitation, busy = false }) {
  const [step, setStep] = useState(startAt);
  const [checked, setChecked] = useState(false);
  const [reminder, setReminder] = useState(false);

  useEffect(() => {
    if (visible) { setStep(startAt); setChecked(false); setReminder(false); }
  }, [visible, startAt]);

  const confirming = visible && step === 'confirm';
  useEffect(() => {
    if (!confirming) return undefined;
    let live = true;
    setChecked(false);
    Promise.resolve(checkInvitation ? checkInvitation() : false)
      .catch(() => false)
      .then((yes) => { if (live) { setReminder(yes === true); setChecked(true); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirming]);

  return { step, setStep, reminder, canConfirm: checked && !busy };
}

export function useBlockAction({ target, accessToken, onBlocked, onClose }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => { setBusy(false); setFailed(false); }, [target?.userId]);

  const confirm = useCallback(async () => {
    if (!target?.userId || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await block(target.userId, accessToken);
      // 048 FR-017: a tree box linked to a blocked person shows the typed name only -- drop the saved copy.
      await clearFamilyTreeCache();
      if (!mounted.current) return;
      onClose?.();
      onBlocked?.(target);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [target, accessToken, busy, onClose, onBlocked]);

  return { busy, failed, confirm };
}
