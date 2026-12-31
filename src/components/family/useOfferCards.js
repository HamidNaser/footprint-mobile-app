import { useState, useEffect, useRef } from 'react';
import { getEveryone } from '../../services/FamilyService';

/**
 * 066 FR-001: which offer cards show, and their names. A card that is busy or showing a result stays,
 * with the offer it started from, until its own Done/Close/OK -- whatever the offers read since say,
 * and even if that read failed. Cards keep the order they first appeared in.
 */
export function useOfferCards({ accessToken, offers, hidden, reloadKey }) {
  const [names, setNames] = useState({});
  const wanted = offers.filter((o) => o.count > 0 && !o.dismissed);
  const wantedKey = wanted.map((o) => o.personId).sort().join(',');
  useEffect(() => {
    if (!wantedKey) return undefined;
    let alive = true;
    getEveryone(accessToken)
      .then((rows) => {
        if (!alive) return;
        setNames(Object.fromEntries(rows.filter((r) => r.userId).map((r) => [r.userId, r])));
      })
      .catch(() => {}); // keep the names already known; a later reload or new person reads again
    return () => { alive = false; };
  }, [accessToken, wantedKey, reloadKey]);
  const [engaged, setEngaged] = useState({});
  const engagedIds = Object.keys(engaged).filter((id) => engaged[id]);
  const seen = useRef([]);
  [...wanted.map((o) => o.personId), ...engagedIds].forEach((id) => { if (!seen.current.includes(id)) seen.current.push(id); });
  const cards = [
    ...wanted.filter((o) => !engaged[o.personId]),
    ...engagedIds.map((id) => engaged[id]),
  ].sort((a, b) => seen.current.indexOf(a.personId) - seen.current.indexOf(b.personId)).filter((o) => names[o.personId] && (engaged[o.personId] || !hidden[o.personId]));
  return { cards, names, setEngaged };
}

export default useOfferCards;
