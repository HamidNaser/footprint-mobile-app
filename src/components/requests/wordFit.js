/**
 * 039 T044 -- which family words fit each other (spec: Table: Fitting words). The phone's mirror of the
 * backend WordFit: the server decides, this only lets the card offer a fitting word and keep Confirm
 * unavailable until one is chosen. "Something else" (an own label) fits any word, and any word fits it.
 */

import { FAMILY_WORD_CHOICES } from './requestsWording';

const norm = (s) => String(s).replace(/[\s_-]/g, '').toLowerCase();
const PARENTS = ['Parent', 'StepParent'];
const CHILDREN = ['Child', 'StepChild'];
const SIBLINGS = ['Sibling', 'HalfSibling', 'StepSibling'];
const AUNTS = ['Aunt', 'Uncle'];
const NIECES = ['Niece', 'Nephew'];

// The words that fit a given word, the first being the one offered.
const FITS = {
  Parent: CHILDREN, StepParent: CHILDREN, Child: PARENTS, StepChild: PARENTS,
  Grandparent: ['Grandchild'], Grandchild: ['Grandparent'],
  Aunt: NIECES, Uncle: NIECES, Niece: AUNTS, Nephew: AUNTS,
  Sibling: SIBLINGS, HalfSibling: SIBLINGS, StepSibling: SIBLINGS,
  Spouse: ['Spouse'], Cousin: ['Cousin'], InLaw: ['InLaw'],
};

/** The relationship a word names ("step-parent" or "StepParent" -> "StepParent"), or null for an own label. */
function keyOf(word) {
  if (typeof word !== 'string' || !word.trim()) return null;
  const wanted = norm(word);
  return FAMILY_WORD_CHOICES.find((c) => norm(c.relationship) === wanted || norm(c.word) === wanted)?.relationship ?? null;
}

/** The word to offer in "Change my word to ...": `{ relationship, word }`, or null when theirs is an own label. */
export function fittingWord(theirWord) {
  const key = keyOf(theirWord);
  const first = key && FITS[key]?.[0];
  const choice = first && FAMILY_WORD_CHOICES.find((c) => c.relationship === first);
  return choice ? { relationship: choice.relationship, word: choice.word } : null;
}

/** Does my word (`relationship`, or `Other` with a `customLabel`) fit theirs? */
export function fitsWord(theirWord, relationship, customLabel) {
  if (relationship === 'Other' || (typeof customLabel === 'string' && customLabel.trim())) return true;
  const key = keyOf(theirWord);
  if (!key) return true;
  return !!FITS[key]?.includes(relationship);
}
