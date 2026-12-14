/**
 * BlockPersonSheet (039 T034, FR-022) -- the Block confirmation for a connected person, opened by
 * Block in the ⋮ `PersonSheet` (Family and Friends). `target` is `{ userId, name, avatar }` or null.
 * Confirming blocks the account; `onBlocked()` then lets the screen reload (blocking ends the link).
 * Opens straight at the confirmation: the person menu already chose Block.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { block } from '../../services/RequestsService';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';
import BlockSheet from './BlockSheet';
import { checkInvitation } from './blockRules';

export default function BlockPersonSheet({ target, accessToken, onBlocked, onClose }) {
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

  return (
    <BlockSheet
      visible={!!target}
      startAt="confirm"
      name={target?.name}
      avatar={target?.avatar}
      checkInvitation={() => checkInvitation(accessToken)}
      busy={busy}
      failed={failed}
      onConfirm={confirm}
      onClose={onClose}
    />
  );
}
