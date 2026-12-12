# Releasing FootPrint

How a change gets from a branch to a tester's phone, and eventually to the App Store.

## The one thing to understand first

**TestFlight and the App Store are the same binary.** A `production` build uploads
to App Store Connect, appears in TestFlight, and is later *promoted* to store
review — without rebuilding. You never build a separate "App Store version." If
you did, you would ship something nobody tested.

So there is one release action (build → TestFlight) and one promotion gate
(TestFlight → store review).

---

## One-time setup

**All four steps below are COMPLETE as of 2026-08-05.** They are kept here as a
record of what was configured and how to redo it on a new machine or repo.

### 1. Upload the App Store Connect API key to EAS — DONE

The distribution certificate and provisioning profile were already on EAS
servers. The ASC API key (`AuthKey_687TV37PM6.p8`) was not — it existed only on
one local disk, making it both a CI blocker and a single point of loss.

Uploaded to EAS as **FootPrint ASC Key** (Key ID `687TV37PM6`). To redo it:

```bash
eas credentials --platform ios
# -> production -> App Store Connect API Key -> upload the .p8
```

`eas.json` no longer references `ascApiKeyPath`, so `eas submit` uses the
EAS-hosted key. The local `.p8` is kept as a fallback — store a copy somewhere
durable (password manager); it no longer needs to sit in the repo folder.

### 2. Initialize remote build numbers — DONE

`appVersionSource` is `remote`: EAS tracks `buildNumber` server-side and
increments it per build. Local `app.json` values are ignored.

Apple permanently rejects duplicate build numbers, and build **14** was already
uploaded, so the remote counter was seeded to 14 — the next production build is
**15**.

```bash
eas build:version:set --platform ios     # seeded to 14
eas build:version:get --platform ios     # verify -> "iOS buildNumber - 14"
```

`ios.buildNumber` and `android.versionCode` have been removed from `app.json`;
they are dead config under remote versioning and nothing in the app reads them.

### 3. Create the `production` GitHub Environment — DONE

Created with **required reviewer: HamidNaser** and `prevent_self_review: false`.

That last flag matters on a solo project: with self-review prevented, the only
reviewer could not approve their own deployment and the release button would
deadlock.

This is what makes the release button an approved, auditable action rather than
an anonymous one. It also means a misclick pauses for confirmation instead of
uploading to Apple.

### 4. Confirm the `EXPO_TOKEN` secret — DONE

Present in `Settings -> Secrets and variables -> Actions` (added 2026-05-26).
It is the only secret CI needs. Secret *values* are write-only — if it ever
needs replacing, mint a new one at expo.dev -> Access Tokens.

---

## Shipping to TestFlight

**Actions -> Release -> Run workflow.**

| Input | Use |
|---|---|
| `platform` | `ios` (Android is not submit-ready — see Known gaps) |
| `profile` | `production` for TestFlight/App Store; `preview` for ad-hoc internal builds |
| `submit` | `true` to upload to App Store Connect after building |

Approve the environment prompt. Build takes ~15–30 min, Apple processes the
upload for another 5–15 min, then it appears in
[TestFlight](https://appstoreconnect.apple.com/apps/6796826616/testflight/ios).

Releases are **manual by design**. Merging to `main` runs CI only — it never
builds and never ships.

### Which build is which?

`version` in `app.json` is set by hand and rarely changes, so every build looks
like `1.0.0` in TestFlight. The **build number** is the only thing that tells
them apart, and because `appVersionSource` is `remote` it lives on EAS's
servers, not in the repo.

The Release run reports it for you:

- The **Actions list** shows profile, platform and branch in the run title.
- The run's **Summary** opens with what is building — branch, commit and where
  the build lands — written before the build starts, then closes with the
  version and build number to look for in TestFlight.

TestFlight itself does not show the git commit. To go from a TestFlight build
back to source, open the [expo.dev builds
list](https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds)
— each build shows both its number and the commit it came from.

Remember that `preview` builds are `distribution: internal`; they never reach
TestFlight at all and are installed from the expo.dev link.

### Running it locally instead

Equivalent, and useful when CI is unavailable:

```bash
eas build --platform ios --profile production --auto-submit
```

Requires `git` on PATH (see Known gaps).

---

## Android

Android builds are installed from a link, not from an app store. Sending an
Android build to Google Play is **not available yet** (see the end of this
section).

### What to press

**Actions -> Release -> Run workflow**, then:

| Input | Use |
|---|---|
| `platform` | `android` (or `all` to build the iPhone and Android versions together) |
| `profile` | `preview` |
| `submit` | off |

Approve the environment prompt. The build takes roughly 15-30 minutes. The run
title ends with `(no upload)`.

### What the link does

When the build succeeds, the run's **Summary** shows one link to the Expo build
page. Opened on an Android phone, that page offers to install the app.

- Every run gets its own link. A second run does not overwrite the first, so
  an older link keeps installing the older build.
- With `platform` set to `all`, the Summary has two labelled sections, iPhone
  and Android, each with its own link and build number.
- If the build failed, there is no link. Look at the run's log and at the
  [builds list](https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds).
- If the link could not be read, the Summary points to the builds list instead.

### How a tester installs

1. Open the link on the Android phone.
2. Download and install the app.
3. The first time, the phone asks to allow installs from this source. Allow it
   once. This is the phone's own setting; nothing in the release can change it
   for you.

### The map needs the Android Maps key

The map is blank on Android unless the Android Maps key is set in Expo as
**`GOOGLE_MAPS_ANDROID_API_KEY`**, for both the `preview` and `production`
environments. Set it only there; never paste the key into the repository, a
chat or this document.

Each Android run checks this as best it can and says so in the Summary: if the
key is missing, the map will be blank until it is set; if the check could not
be made, the Summary carries a reminder.

### First Android build

If the first Android build stops because it needs an Android version counter,
run this once, then run the release again:

```bash
eas build:version:set --platform android
```

### Other profiles

- `development-device` is for a person with a development setup, not for
  family testers.
- `production` without the upload makes a build file only; it is not an
  install link.

### Not available yet

- **Sending to Google Play.** A `production` run with the upload on, for
  `android` or `all`, is stopped at the start with a plain message and nothing
  is built; the title ends with `-> blocked: Play not set up`. Run the iPhone
  upload on its own (`platform` `ios`), or run Android without the upload.
- **Google sign-in on Android.**

---

## Promoting to the App Store

**This step is deliberately not automated.**

`eas submit` uploads a build to App Store Connect; it does **not** submit it for
review. That final step happens in App Store Connect (or via fastlane / the ASC
API, if it ever becomes worth automating).

Keeping it manual is a choice, not a limitation. Releasing publicly is a business
decision tangled up with timing and marketing, and it is effectively
irreversible. It deserves a human pause.

1. Confirm the TestFlight build is genuinely tested.
2. App Store Connect -> your app -> **+ Version or Platform**, enter the
   marketing version (e.g. `1.0.1`).
3. Select **the already-tested build** from TestFlight. Do not rebuild.
4. Fill in what's new, screenshots, review notes.
5. Submit for review. Consider **phased release** for a gradual rollout.

### Marketing versions

`version` in `app.json` (e.g. `1.0.0`) is the user-visible version and stays
under manual control — bump it in its own commit when starting a new release
cycle. Only `buildNumber` is machine-managed.

---

## Known gaps

Tracked honestly so they are not mistaken for working features.

- **CI quality gates are hollow.** `npm run lint --if-present` is a no-op —
  eslint is not installed and there is no `lint` script, so the step passes
  having checked nothing. The jest suite is minimal. Both should be real before
  public launch.
- **No crash reporting.** There is no Sentry (or equivalent). Once real users
  exist, a production crash is invisible. This is the highest-value gap to close
  before launch.
- **Android submission is not configured.** `eas.json` points at
  `./google-service-account.json`, which does not exist. Android builds work;
  Android *submission* will fail until a Play service account is created.
- **`expo-updates` is installed but disabled**, from the SDK 54 TestFlight crash
  fix (`b04b8ee`). OTA updates for JS-only hotfixes are valuable but should be
  re-enabled deliberately, with a staged rollout — not casually.
- ~~**`git` is not installed system-wide on the primary dev machine.**~~ Fixed
  2026-08-05: Git for Windows 2.55.0 installed to `C:\Program Files\Git`. Before
  this, git existed only inside GitHub Desktop and `eas build` failed outright
  with *"git command not found"*.
