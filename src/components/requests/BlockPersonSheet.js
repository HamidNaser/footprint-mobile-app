/**
 * BlockPersonSheet (039 T034, FR-022) -- the Block confirmation for a connected person, opened by
 * Block in the ⋮ `PersonSheet` (Family and Friends). `target` is `{ userId, name, avatar }` or null.
 * Confirming blocks the account; `onBlocked()` then lets the screen reload (blocking ends the link).
 * Opens straight at the confirmation: the person menu already chose Block.
 */
import React from 'react';
import { useBlockAction } from './useBlockPerson';
import BlockSheet from './BlockSheet';
import { checkInvitation } from './blockRules';

export default function BlockPersonSheet({ target, accessToken, onBlocked, onClose }) {
  const { busy, failed, confirm } = useBlockAction({ target, accessToken, onBlocked, onClose });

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
