/**
 * useAddRelativeForm (088 T005) -- the logic of the "Add a relative" page, moved out of AddRelativeScreen so a
 * second look can share it. Same state, checks, messages, requests and results as before; Classic is unchanged.
 *
 * `initialWord` is the relationship word chosen when the page opens: null (nothing chosen, today's behaviour),
 * a relationship name, or UNKNOWN.
 */
import { useState, useMemo, useCallback, useEffect } from 'react';

import { useAuth } from '../context/AuthContext';
import { readCachedFamilyPeople } from '../services/familyTreeCache';
import { addRelative, updateRelative, getJoins } from '../services/FamilyService';
import { FAMILY_WORD_CHOICES } from '../components/requests/requestsWording';
import { useBusyWhile } from '../services/busyRegistry';

const NOT_SAVED = 'This was not saved.';
const OFFLINE_MESSAGE = `${NOT_SAVED} A connection is needed to save. Nothing you typed is lost.`;
const FAILED_MESSAGE = `${NOT_SAVED} Try again; nothing you typed is lost.`;
const CHOOSE_MESSAGE = 'Choose how they are related, or Not known yet.';
const JOINED_MESSAGE = 'This box is joined; undo the join to edit it.';
const YEAR_MESSAGE = 'Years are four digits, like 1952.';
export const UNKNOWN = 'unknown';

const yearOf = (text) => {
  const t = String(text ?? '').trim();
  if (!t) return { empty: true };
  return /^\d{1,4}$/.test(t) ? { value: Number(t) } : { bad: true };
};

function saveFailureText(err) {
  if (err?.offline) return OFFLINE_MESSAGE;
  if (err?.status === 400 && err.reason) return `${NOT_SAVED} ${err.reason}`;
  return FAILED_MESSAGE;
}

export function useAddRelativeForm({ navigation, route, initialWord = null }) {
  const { accessToken } = useAuth();
  const edit = route?.params?.edit ?? null;
  // 072 T018: "Place in the tree" -- only the connection is asked for, for a box already kept (US5.2).
  const place = route?.params?.place ?? null;
  // 072: the people to relate to come from the Family screen (route params) or the saved copy -- this page makes
  // no read of the family itself and never listens for its changes (each read is seconds of server time).
  const [cachedPeople, setCachedPeople] = useState([]);
  const givenPeople = route?.params?.people ?? null;
  useEffect(() => {
    if (givenPeople) return undefined;
    let alive = true;
    readCachedFamilyPeople().then((list) => { if (alive) setCachedPeople(list); });
    return () => { alive = false; };
  }, [givenPeople]);
  const allPeople = givenPeople ?? cachedPeople;
  const people = useMemo(() => allPeople.filter((p) => p.id !== place?.id), [allPeople, place?.id]);
  const me = people.find((p) => p.isMe);

  const [name, setName] = useState(edit?.name ?? '');
  const [word, setWord] = useState(initialWord); // a relationship name, UNKNOWN, or null (not chosen yet)
  const [relatedToId, setRelatedToId] = useState(null);
  const [birthYear, setBirthYear] = useState(edit?.birthYear ? String(edit.birthYear) : '');
  const [hasDied, setHasDied] = useState(edit?.hasDied === true);
  const [deathYear, setDeathYear] = useState(edit?.deathYear ? String(edit.deathYear) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [joinId, setJoinId] = useState(null); // 072 T024: set when the Hub refused an edit of a joined box
  useBusyWhile(!!(name || birthYear || deathYear), 'typing');

  const personId = relatedToId ?? me?.id ?? null;
  const canSave = !busy && (place ? word != null && word !== UNKNOWN && !!personId : name.trim().length > 0);

  const typeDeathYear = (text) => {
    setDeathYear(text);
    if (text.trim()) setHasDied(true);
  };
  const toggleDied = () => {
    const next = !hasDied;
    setHasDied(next);
    if (!next) setDeathYear('');
  };

  const handleSave = useCallback(async () => {
    setError('');
    setJoinId(null);
    const born = yearOf(birthYear);
    const died = hasDied ? yearOf(deathYear) : { empty: true };
    if (place) {
      if (word == null || !personId) { setError(CHOOSE_MESSAGE); return; }
      setBusy(true);
      try {
        await updateRelative(accessToken, place.id, { relatedToId: personId, relationship: word });
        navigation.goBack();
      } catch (err) {
        setError(saveFailureText(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (born.bad || died.bad) { setError(YEAR_MESSAGE); return; }
    if (!edit && word == null) { setError(CHOOSE_MESSAGE); return; }
    if (!edit && word !== UNKNOWN && !personId) { setError(CHOOSE_MESSAGE); return; }

    setBusy(true);
    try {
      if (edit) {
        const fields = { name: name.trim(), birthYear: born.empty ? 0 : born.value, hasDied };
        // A cleared year with the tick kept: 0 tells the Hub to drop the year and keep "has died".
        if (hasDied) fields.deathYear = died.empty ? 0 : died.value;
        await updateRelative(accessToken, edit.id, fields);
      } else {
        const fields = { name: name.trim() };
        if (!born.empty) fields.birthYear = born.value;
        if (hasDied) fields.hasDied = true;
        if (hasDied && !died.empty) fields.deathYear = died.value;
        if (word !== UNKNOWN) { fields.relatedToId = personId; fields.relationship = word; }
        await addRelative(accessToken, fields);
      }
      navigation.goBack();
    } catch (err) {
      if (edit && err?.status === 409 && err.reason === 'joined') {
        setJoinId(err.joinId ?? null);
        setError(JOINED_MESSAGE);
      } else setError(saveFailureText(err));
    } finally {
      setBusy(false);
    }
  }, [accessToken, edit, place, name, word, personId, birthYear, hasDied, deathYear, navigation]);

  // 072 T024: the way to the joined screen, where "Undo the join" lives.
  const openJoined = useCallback(async () => {
    try {
      const joins = await getJoins(accessToken);
      const join = joins.find((j) => j.id === joinId)
        ?? joins.find((j) => [j.keep?.id, j.absorbed?.id, j.result?.id].includes(edit?.id));
      if (!join) { setError('That join could not be found. Go back and look at the Family screen.'); return; }
      navigation.navigate('JoinedIntoOne', { join });
    } catch (err) {
      setError(err?.offline ? 'A connection is needed to open the joined screen.' : 'The joined screen could not be opened. Try again.');
    }
  }, [accessToken, joinId, edit?.id, navigation]);

  const title = place ? 'Place in the tree' : edit ? 'Edit details' : 'Add a relative';
  const intro = place
    ? `How is ${place.name} related? They move into the tree once you save.`
    : 'For someone who has no account, or who has died. If they join FootPrint later, they can be linked to this box.';

  return {
    edit, place, title, intro, wordChoices: FAMILY_WORD_CHOICES, people, personId,
    showUnknown: !place, showPeople: !edit && word !== UNKNOWN,
    name, setName, word, setWord, setRelatedToId, birthYear, setBirthYear, hasDied, deathYear, typeDeathYear, toggleDied,
    busy, error, joinId, canSave, handleSave, openJoined,
  };
}
