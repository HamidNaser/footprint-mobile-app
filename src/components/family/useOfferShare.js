import { useState, useCallback, useEffect } from 'react';
import { shareAll, shareSome, dismissOffer } from '../../services/FamilyOfferService';
import { shareFailureWords } from './shareFailureWords';

/**
 * 088 T016: the offer card's share logic (066 T018), moved out of `FamilyOfferCard` unchanged so the
 * New card draws the same phases, counts, failures and requests. phase: offer | busy | shared |
 * problem | dismissed.
 */
export function useOfferShare({ offer, name, accessToken, onShared, onEngaged }) {
  // Once sharing starts the card keeps the count it started with, whatever a reload says later.
  const [startTotal, setStartTotal] = useState(null);
  const total = startTotal ?? offer.count;
  // phase: offer | busy | shared | problem | dismissed
  const [phase, setPhase] = useState('offer');
  const [shared, setShared] = useState(0);
  const [failedIds, setFailedIds] = useState(null); // null: continue with no ids
  const [notice, setNotice] = useState(null);
  const [unfinished, setUnfinished] = useState(0); // left over when a run stopped early

  // Tell the screen when this card has something to read, so it keeps the card until Done.
  useEffect(() => { onEngaged?.(phase === 'offer' ? null : offer); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback((totalShared, ids, remaining = 0) => {
    setShared(totalShared);
    setUnfinished(remaining);
    setFailedIds(ids);
    setNotice(null);
    setPhase(ids && ids.length === 0 && totalShared >= total ? 'shared' : 'problem');
    onShared?.();
  }, [total, onShared]);

  const run = useCallback(async (retryIds) => {
    setStartTotal((t) => t ?? offer.count);
    setPhase('busy');
    const before = shared;
    try {
      const result = retryIds
        ? await shareSome(offer.personId, retryIds, accessToken)
        : await shareAll(offer.personId, accessToken);
      const now = before + result.shared;
      // Nothing failed outright, but the loop may have stopped early: that is still a problem.
      finish(now, result.failedIds.length === 0 && now < total ? null : result.failedIds, result.remaining ?? 0);
    } catch (error) {
      const got = error?.shared ?? 0;
      if (got > 0) {
        finish(before + got, retryIds ? retryIds.filter((id) => !error.sharedIds?.includes(id)) : null);
      } else {
        setNotice(shareFailureWords(error, name));
        if (before === 0) setStartTotal(null); // nothing happened: follow the live count again
        setPhase(before > 0 ? 'problem' : 'offer');
      }
    }
  }, [offer.personId, offer.count, accessToken, shared, total, finish, name]);

  const dismiss = useCallback(async () => {
    try {
      await dismissOffer(offer.personId, accessToken);
      setNotice(null);
      setPhase('dismissed');
    } catch {
      setNotice('Could not save that. Check your connection and try again.');
    }
  }, [offer.personId, accessToken]);

  return { phase, total, shared, failedIds, notice, unfinished, run, dismiss };
}

export default useOfferShare;
