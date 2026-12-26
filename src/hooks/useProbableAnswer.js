import { useState } from 'react';
import { answerProbable } from '../services/FamilyService';

/**
 * 072 T021 (FR-006): answering a "probably" relative. A tick or cross is sent to the server and the
 * family is read again by the tree hook (`familyChanged`); a refused or offline answer leaves the box
 * where it is and says so.
 */
export function useProbableAnswer(accessToken, memberId) {
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [failure, setFailure] = useState(null);

  const send = async (answer, chosen) => {
    setBusy(true);
    setFailure(null);
    try {
      await (answer === 'confirmed'
        ? answerProbable(accessToken, memberId, 'confirmed', chosen)
        : answerProbable(accessToken, memberId, 'dismissed'));
      setChoosing(false);
    } catch (e) {
      setFailure(e?.offline
        ? 'A connection is needed to answer this. Nothing was saved.'
        : "Couldn't save your answer. Nothing was changed, try again.");
    } finally {
      setBusy(false);
    }
  };

  return { busy, choosing, failure, send, setChoosing, setFailure };
}

export default useProbableAnswer;
