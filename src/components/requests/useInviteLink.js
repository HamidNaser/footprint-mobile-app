/**
 * 088 T004 -- InviteLinkSheet's logic, moved out with its behaviour unchanged: the optional word (or friend category),
 * when Send invitation is available, making the link and opening the share list. The Classic sheet and New's
 * invite step 2 both use it.
 */

import { useEffect, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { createLink } from '../../services/RequestsService';
import { shareInvitation } from './invitationShare';

export const ELSE = 'else';

export function useInviteLink({ visible = true, kind = 'family', accessToken, senderName, onClose }) {
  const family = kind !== 'friend';
  const [choice, setChoice] = useState(null); // a relationship, a category, ELSE, or null
  const [ownWord, setOwnWord] = useState('');
  // 049 T015 (FR-007): held while it holds a typed word not yet used, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible && ownWord.trim().length > 0, 'typing');
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setChoice(null); setOwnWord(''); setBusy(false); setErrorCode(null); setFailed(false);
  }, [visible, kind]);

  const ownTrimmed = ownWord.trim();
  const ready = choice !== ELSE || ownTrimmed.length > 0;

  const make = async (picked) => {
    if (busy) return;
    setBusy(true); setFailed(false); setErrorCode(null);
    const body = { kind: family ? 'family' : 'friend' };
    if (picked === ELSE && ownTrimmed) { body.relationship = 'Other'; body.customLabel = ownTrimmed; }
    else if (picked && family) body.relationship = picked;
    else if (picked) body.category = picked;
    let link;
    try {
      link = await createLink(body, accessToken);
    } catch (err) {
      setErrorCode(err?.code ?? null); setFailed(true); setBusy(false);
      return;
    }
    setBusy(false);
    try {
      await shareInvitation(senderName, link.url);
    } catch {
      // The share list was dismissed or unavailable: the link exists and shows under Sent by you.
    }
    onClose?.();
  };

  return { family, choice, setChoice, ownWord, setOwnWord, busy, errorCode, failed, ready, make };
}
