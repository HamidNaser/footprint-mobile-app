/**
 * 088 T003 -- RequestCard's logic, moved out of Classic's card with its behaviour unchanged: which
 * kind of card this is, the word picker's state, whether Confirm is available and what Confirm sends.
 * The Classic and New cards both use it, so the two answer exactly alike.
 */

import { useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { fittingWords, fitsWord } from './wordFit';
import { FAMILY_WORD_CHOICES, relationshipNameOf } from './requestsWording';

export const ELSE = 'else';

/**
 * The picker's opening choice for a pre-filled word (an enum name, ruling E-1): a listed relationship, else the
 * custom word as an own word.
 */
export function initialChoice(word) {
  if (typeof word !== 'string' || !word.trim()) return { key: null, own: '' };
  const name = relationshipNameOf(word);
  const match = name && FAMILY_WORD_CHOICES.find((c) => c.relationship === name);
  return match ? { key: match.relationship, own: '' } : { key: ELSE, own: word.trim() };
}

export function useRequestCard({
  item, busy = false, subtitle, onConfirm, wordRequired = false,
}) {
  const [blockOpen, setBlockOpen] = useState(false);
  const isFamily = item?.kind === 'family';
  // `subtitle` (a declined row) replaces the "says" line; the word picker is then always pre-filled, never withheld.
  // Counter-question (T044): I am the sender and the two words do not fit. With my word and a word that fits
  // theirs, one button changes it; where two fit (their aunt / uncle, niece / nephew -- 039 Q1), two equal buttons, so
  // the person picks rather than the card guessing a gender. Otherwise (no word of mine yet) the picker offers words
  // and Confirm waits for a fitting one.
  const counter = item?.type === 'counter_question';
  const claim = item?.type === 'claim';
  // A word change (T056): Confirm . Decline; once the server says my word is needed (400 word_required), my own word list.
  const wordChange = item?.type === 'word_change';
  const fitting = counter ? fittingWords(item?.theirWord) : [];
  const quick = counter && !!item?.yourWord && fitting.length > 0;
  const choiceOfTwo = quick && fitting.length > 1;
  const unset = !subtitle && isFamily && !claim && !wordChange && (item?.wordUnset === true || !item?.theirWord);
  // A claim (T065): the sender's own word; with none on a family link, the word list on the same card (FR-007a).
  const claimUnset = claim && isFamily && (item?.wordUnset === true || !item?.theirWord);
  const showPicker = isFamily && !quick && (wordChange ? wordRequired : (!claim || claimUnset));
  const needsWord = isFamily && (wordChange ? wordRequired : (!claim || claimUnset));
  const [choice, setChoice] = useState(() => initialChoice(unset ? null : item?.preFilledWord));
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(() => choice.own);
  // 049 T015 (FR-007): held while it holds a typed word not yet sent, so the 20-hour link refresh never remounts the screens over it.
  const [initialOwn] = useState(own);
  useBusyWhile(own.trim().length > 0 && own !== initialOwn, 'typing');

  const ownTrimmed = own.trim();
  const chosen = FAMILY_WORD_CHOICES.find((c) => c.relationship === choice.key);
  const hasWord = choice.key === ELSE ? ownTrimmed.length > 0 : !!chosen;
  const canConfirm = !busy && (!needsWord || hasWord)
    && (!counter || fitsWord(item?.theirWord, chosen?.relationship, choice.key === ELSE ? ownTrimmed : null))
    && (!(wordChange && wordRequired) || fitsWord(item?.proposedWord, chosen?.relationship, choice.key === ELSE ? ownTrimmed : null));
  const shownWord = choice.key === ELSE ? ownTrimmed : chosen?.word;

  const confirm = () => {
    if (quick) {
      if (!busy) onConfirm?.({ relationship: fitting[0].relationship });
      return;
    }
    if (!canConfirm) return;
    if (wordChange) {
      if (!wordRequired) onConfirm?.({});
      else onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (claim) {
      if (!claimUnset) onConfirm?.({});
      else onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (counter) {
      onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (!isFamily) {
      onConfirm?.({ accept: true });
    } else if (choice.key === ELSE) {
      onConfirm?.({ accept: true, relationship: 'Other', customLabel: ownTrimmed });
    } else {
      onConfirm?.({ accept: true, relationship: chosen.relationship });
    }
  };

  const pick = (key) => {
    setChoice({ key, own });
    setOpen(key === ELSE ? true : false);
  };

  return {
    blockOpen, setBlockOpen, isFamily, counter, claim, wordChange, fitting, quick, choiceOfTwo, unset, claimUnset,
    showPicker, needsWord, choice, open, setOpen, own, setOwn, ownTrimmed, chosen, hasWord, canConfirm, shownWord,
    confirm, pick,
  };
}
