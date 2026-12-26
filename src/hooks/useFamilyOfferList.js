import { useState, useEffect, useCallback, useRef } from 'react';
import { getFamilyOffers } from '../services/FamilyOfferService';

/**
 * 066: who lacks older memories the viewer saved to Family. A failed read gives no offers (no card,
 * no count -- never a guess). `reload` reads them again.
 */
export function useFamilyOfferList(accessToken, reloadKey) {
  const [offers, setOffers] = useState([]);
  const [failed, setFailed] = useState(false); // the read could not be made: say so, never "nothing to share"
  const [again, setAgain] = useState(0);
  const pendingReloads = useRef([]);
  useEffect(() => {
    let alive = true;
    const settle = () => {
      const waiting = pendingReloads.current;
      pendingReloads.current = [];
      waiting.forEach((resolve) => resolve());
    };
    getFamilyOffers(accessToken)
      .then((found) => { if (alive) { setOffers(Array.isArray(found) ? found : []); setFailed(false); } })
      .catch(() => { if (alive) { setOffers([]); setFailed(true); } })
      .finally(() => { if (alive) settle(); });
    return () => { alive = false; };
  }, [accessToken, reloadKey, again]);
  // Reads again; resolves when that read is over (whether it worked or not).
  const reload = useCallback(() => new Promise((resolve) => {
    setAgain((n) => n + 1);
    pendingReloads.current.push(resolve);
  }), []);
  return [offers, reload, failed];
}

export default useFamilyOfferList;
