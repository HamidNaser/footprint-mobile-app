/**
 * Jest's configuration, moved out of `package.json` for one reason: **the test timezone has to
 * be pinned by code that runs in the process which starts jest**, and a JSON block cannot run a
 * line of code.
 *
 * ## Why this file exists
 *
 * Several suites need to run west of Greenwich, because a civil date read through a `Date` west
 * of Greenwich moves a New Year's morning memory into the previous December -- the defect those
 * suites exist to rule out (root `CLAUDE.md`: "A civil date is a day, not an instant").
 *
 * Six test files used to ask for that zone themselves, with `process.env.TZ =
 * 'America/Los_Angeles'` at module top. **That assignment does nothing at all.** Jest's test
 * sandbox hands each file a copy of `process` whose `env` is an ordinary object, so writing to
 * it never reaches Node's real environment store -- and it is that store's own setter which
 * tells V8 to drop its cached zone. Measured on this repo (Node 22.23, jest 29.7): with
 * `process.env.TZ = 'Asia/Tokyo'` set at module top, `Intl.DateTimeFormat().resolvedOptions()
 * .timeZone` still reported `America/Chicago`, the machine's own zone. `memoryPieces.test.js`
 * and `periodDate.test.js` had both already recorded the same finding in their own comments.
 *
 * The three `sameYearModel.*` suites of feature 036 each assert their zone really took effect
 * ("otherwise this block proves nothing"). On this laptop that assertion passed -- not because
 * the pin worked, but because the laptop sits in `America/Chicago`, which is negative-offset
 * anyway. On a GitHub runner, which is UTC, it failed. That is the whole of PR #70's
 * CI-only failure: the check was right and the mechanism underneath it was inert.
 *
 * ## Why here, and why this is not a "works on my machine" fix
 *
 * `TZ` has to be in the **environment** of the process that resolves the zone, not assigned
 * inside it later. Jest reads this file in its main process before it spawns a single worker,
 * and `jest-worker` gives each child `{...process.env}` at spawn time -- so every worker is born
 * with the zone already set, before one line of any test file's module code runs, and no amount
 * of worker reuse, scheduling or file ordering can get in front of it. Verified in pooled-worker
 * mode and under `--runInBand`; see `.sskit-review/ci-tz-fix-report.md`.
 *
 * It is also the same mechanism `scripts/test-tz.mjs` already uses (`env: { ...process.env, TZ }`
 * on the spawn) -- and the reason that script exists is that `TZ=... npx jest` is not a command
 * at all on the Windows machines this is built on.
 *
 * ## `process.env.TZ ||` and not a plain assignment
 *
 * An explicit `TZ` from the environment wins, so `scripts/test-tz.mjs` can still run the suite in
 * `UTC` and `Pacific/Auckland` as well as here. Nothing in the suite may therefore *require* a
 * negative offset from the ambient zone: a suite that needs one installs it itself
 * (`sameYear/__tests__/fixtures/westOfGreenwichDate.js`). What this default buys is that the
 * zone-sensitive suites have teeth in CI by default instead of only on a developer's machine that
 * happens to sit west of Greenwich -- and that CI and this laptop run the same zone.
 *
 * `jest.setup.js` checks the zone actually took effect, so a pin that silently fails can never
 * again be mistaken for one that worked. ⚠ **It also throws if `TZ` is unset at all**, which is
 * what would happen if the line below were deleted, reordered after something that resolves a
 * zone, or this file were superseded (moved back into `package.json`, or shadowed by a
 * `jest.config.ts`). Removing the line below does not quietly restore the old behaviour -- it
 * stops the suite with a message naming this file.
 */
process.env.TZ = process.env.TZ || 'America/Los_Angeles';

module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testTimeout: 15000,
  testPathIgnorePatterns: ['/node_modules/', '/__tests__/fixtures/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-maps|uuid))',
  ],
};
