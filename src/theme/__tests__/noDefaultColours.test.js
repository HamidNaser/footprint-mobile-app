/**
 * 059 T022 guard: nothing in the phone app is left to a platform default colour that breaks Dark.
 *
 * `scripts/defaultColours.js` reads the syntax tree of every file under src/ and App.js and lists
 * each place a colour is left to the platform: a Text or TextInput with no `color` (platform
 * black, invisible on Dark), a TextInput placeholder with no `placeholderTextColor` (the system's
 * light-mode grey is translucent dark grey, which vanishes on a dark panel), an opaque Modal whose
 * first child paints no background (a white window), and spinners, pull-to-refresh and switches in
 * platform colours. A git grep for hex values cannot find any of these: they have no colour at all.
 *
 * Every finding must be fixed or listed in REVIEWED below with the reason it is fine on both
 * looks. A new finding fails this test, so the list stays complete, not sampled.
 */
const fs = require('fs');
const path = require('path');
const { findDefaults, sources, ROOT } = require('../../../scripts/defaultColours');

// [file, kind, detail (the style expression or child, as the scanner prints it), why it is fine]
const EMOJI = 'emoji glyphs draw in their own colours whatever `color` says';
const RESOLVED = 'the style is built elsewhere and sets a palette colour (checked by hand)';
const REVIEWED = [
  ['src/components/journal/EngagementSection.js', 'text-no-colour', 'styles.reactionRowEmoji', EMOJI],
  ['src/components/journal/EngagementSection.js', 'text-no-colour', '[styles.stackedEmoji, { marginLeft: index > 0 ? -4 : 0 }]', EMOJI],
  ['src/components/journal/EngagementSection.js', 'text-no-colour', 'styles.actionEmoji', EMOJI],
  ['src/components/journal/ReactionPicker.js', 'text-no-colour', '[styles.reactionEmoji, { fontSize: size }]', EMOJI],
  ['src/components/journal/ReactionPicker.js', 'text-no-colour', '[styles.reactionCountEmoji, { fontSize }]', EMOJI],
  ['src/components/journal/ReactionPicker.js', 'text-no-colour', 'styles.quickReactEmoji', EMOJI],
  ['src/screens/LoginScreen.js', 'text-no-colour', 'styles.logoEmoji', EMOJI],
  ['src/components/places/PlaceGroupHeader.js', 'text-no-colour', 'placesStyles.memoryBadgeText', `${RESOLVED}: placesTheme memoryBadgeText -> p.primaryText`],
  ['src/screens/PlacesScreen.js', 'text-no-colour', 'placesStyles.memoryBadgeText', `${RESOLVED}: placesTheme memoryBadgeText -> p.primaryText`],
  ['src/components/timeline/sameAge/SameAge.js', 'text-no-colour', 'travelHeadingStyle', `${RESOLVED}: timelineStyles travelHeading -> p.timelineMuted`],
  ['src/components/timeline/sameYear/SameYear.js', 'text-no-colour', 'travelHeadingStyle', `${RESOLVED}: timelineStyles travelHeading -> p.timelineMuted`],
  ['src/screens/TimelineScreen.js', 'text-no-colour', 'travelHeadingStyle', `${RESOLVED}: timelineStyles travelHeading -> p.timelineMuted`],
  ['src/components/timeline/sameAge/SameAgeAges.js', 'text-no-colour', 'styles.cardYearText', `${RESOLVED}: YearCard yearCardBadgeTextStyle -> palette.onMedia`],
  ['src/components/timeline/sameYear/SameYearYears.js', 'text-no-colour', 'styles.cardYearText', `${RESOLVED}: YearCard yearCardBadgeTextStyle -> palette.onMedia`],
  ['src/components/timeline/ShowAllList.js', 'text-no-colour', 'styles.monthHeading', `${RESOLVED}: styles handed to renderRow; monthHeading -> p.timelineMuted`],
  // 074 T062's welcome step 1. Its three points are rendered by `WelcomeStepOnePoints`, a tiny
  // local component taking the style as a prop (for the testID/host-layer reason its own comment
  // gives), so the scanner sees three `<Text>` with a style it cannot follow. The one call site
  // passes `styles.point`, which sets `color: p.textLabelSecondary`. Found by the whole-branch
  // review's fix round, which ran the full suite: these three predate that round and are not
  // introduced by it.
  ['src/screens/WelcomeScreen.js', 'text-no-colour', 'pointStyle', `${RESOLVED}: the one call site passes styles.point -> p.textLabelSecondary`],
  ['src/screens/WelcomeScreen.js', 'text-no-colour', 'pointStyle', `${RESOLVED}: the one call site passes styles.point -> p.textLabelSecondary`],
  ['src/screens/WelcomeScreen.js', 'text-no-colour', 'pointStyle', `${RESOLVED}: the one call site passes styles.point -> p.textLabelSecondary`],
  ['src/screens/PrivacyQuestions/ChoiceQuestionScreen.js', 'text-no-colour', 'choiceStyles.buttonText', `${RESOLVED}: PrivacyQuestionFrame buttonText -> p.brand`],
  ['src/screens/PrivacyQuestions/LivesInScreen.js', 'text-no-colour', 'choiceStyles.buttonText', `${RESOLVED}: PrivacyQuestionFrame buttonText -> p.brand`],
  ['src/components/journal/JournalComposeModal.js', 'modal-opaque', '<CameraCapture>', 'CameraCapture fills the window with the black camera backdrop (FR-011)'],
  ['src/screens/FamilySummaryScreen.js', 'indicator-no-colour', '(no style)', 'platform grey spinner on the page: readable on both looks; a colour would change White'],
  ['src/screens/FamilySummaryScreen.js', 'indicator-no-colour', '(no style)', 'platform grey spinner on the page: readable on both looks; a colour would change White'],
  ['src/screens/FamilySummaryScreen.js', 'refresh-no-tint', '(no style)', 'platform grey pull-to-refresh spinner on the page: readable on both looks; a tint would change White'],
  ['src/screens/EventFormScreen.js', 'switch-default', '(no style)', 'platform switch (sets its on colour); the off track and white thumb show on both looks'],
  ['src/screens/PeopleScreen.js', 'switch-default', '(no style)', 'sets track and thumb from the palette; the iOS off background is the platform one'],
  ['src/screens/SettingsScreen.js', 'switch-default', '(no style)', 'sets track and thumb from the palette; the iOS off background is the platform one'],
  // Dead files: imported by nothing (git grep "JournalScreen.old" finds no importer), never drawn.
  ['src/screens/JournalScreen.old.js', 'text-no-colour', 'styles.flameIcon', 'dead file, imported nowhere'],
  ['src/screens/JournalScreen.old.js', 'text-no-colour', 'styles.reactionEmoji', 'dead file, imported nowhere'],
  ['src/screens/JournalScreen.old.js', 'text-no-colour', 'styles.reactionEmoji', 'dead file, imported nowhere'],
  ['src/screens/JournalScreen.old.js', 'text-no-colour', 'styles.reactionEmoji', 'dead file, imported nowhere'],
];

const kinds = (code) => findDefaults(code).map((h) => `${h.line} ${h.kind} ${h.verdict}`);

describe('the checker itself', () => {
  it('flags Text and TextInput with no colour, and follows makeStyles, StyleSheet, arrays and locals', () => {
    const code = `
      import { Text, TextInput, View } from 'react-native';
      const useStyles = makeStyles((p) => ({ a: { color: p.text }, b: { fontSize: 3 } }));
      const sheet = StyleSheet.create({ s: { color: 'red' }, n: {} });
      function C({ style }) {
        const styles = useStyles();
        const local = [styles.b, { color: 'x' }];
        return (<View>
          <Text style={styles.a}>ok</Text>
          <Text style={styles.b}>no colour</Text>
          <Text>bare</Text>
          <Text style={[styles.b, sheet.s]}>ok</Text>
          <Text style={sheet.n}>no colour <Text style={styles.b}>inherits</Text></Text>
          <Text style={local}>ok</Text>
          <Text style={[styles.b, on ? { color: 'x' } : null]}>maybe</Text>
          <Text style={style}>from the caller</Text>
          <TextInput style={styles.a} placeholder="p" />
          <TextInput style={styles.b} placeholder="p" placeholderTextColor="#999" />
        </View>);
      }
    `;
    expect(kinds(code)).toEqual([
      '10 text-no-colour no', '11 text-no-colour no', '13 text-no-colour no',
      '15 text-no-colour maybe', '16 text-no-colour unknown',
      '17 input-no-placeholder-colour no', '18 input-no-colour no',
    ]);
  });

  it('reads only the platform components, and flags an opaque Modal whose first child paints nothing', () => {
    const code = `
      import { Modal, View, ActivityIndicator, Switch, RefreshControl } from 'react-native';
      import Text from './MyText';
      const s = StyleSheet.create({ page: { flex: 1, backgroundColor: 'white' }, bare: { flex: 1 } });
      const X = () => (<>
        <Text>project component, not read</Text>
        <Modal visible><View style={s.page} /></Modal>
        <Modal visible><View style={s.bare} /></Modal>
        <Modal visible transparent><View /></Modal>
        <ActivityIndicator />
        <ActivityIndicator color="#999" />
        <Switch trackColor={{}} thumbColor="x" ios_backgroundColor="y" />
        <Switch />
        <RefreshControl refreshing />
      </>);
    `;
    expect(kinds(code)).toEqual([
      '8 modal-opaque no', '10 indicator-no-colour no', '13 switch-default no', '14 refresh-no-tint no',
    ]);
  });
});

describe('no colour left to a platform default that breaks Dark', () => {
  const files = sources();
  it('finds the source tree', () => { expect(files.length).toBeGreaterThan(300); });

  it('every finding under src/ and App.js is fixed or reviewed', () => {
    const left = REVIEWED.map(([file, kind, detail]) => `${file}|${kind}|${detail}`);
    const unexpected = [];
    for (const f of files) {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      for (const h of findDefaults(fs.readFileSync(f, 'utf8'))) {
        const key = `${rel}|${h.kind}|${h.detail}`;
        const i = left.indexOf(key);
        if (i >= 0) left.splice(i, 1);
        else unexpected.push(`${rel}:${h.line} ${h.kind} (${h.verdict}) ${h.detail} -- ${h.why}`);
      }
    }
    expect(unexpected).toEqual([]);
    // A reviewed entry that no longer matches anything is stale: remove it.
    expect(left).toEqual([]);
  });
});
