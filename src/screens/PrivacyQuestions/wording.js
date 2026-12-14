/**
 * The words of the privacy questions (054, contracts/screens.md). Version 1.
 * The web app uses the same words. Plain language: no company or technology names.
 */

export const WORDING_VERSION = 1;

const HIDDEN_SENTENCE =
  'We don\'t show them, but a suggestion may tell someone you have one in common, like "Went to the same school".';

export const FINDABILITY = {
  title: 'Let relatives find you?',
  text:
    'FootPrint can suggest you to people who may be your family or friends, and let them find you by name. ' +
    'They see your name and photo. Nothing you share is shown until you both agree. ' +
    'If you choose No, you can still invite people and accept invitations. You can change this in My privacy.',
  yes: 'Yes, let them find me',
  no: 'No',
};

export const LIVES_IN = {
  title: 'Which state or country do you live in?',
  text: 'Some places have extra privacy rules. This is not shown to anyone.',
};

export const HIDDEN_DETAILS = {
  title: 'May FootPrint use your hidden details to help find relatives?',
  text:
    'These are things others can\'t see: where you live, your birthday, school, work, where your family comes from, ' +
    `and your clubs or places of worship. ${HIDDEN_SENTENCE} You can change this in My privacy.`,
  yes: 'Yes',
  no: 'No',
};

export const MY_PRIVACY = {
  group: 'Suggestions',
  findableLabel: 'Let relatives find you?',
  hiddenLabel: `Use my hidden details to help find relatives. ${HIDDEN_SENTENCE}`,
  yes: 'Yes',
  no: 'No',
  notUsed: 'Not used until you choose.',
  familyNotUsed: 'Where your family comes from is not used until you choose.',
  livesInLabel: 'Where you live',
  change: 'Change',
};

export const CONTINUE = 'Continue';
export const SIGN_OUT = 'Sign out';
export const SAVE_FAILED = 'Couldn\'t save \u2014 try again';
export const LOAD_FAILED = 'Couldn\'t load this setting \u2014 try again';
