/**
 * useAskablePeople (053 T005, US1) -- who can be asked for a memory.
 *
 * "Who should we ask?" offers every current family member and friend, those with a memory
 * already at this place first (spec decision 1, contracts/screens.md). It is built on the
 * same two requests the Family and Friends screens already make --
 * `FamilyService.getFamilyTree` and `SocialService.getFriends` -- rather than inventing a
 * second way to read who is family or friends; both already fail closed against 048
 * (blocked, removed and hidden people never come back from either).
 *
 * **Fails closed (FR-003).** If either request fails, for any reason, the list is `null` --
 * never the half that did load -- and `error` is set so the screen can say "Couldn't load
 * your family and friends." with Try again. There is no cache and no partial list: unlike
 * `useFamilyTree` (which keeps a previous answer on screen while a background refresh
 * fails), asking is also a decision about who gets a new question, so a stale or partial
 * answer here is the one failure mode with no safe side.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { getFamilyTree } from '../services/FamilyService';
import { getFriends } from '../services/SocialService';

const byName = (a, b) => (a.name || '').localeCompare(b.name || '');

/**
 * Account ids that already have a memory at this place, any year (adaptPlace/adaptPlaceDetail
 * in PlacesApi.js carry `years[].people[].userId` and `.memoryCount`). Takes either the list
 * shape (`PlaceResponse`) or the detail shape (`PlaceDetailResponse`) -- both carry the same
 * per-year `people`.
 */
export function peopleWithMemoriesHere(place) {
  const ids = new Set();
  (place?.years || []).forEach((year) => {
    (year.people || []).forEach((p) => {
      if (p?.userId && (p.memoryCount || 0) > 0) ids.add(p.userId);
    });
  });
  return ids;
}

/**
 * @param {object} [place] - the place being asked about (for the "Have memories here" group).
 *   Optional: a caller asking in general (no place context yet) just gets everybody under
 *   "Family and friends".
 * @returns {{
 *   people: {hasMemoriesHere: Array, familyAndFriends: Array} | null,
 *   isEmpty: boolean,
 *   isLoading: boolean,
 *   error: {message: string, status?: number, code?: string} | null,
 *   retry: () => Promise<void>,
 * }}
 */
export function useAskablePeople(place) {
  const { accessToken, user } = useAuth();
  // null = no usable list right now (still loading, or failed -- fails closed).
  const [people, setPeople] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    if (!accessToken) {
      // No session to ask anybody's connections with -- fails closed the same way a network
      // failure does, never a guessed or empty-looking list.
      if (mountedRef.current) {
        setPeople(null);
        setError({ message: 'Could not load your family and friends' });
        setIsLoading(false);
      }
      return;
    }

    try {
      const [family, friends] = await Promise.all([getFamilyTree(accessToken), getFriends(accessToken)]);
      if (!mountedRef.current) return;

      const byId = new Map();
      (family?.members || [])
        .filter((m) => m.linkedUserId && !m.isMe && !m.probable && m.linkedUserId !== user?.id) // a "probably" is a question, not family (SC-003)
        .forEach((m) => byId.set(m.linkedUserId, { id: m.linkedUserId, name: m.name, avatar: m.avatar }));
      (friends || [])
        .filter((f) => f?.id && f.id !== user?.id)
        .forEach((f) => {
          if (!byId.has(f.id)) byId.set(f.id, { id: f.id, name: f.name, avatar: f.avatar });
        });

      setPeople(Array.from(byId.values()));
    } catch (err) {
      // Fails closed (FR-003): either request failing drops the whole list, never just the
      // one that failed -- a friends-only or family-only list is still a partial answer.
      if (mountedRef.current) {
        setPeople(null);
        setError({
          message: err?.message || 'Could not load your family and friends',
          status: err?.status,
          code: err?.code,
        });
      }
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [accessToken, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const hasMemoriesIds = useMemo(() => peopleWithMemoriesHere(place), [place]);

  const grouped = useMemo(() => {
    if (!people) return null;
    return {
      hasMemoriesHere: people.filter((p) => hasMemoriesIds.has(p.id)).sort(byName),
      familyAndFriends: people.filter((p) => !hasMemoriesIds.has(p.id)).sort(byName),
    };
  }, [people, hasMemoriesIds]);

  return {
    people: grouped,
    isEmpty: !!people && people.length === 0,
    isLoading,
    error,
    retry: load,
  };
}

export default useAskablePeople;
