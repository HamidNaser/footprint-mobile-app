/**
 * 088 T004 -- AddSomeoneSheet's logic, moved out with its behaviour unchanged: the form (email or FootPrint ID, the
 * family word, an own word), when Send request is available, what it sends, and the sent / failed answers.
 * The Classic sheet and New's inline invite both use it, so the two send exactly alike.
 */

import { useEffect, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { sendFamily, sendFriend } from '../../services/RequestsService';
import { shareInvitation } from './invitationShare';

export const ELSE = 'else';

const isEmail = (identifier) => identifier.includes('@');

export function useAddSomeone({ visible = true, kind = 'family', accessToken, senderName, onSendInvitation }) {
  const family = kind !== 'friend';
  const [identifier, setIdentifier] = useState('');
  const [word, setWord] = useState(null); // a relationship name, ELSE, or null
  const [ownWord, setOwnWord] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(null); // { email, url }
  // 049 T015 (FR-007): held while it holds typed words not yet sent, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible && (identifier.trim().length > 0 || ownWord.trim().length > 0), 'typing');

  useEffect(() => {
    setIdentifier(''); setWord(null); setOwnWord(''); setListOpen(false);
    setSending(false); setErrorCode(null); setFailed(false); setSent(null);
  }, [visible, kind]);

  const trimmed = identifier.trim();
  const email = isEmail(trimmed);
  const ownTrimmed = ownWord.trim();
  const wordReady = word === ELSE ? ownTrimmed.length > 0 : word !== null;
  // The word is optional for an email (FR-012a) and needed for an ID send; a friend has none.
  const ready = trimmed.length > 0 && (!family || email || wordReady);
  const disabled = sending || !ready;

  const choose = (value) => { setWord(value); setListOpen(false); };
  const toggleList = () => setListOpen((o) => !o);

  const send = async () => {
    if (disabled) return;
    setSending(true);
    setFailed(false);
    setErrorCode(null);
    try {
      let answer;
      if (family) {
        const body = { relatedUserIdentifier: trimmed };
        if (word === ELSE && ownTrimmed) { body.relationship = 'Other'; body.customLabel = ownTrimmed; }
        else if (word) body.relationship = word;
        answer = await sendFamily(body, accessToken);
      } else {
        answer = await sendFriend({ friendIdentifier: trimmed }, accessToken);
      }
      setSent({ email, url: answer?.invitation?.url ?? null });
    } catch (err) {
      setErrorCode(err?.code ?? null);
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const invite = () => onSendInvitation?.(kind);
  // After an email send the answer already carries a link: share that one rather than make a second (T053).
  const inviteSent = () => {
    if (!sent?.url) { invite(); return; }
    Promise.resolve(shareInvitation(senderName, sent.url)).catch(() => {});
  };

  return {
    family, identifier, setIdentifier, word, ownWord, setOwnWord, listOpen, toggleList, choose,
    sending, errorCode, failed, sent, disabled, send, invite, inviteSent,
  };
}
