/**
 * 074 T063 (constitution Principle I, "Ask, don't assert" -- NON-NEGOTIABLE). Written before
 * T054 per tasks.md's own ordering note ("The wording tests (T045, T063) are placed before the
 * first UI task of their track and written first"). Covers the two things tasks.md names for
 * this track: no new phone text says what a memory or a day *meant* (no "the day you got
 * married", no "your happiest moment" -- only facts: a date, a count, a place), and the download
 * page's text lists facts only.
 *
 * This is the phone-side sibling of two already-built guards for the same principle: the
 * backend's `DataDownloadBuilderTests.cs` (T026a, commit 63a13783), which scans the generated
 * download-page HTML against `Footprint.Hub.UnitTests.Helpers.BannedWords`, and the web's
 * `secondStepWording.test.jsx` (T045), which scans upcoming screen source text against a shared
 * `FORBIDDEN_STEMS` list exported from `journalDesignMessages.js`. The mechanism here is the
 * same idea -- a hard-coded inventory of watched files, each scanned line-by-line for a banned
 * stem, with `it.skip` for any file that does not exist yet so a missing surface is reported as
 * skipped rather than as a silent, vacuous pass.
 *
 * ## Why a local word list, not a shared one
 *
 * Unlike the web repo, this repo has no existing shared "ask, don't assert" word list today --
 * checked first: no file under `src/` exports a `FORBIDDEN_STEMS`-shaped constant, and every
 * wording test already here (`eventWording.test.js`-style suites, `familyRecentreWording.test.js`,
 * etc.) checks specific rendered/source strings rather than scanning for banned stems. Rather
 * than invent a new shared module with no second caller yet (there is nowhere obviously "home"
 * for one), the list below is defined locally, copied stem-for-stem from the web's
 * `FORBIDDEN_STEMS` (`foot-print-web/src/pages/Settings/Journals/journalDesignMessages.js`) and
 * from the constitution's own example wording, so the two platforms agree on what counts as
 * "asserting meaning" even though each keeps its own copy. If a second mobile wording test ever
 * wants this same list, that is the moment to lift it into a shared module -- not before, per
 * this feature's own instruction not to invent a shared home that doesn't already exist.
 *
 * Known narrower-than-literal list: `FORBIDDEN_STEMS` matches "wedding" as a substring, not
 * "married" -- so literally "the day you got married" is not itself caught. This matches the
 * constitution's own example wording and both sibling lists (the web's `FORBIDDEN_STEMS`, the
 * backend's `BannedWords.All`), which are narrower in the same way; not a regression introduced
 * here, just a known limit of a substring scan worth naming rather than silently relying on.
 *
 * ## Which files are watched, and why
 *
 * None of this feature's new phone screens exist yet on this branch: T054/T055
 * (`SecondStepSignInScreen.js`), T057/T058 (`SecondStepSetupScreen.js`, `SpareCodesScreen.js`),
 * T056a/T058 (`SecondStepManageScreen.js`), T059/T060 (`DownloadMemoriesScreen.js`) and
 * T061/T062 (`WelcomeScreen.js`) all come later. Each is named below by its exact path from
 * tasks.md, not discovered by a directory walk -- so a later task cannot silently escape this
 * guard by landing its text somewhere else without that path being added here too. A file that
 * does not exist yet is `it.skip`-ed (reported as skipped, never as a false pass) and starts
 * being scanned for real the moment it exists; no further edit to *this* file is needed for that
 * one entry when that happens.
 *
 * `HelpScreen.js` is the one entry that is NOT new: it already exists (055), and this feature's
 * later tasks (T069a/T069) add a "Show the welcome"-equivalent row/button to it. It is watched
 * with a real (non-skipped) scan starting today -- verified clean of every `FORBIDDEN_STEMS` hit
 * as committed -- so a banned word landing in it at any point, before or after T069, is caught.
 *
 * Deliberately NOT watching `SettingsScreen.js`, even though several unrelated tasks (T056,
 * T058, T060, and others outside this feature) each add a line to it: it is a large,
 * multi-purpose, pre-existing file that several unrelated features already touch, the same
 * reason the web test deliberately excludes `SettingsPage.jsx`/`SecurityPanel.jsx` -- a shared
 * multi-tab host file would make the scan noisy with unrelated incidental substring hits (a
 * variable name, an unrelated sentence elsewhere in the file), not meaningful. Every dedicated
 * wording guard in either repo instead scans a small file dedicated to one feature's own text,
 * never a shared host it merely gains a row in.
 */

const fs = require('fs');
const path = require('path');

/**
 * Copied stem-for-stem from the web's `FORBIDDEN_STEMS`
 * (`foot-print-web/src/pages/Settings/Journals/journalDesignMessages.js`), so both platforms
 * agree on what counts as "asserting meaning." See the file header for why this is a local
 * copy rather than an import -- this repo has no shared module to import it from.
 */
const FORBIDDEN_STEMS = Object.freeze(['celebrat', 'wedding', 'funeral', 'happ', 'sad']);

const SRC = path.resolve(__dirname, '..', '..');

const WATCHED_FILES = [
  { file: path.join(SRC, 'screens', 'SecondStepSignInScreen.js'), task: 'T054/T055' },
  { file: path.join(SRC, 'screens', 'SecondStepSetupScreen.js'), task: 'T057/T058' },
  { file: path.join(SRC, 'screens', 'SpareCodesScreen.js'), task: 'T057/T058' },
  { file: path.join(SRC, 'screens', 'SecondStepManageScreen.js'), task: 'T056a/T058' },
  { file: path.join(SRC, 'screens', 'DownloadMemoriesScreen.js'), task: 'T059/T060' },
  { file: path.join(SRC, 'screens', 'WelcomeScreen.js'), task: 'T061/T062' },
  { file: path.join(SRC, 'screens', 'HelpScreen.js'), task: 'T069a/T069' },
];

/** Reads a file's raw source text, CRLF normalised to LF, mirroring
 * `familyRecentreWording.test.js`'s own `readSource` helper so a multi-line check does not
 * depend on which line-ending style a particular file happens to use. */
function readSourceNormalized(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function scanLinesForBannedStems(lines, stems) {
  const hits = [];
  lines.forEach((line, index) => {
    stems.forEach((stem) => {
      if (line.toLowerCase().includes(stem)) {
        hits.push({ line: index + 1, stem, text: line.trim() });
      }
    });
  });
  return hits;
}

describe('074 constitution I -- two-step sign-in and the memories download carry no asserted meaning', () => {
  it('the local forbidden-stem list matches the web one (same stems, not an independently invented list)', () => {
    expect(FORBIDDEN_STEMS).toEqual(['celebrat', 'wedding', 'funeral', 'happ', 'sad']);
  });

  it('the scan itself catches a banned stem and leaves a plain fact alone (proves the guard is not vacuous)', () => {
    const plantedSample = [
      'const COPY = {',
      '  title: "Celebrate your wedding day!",', // must be caught: "celebrat" and "wedding"
      '  body: "3 March 2026, Central Park, 2 people",', // a plain fact, must never be caught
      '};',
    ];

    const hits = scanLinesForBannedStems(plantedSample, FORBIDDEN_STEMS);

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.stem === 'wedding' && h.line === 2)).toBe(true);
    expect(hits.some((h) => h.stem === 'celebrat' && h.line === 2)).toBe(true);
    expect(hits.some((h) => h.line === 3)).toBe(false);
  });

  WATCHED_FILES.forEach(({ file, task }) => {
    const exists = fs.existsSync(file);
    const relative = path.relative(SRC, file).replace(/\\/g, '/');

    (exists ? it : it.skip)(
      `src/${relative} (${task}) carries no banned stem from FORBIDDEN_STEMS`,
      () => {
        const lines = readSourceNormalized(file).split('\n');
        const hits = scanLinesForBannedStems(lines, FORBIDDEN_STEMS);

        expect(
          hits.map((h) => `${relative}:${h.line} contains "${h.stem}": ${h.text}`).join('\n'),
        ).toBe('');
      },
    );
  });

  it("records which of this feature's watched files exist today, so this guard's own coverage can't drift unnoticed", () => {
    // Not itself a wording check -- it makes today's "most watched files are still skipped
    // because T054+ have not landed" state visible in the test report (jest shows a skip as a
    // skip, never as a false pass). This is NOT the mechanism that keeps an existing entry
    // scanned once its file lands -- that is automatic (the `exists ? it : it.skip` line above
    // picks it up with no edit here). What THIS test forces a deliberate edit for is different:
    // a brand-new file this feature adds wording to that isn't in WATCHED_FILES yet would
    // otherwise never be noticed, because nothing here walks the filesystem looking for new
    // surfaces -- only this hard-coded array decides what gets scanned at all. Update the
    // expected list below as each task above adds its file, or as a new surface is added to
    // WATCHED_FILES.
    const existing = WATCHED_FILES.filter(({ file }) => fs.existsSync(file)).map(({ file }) => path.basename(file));

    // 074 T058: SecondStepSetupScreen.js, SpareCodesScreen.js and SecondStepManageScreen.js now
    // exist, so their own entries above flip from `it.skip` to a real scan -- updated here per
    // this test's own instruction ("Update the expected list below as each task above adds its
    // file"), not a loosening of the guard itself.
    // 074 T060: DownloadMemoriesScreen.js now exists too, so its own entry flips the same way.
    // 074 T062: WelcomeScreen.js now exists too, so its own entry flips the same way.
    expect(existing).toEqual([
      'SecondStepSignInScreen.js',
      'SecondStepSetupScreen.js',
      'SpareCodesScreen.js',
      'SecondStepManageScreen.js',
      'DownloadMemoriesScreen.js',
      'WelcomeScreen.js',
      'HelpScreen.js',
    ]);
  });
});
