/**
 * 039 T044 -- which family words fit each other (spec: Table: Fitting words). The phone's mirror of the
 * backend WordFit: the server decides, this only lets the card offer a fitting word and keep Confirm
 * unavailable until one is chosen. "Something else" (an own label) fits any word, and any word fits it.
 */

import { FAMILY_WORD_CHOICES, relationshipNameOf } from './requestsWording';

const PARENTS = ['Parent', 'StepParent'];
const CHILDREN = ['Child', 'StepChild'];
const SIBLINGS = ['Sibling', 'HalfSibling', 'StepSibling'];
const AUNTS = ['Aunt', 'Uncle'];
const NIECES = ['Niece', 'Nephew'];

// The words that fit a given word (used by fitsWord).
const FITS = {
  Parent: CHILDREN, StepParent: CHILDREN, Child: PARENTS, StepChild: PARENTS,
  Grandparent: ['Grandchild'], Grandchild: ['Grandparent'],
  Aunt: NIECES, Uncle: NIECES, Niece: AUNTS, Nephew: AUNTS,
  Sibling: SIBLINGS, HalfSibling: SIBLINGS, StepSibling: SIBLINGS,
  Spouse: ['Spouse'], Cousin: ['Cousin'], InLaw: ['InLaw'],
};

/**
 * The relationship a server word names (its exact enum name, ruling E-1: "StepParent"), or null for a custom word
 * (which the server stores as Other, so it fits any word).
 */
function keyOf(word) {
  const name = relationshipNameOf(word);
  return name && FAMILY_WORD_CHOICES.some((c) => c.relationship === name) ? name : null;
}

// The words offered by "Change my word to ...": mirrors the backend WordFit.FittingChoices exactly; other words map
// to themselves. Aunt / uncle and niece / nephew offer both words (039 Q1): the card never guesses a person's gender.
const FITTING_CHOICES = {
  Parent: ['Child'], StepParent: ['Child'], Child: ['Parent'], StepChild: ['Parent'],
  Grandparent: ['Grandchild'], Grandchild: ['Grandparent'],
  Aunt: NIECES, Uncle: NIECES, Niece: AUNTS, Nephew: AUNTS,
};

/** The words to offer in "Change my word to ...": `[{ relationship, word }]`, or [] when theirs is an own label. */
export function fittingWords(theirWord) {
  const key = keyOf(theirWord);
  if (!key) return [];
  return (FITTING_CHOICES[key] ?? [key])
    .map((name) => FAMILY_WORD_CHOICES.find((c) => c.relationship === name))
    .filter(Boolean)
    .map((c) => ({ relationship: c.relationship, word: c.word }));
}

/** Does my word (`relationship`, or `Other` with a `customLabel`) fit theirs? */
export function fitsWord(theirWord, relationship, customLabel) {
  if (relationship === 'Other' || (typeof customLabel === 'string' && customLabel.trim())) return true;
  const key = keyOf(theirWord);
  if (!key) return true;
  return !!FITS[key]?.includes(relationship);
}
