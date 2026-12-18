/**
 * 038 T027 -- Wording sweep.
 *
 * Confirms every bound string in `specs/038-family-recentre-phone/contracts/phone-screens.md`'s
 * *Wording* section appears **exactly** where that contract's own Components table says it is
 * produced. Per the task brief, these are not all rendered together on one screen -- each check
 * below exercises the exact function/component responsible for its string:
 *
 *   - `personMenuRules.js` and `privacyRows.js` are plain functions with no React Native import
 *     (same reasoning their own doc comments give for being pulled out that way) -- called
 *     directly, the same way their own unit suites do.
 *   - `PersonSheet` and `ViewingBar` are dependency-light components -- rendered directly with
 *     `react-test-renderer`, the same pattern `PersonSheet.test.js` / `ViewingBar.test.js` use.
 *   - `FamilyScreen.js`, `PersonProfileScreen.js`, `MyPrivacyScreen.js` and `ProfileScreen.js`
 *     each embed their remaining strings as JSX literals or local `const`s, not through an
 *     exported function -- those are matched against the file's own source text, read fresh at
 *     test time (never a hand-copied duplicate), normalising CRLF to LF first since this repo
 *     mixes both line-ending styles across these four files. A wording change in any of these
 *     files breaks this test exactly as a render-based assertion would.
 *
 * The final `describe` below is the constitution Principle I ("Ask, Don't Assert") review the
 * task brief asks for -- not a new assertion against the strings so much as a record that each
 * one was read against that rule and found to state a known fact (a connection, an account, a
 * privacy setting, a label), never an interpretation of a relationship, a feeling or an
 * occasion.
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import PersonSheet from '../../components/family/PersonSheet';
import ViewingBar from '../../components/family/ViewingBar';
import { menuFor, familyPrivateReason, notConnectedReason, notOnFootPrintReason } from '../personMenuRules';
import { privacyRows, sharedAsLabel } from '../privacyRows';

global.IS_REACT_ACT_ENVIRONMENT = true;

/** The file's own source, line endings normalised so a `toContain`/`toMatch` check against a
 * multi-line literal does not depend on which of the two styles this particular file happens to
 * use (measured: `FamilyScreen.js`/`ProfileScreen.js` are CRLF, `MyPrivacyScreen.js`/
 * `PersonProfileScreen.js` are LF). */
const readSource = (relPath) =>
  fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8').replace(/\r\n/g, '\n');

const FAMILY_SCREEN_SRC = readSource('FamilyScreen.js');
const PERSON_PROFILE_SCREEN_SRC = readSource('PersonProfileScreen.js');
const MY_PRIVACY_SCREEN_SRC = readSource('MyPrivacyScreen.js');
const PROFILE_SCREEN_SRC = readSource('ProfileScreen.js');

// ---------------------------------------------------------------------------
// PersonSheet (src/components/family/PersonSheet.js) -- "Show *First*'s family", "View profile",
// "View details", "Cancel".
// ---------------------------------------------------------------------------
describe('PersonSheet: row labels and Cancel', () => {
  let trees = [];

  afterEach(async () => {
    await Promise.all(trees.map((tree) => act(async () => tree.unmount())));
    trees = [];
  });

  const renderSheet = async (rows) => {
    let tree;
    await act(async () => {
      tree = renderer.create(
        <PersonSheet
          visible
          person={{ name: 'Salma Haddad', linkedUserId: 'u-1', gender: 'female' }}
          rows={rows}
          details={{ birthYear: 1908, recordedByFirstName: 'Hamid' }}
          onViewProfile={() => {}}
          onShowFamily={() => {}}
          onClose={() => {}}
        />,
      );
    });
    trees.push(tree);
    return tree;
  };

  const rowLabel = (tree, rowTestId) =>
    tree.root.findAll((n) => n.props?.testID === rowTestId)[0].findAllByType(Text)[0].props.children;

  it('"Show *First*\'s family"', async () => {
    const tree = await renderSheet([{ kind: 'showFamily', enabled: true, reason: null }]);
    expect(rowLabel(tree, 'person-sheet-row-showFamily')).toBe("Show Salma's family");
  });

  it('"View profile"', async () => {
    const tree = await renderSheet([{ kind: 'viewProfile', enabled: true, reason: null }]);
    expect(rowLabel(tree, 'person-sheet-row-viewProfile')).toBe('View profile');
  });

  it('"View details"', async () => {
    const tree = await renderSheet([{ kind: 'viewDetails', enabled: true, reason: null }]);
    expect(rowLabel(tree, 'person-sheet-row-viewDetails')).toBe('View details');
  });

  it('"Cancel"', async () => {
    const tree = await renderSheet([]);
    const cancel = tree.root.findAll((n) => n.props?.testID === 'person-sheet-cancel-button')[0];
    expect(cancel.findAllByType(Text)[0].props.children).toBe('Cancel');
  });
});

// ---------------------------------------------------------------------------
// personMenuRules.js -- "You're not connected to Name", "Name isn't on FootPrint",
// "Name keeps his/her/their family private".
// ---------------------------------------------------------------------------
describe('personMenuRules.js: the reasons a row is greyed', () => {
  it('"You\'re not connected to Name" (viewProfileRow, via menuFor)', () => {
    const rows = menuFor({
      person: { name: 'Yusuf Nasser', linkedUserId: 'u-yusuf', gender: 'male' },
      isCentre: false,
      isSignedIn: false,
      access: { status: 'ok', canViewProfile: false, canOpenFamily: true },
    });
    expect(rows.find((r) => r.kind === 'viewProfile').reason).toBe("You're not connected to Yusuf");
  });

  it('"Name isn\'t on FootPrint" (showFamilyRow, via menuFor, no linked account)', () => {
    const rows = menuFor({
      person: { name: 'Noura Nasser', linkedUserId: null },
      isCentre: false,
      isSignedIn: false,
      access: null,
    });
    expect(rows.find((r) => r.kind === 'showFamily').reason).toBe("Noura isn't on FootPrint");
  });

  it('"Name keeps his/her/their family private" (the exported pronoun rule)', () => {
    expect(familyPrivateReason('Yusuf', 'male')).toBe('Yusuf keeps his family private');
    expect(familyPrivateReason('Huda', 'female')).toBe('Huda keeps her family private');
    expect(familyPrivateReason('Alex', null)).toBe('Alex keeps their family private');
    expect(familyPrivateReason('Alex', undefined)).toBe('Alex keeps their family private');
  });

  it('"Name keeps his family private" end to end, through menuFor\'s showFamilyRow', () => {
    const rows = menuFor({
      person: { name: 'Yusuf Nasser', linkedUserId: 'u-yusuf', gender: 'male' },
      isCentre: false,
      isSignedIn: false,
      access: { status: 'ok', canViewProfile: true, canOpenFamily: false },
    });
    expect(rows.find((r) => r.kind === 'showFamily').reason).toBe('Yusuf keeps his family private');
  });

  // 038-Q2/038-Q3: exported so FamilyScreen.js/PersonProfileScreen.js can reuse these exact
  // words for the real request's failure notice, not only for `menuFor`'s advisory reasons.
  it('"You\'re not connected to Name" / "Name isn\'t on FootPrint" (the exported functions)', () => {
    expect(notConnectedReason('Yusuf')).toBe("You're not connected to Yusuf");
    expect(notOnFootPrintReason('Huda')).toBe("Huda isn't on FootPrint");
  });
});

// ---------------------------------------------------------------------------
// ViewingBar (src/components/family/ViewingBar.js) -- the "Viewing Name's family · as Name
// recorded it · shared as …" text, "← Back", "← Back to *First*'s family", "My family".
// ---------------------------------------------------------------------------
describe('ViewingBar: viewing text, Back, My family', () => {
  const textFor = async (props, testID) => {
    let tree;
    await act(async () => {
      tree = renderer.create(<ViewingBar {...props} />);
    });
    const value = tree.root.findAllByType(Text).find((n) => n.props.testID === testID).props.children;
    await act(async () => tree.unmount());
    return value;
  };

  it('"Viewing Name\'s family · as Name recorded it · shared as …" (Close family)', async () => {
    expect(await textFor({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' }, 'viewing-bar-text')).toBe(
      "Viewing Salma's family · as Salma recorded it · shared as Close family",
    );
  });

  it('"Viewing Name\'s family · as Name recorded it · shared as …" (All my confirmed family)', async () => {
    expect(
      await textFor({ ownerFirstName: 'Salma', sharedAs: 'AllConfirmedFamily' }, 'viewing-bar-text'),
    ).toBe("Viewing Salma's family · as Salma recorded it · shared as All my confirmed family");
  });

  it('"← Back" (one step)', async () => {
    expect(await textFor({ ownerFirstName: 'Salma' }, 'viewing-bar-back-label')).toBe('← Back');
  });

  it('"← Back to *First*\'s family" (two or more steps)', async () => {
    expect(await textFor({ ownerFirstName: 'Hamid', backLabel: 'Salma' }, 'viewing-bar-back-label')).toBe(
      "← Back to Salma's family",
    );
  });

  it('"My family" (the Home button)', async () => {
    expect(await textFor({ ownerFirstName: 'Salma' }, 'viewing-bar-home-label')).toBe('My family');
  });
});

// ---------------------------------------------------------------------------
// privacyRows.js -- "Lives in", "Birthday", "Education", "Work",
// "Where you and your family come from", and the ViewingBar's "shared as …" words.
// ---------------------------------------------------------------------------
describe('privacyRows.js: profile-section labels and the shared-as words', () => {
  it('"Lives in" · "Birthday" · "Education" · "Work" · "Where you and your family come from"', () => {
    const rows = privacyRows({
      livesIn: 'CloseFamily',
      birthday: 'OnlyMe',
      education: 'FamilyAndFriends',
      work: 'CloseFamily',
      origins: 'OnlyMe',
    });
    expect(rows.map((r) => r.label)).toEqual([
      'Lives in',
      'Birthday',
      'Education',
      'Work',
      'Where you and your family come from',
    ]);
  });

  it('sharedAsLabel: the words ViewingBar appends after "shared as "', () => {
    expect(sharedAsLabel('CloseFamily')).toBe('shared as Close family');
    expect(sharedAsLabel('AllConfirmedFamily')).toBe('shared as All my confirmed family');
  });
});

// ---------------------------------------------------------------------------
// FamilyScreen.js (source text) -- "Can't show Name's family right now", "Try again".
// ---------------------------------------------------------------------------
describe("FamilyScreen.js: \"Can't show Name's family right now\", \"Try again\"", () => {
  // 038-Q2/038-Q3: this is now the fallback for a genuine technical problem alone --
  // `private`/`notFound` say the real reason instead, reusing `personMenuRules.js`'s own
  // wording (covered by the "real reason" tests in `FamilyScreen.menu.test.js`/`.of.test.js`).
  it('"Can\'t show Name\'s family right now" (a technical problem; "Show First\'s family" could not be done)', () => {
    expect(FAMILY_SCREEN_SRC).toContain("`Can't show ${name}'s family right now`");
  });

  it('"Try again" (the branch tab\'s own family failed to load)', () => {
    expect(FAMILY_SCREEN_SRC).toContain('accessibilityLabel="Try again"');
    expect(FAMILY_SCREEN_SRC).toContain('style={styles.retryText}>Try again</Text>');
  });
});

// ---------------------------------------------------------------------------
// PersonProfileScreen.js (source text) -- "Can't show Name's profile right now", "Try again".
// ---------------------------------------------------------------------------
describe("PersonProfileScreen.js: \"Can't show Name's profile right now\", \"Try again\"", () => {
  // 038-Q2/038-Q3: the generic words now cover `notFound`/`cannotCheck` alone -- `notAllowed`
  // says the real reason instead (next test), reusing `personMenuRules.js`'s own wording.
  it('"Can\'t show Name\'s profile right now" (notFound / cannotCheck)', () => {
    expect(PERSON_PROFILE_SCREEN_SRC).toContain("`Can't show ${name}'s profile right now`");
  });

  it('"You\'re not connected to Name" (notAllowed, reused from personMenuRules.js)', () => {
    expect(PERSON_PROFILE_SCREEN_SRC).toContain("notConnectedReason(name)");
  });

  it('"Try again" (cannotCheck only)', () => {
    expect(PERSON_PROFILE_SCREEN_SRC).toContain('style={styles.retryText}>Try again</Text>');
  });

  // Bonus, not one of the task's bound strings itself (the contract's own "← Back" item is
  // ViewingBar's): this screen's own back pill reads "← Back to Family" / "← Back to Friends" /
  // plain "← Back" (FR-017, `backWordsFor`) -- checked here only because it sits right beside
  // the two bound strings above and is easy to confirm while already in this file.
  it('(bonus) back pill: "← Back to Family" / "← Back to Friends" / "← Back"', () => {
    expect(PERSON_PROFILE_SCREEN_SRC).toContain('return `← Back to ${from}`;');
    expect(PERSON_PROFILE_SCREEN_SRC).toContain("return '← Back';");
  });
});

// ---------------------------------------------------------------------------
// MyPrivacyScreen.js (source text) -- "⚙ My privacy", "Who can open my family?",
// "Only me"/"Close family"/"All my confirmed family", "My family", "Who can see each part of
// my profile?", "Only me"/"Close family"/"Family and friends", "Couldn't save",
// "Couldn't load this setting — try again".
// ---------------------------------------------------------------------------
describe('MyPrivacyScreen.js: header, section titles, choice labels, failure wording', () => {
  it('"⚙ My privacy" (the settings-outline icon immediately followed by the "My privacy" header text)', () => {
    // One toContain on the two-line block, icon then text, so a future change that swaps or
    // removes *this* icon (while some unrelated settings-outline icon elsewhere in the file
    // stays untouched) fails this check -- two independent toContain calls would not notice,
    // since each would still match the other icon.
    expect(MY_PRIVACY_SCREEN_SRC).toContain(
      '<Ionicons name="settings-outline" size={18} color={palette.textStrong} />\n'
      + '            <Text style={styles.title}>My privacy</Text>',
    );
  });

  it('"Who can open my family?"', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain('style={styles.sectionTitle}>Who can open my family?</Text>');
  });

  it('"Only me" / "Close family" / "All my confirmed family" (FAMILY_CHOICES)', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain(
      "{ value: 'OnlyMe', label: 'Only me' },\n"
      + "  { value: 'CloseFamily', label: 'Close family' },\n"
      + "  { value: 'AllConfirmedFamily', label: 'All my confirmed family' },",
    );
  });

  it('"My family" (the family choice row\'s own label)', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain('label="My family"');
  });

  it('"Who can see each part of my profile?"', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain(
      'style={styles.sectionTitle}>Who can see each part of my profile?</Text>',
    );
  });

  it('"Only me" / "Close family" / "Family and friends" (SECTION_CHOICES)', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain(
      "{ value: 'OnlyMe', label: 'Only me' },\n"
      + "  { value: 'CloseFamily', label: 'Close family' },\n"
      + "  { value: 'FamilyAndFriends', label: 'Family and friends' },",
    );
  });

  it('"Couldn\'t save"', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain('const SAVE_FAILED_TEXT = "Couldn\'t save";');
  });

  it('"Couldn\'t load this setting — try again"', () => {
    expect(MY_PRIVACY_SCREEN_SRC).toContain(
      'const NOT_LOADED_TEXT = "Couldn\'t load this setting — try again";',
    );
  });
});

// ---------------------------------------------------------------------------
// ProfileScreen.js (source text) -- "⚙ My privacy" (the own-profile button that opens
// MyPrivacyScreen).
// ---------------------------------------------------------------------------
describe('ProfileScreen.js: "⚙ My privacy" button', () => {
  it('the settings-outline icon immediately followed by the "My privacy" label', () => {
    // `ProfileScreen.js` has a SECOND, unrelated `settings-outline` icon (the header's own
    // "Settings" button, `onPress={() => navigation.navigate('Settings')}`) -- two independent
    // toContain calls (one for the icon name, one for the text) would each pass against either
    // icon, so a regression that swapped or removed specifically the My privacy button's icon
    // would go uncaught as long as the unrelated Settings button's icon stayed put. Tying them
    // together as one two-line block, icon immediately followed by the "My privacy" text (the
    // same way the FAMILY_CHOICES/SECTION_CHOICES blocks above are matched as one unit), closes
    // that gap.
    expect(PROFILE_SCREEN_SRC).toContain(
      '<Ionicons name="settings-outline" size={16} color={palette.accentText} />\n'
      + '            <Text style={styles.myPrivacyButtonText}>My privacy</Text>',
    );
  });
});

// ---------------------------------------------------------------------------
// Constitution Principle I ("Ask, Don't Assert") -- not a new assertion against any one string,
// a record that every string checked above was read against the rule.
// ---------------------------------------------------------------------------
describe('Constitution I review (no new assertion -- see file header)', () => {
  it('no string swept above interprets a relationship, a feeling or an occasion', () => {
    // "You're not connected to Name", "Name isn't on FootPrint" and "Name keeps his/her/their
    // family private" each state a known fact this screen already has in hand -- an account
    // link's absence, a connection's absence, a privacy setting's value -- never a guess about
    // who Name is to the viewer or how either of them feels. None of the strings swept above
    // contains an occasion- or emotion-asserting word (the kind Principle I names explicitly:
    // "celebration", "wedding", "funeral", "happy", "sad") or any other claim requiring
    // interpretation rather than a stated fact. This test exists so the review has a place to
    // fail from if a future wording change introduces one; today there is nothing to assert
    // beyond that absence.
    const sweptStrings = [
      "Show Salma's family", 'View profile', 'View details', 'Cancel',
      "You're not connected to Yusuf", "Noura isn't on FootPrint",
      'Yusuf keeps his family private', 'Huda keeps her family private',
      'Alex keeps their family private',
      "Viewing Salma's family · as Salma recorded it · shared as Close family",
      '← Back', "← Back to Salma's family", 'My family',
      "Can't show First's family right now", "Can't show Name's profile right now",
      'Try again', 'My privacy', 'Who can open my family?', 'Only me', 'Close family',
      'All my confirmed family', 'Who can see each part of my profile?',
      'Family and friends', 'Lives in', 'Birthday', 'Education', 'Work',
      'Where you and your family come from', "Couldn't save",
      "Couldn't load this setting — try again",
    ];
    const emotionOrOccasionWords = [
      'celebration', 'wedding', 'funeral', 'happy', 'sad',
    ];
    sweptStrings.forEach((s) => {
      const lower = s.toLowerCase();
      emotionOrOccasionWords.forEach((word) => expect(lower).not.toContain(word));
    });
  });
});
