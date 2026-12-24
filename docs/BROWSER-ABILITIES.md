# Mobile app in the phone browser: abilities and checks

Feature 076. The mobile app's browser build (`npm run build:web`) is served from the website's
bucket under the prefix `__phone/` and runs at `https://aqrava.com`. This file records what was
checked about it. The sections below are in the order the work was done.

**New here? Start with the next section**, which says how to build and run the phone version, what the
browser can and cannot do, and who deploys it.

## How to build and run the phone version, and what to expect, T034

The phone version is the same mobile app, built for the browser. Nothing is redrawn for it: the screens
and the look are the installed app's. Metro picks a `.web.js` file over its plain twin only on the
web build, so the iOS and Android apps do not change (`metro.config.js` is never edited).

**Build it**

```bash
npm install
npm run build:web        # runs: expo export --platform web, and writes the site into dist/
```

**Run it on your computer**

```bash
npx expo start --web     # live, reloads as you edit; opens in the browser
# or, to see the built site exactly as it will be served:
npx serve dist
```

In either case, make the browser window phone-sized (390 wide, 844 high is the usual check).

**What the browser can do.** Choose a photo or file; take a photo (on a secure page, `https` or
`localhost`); record a voice note (secure page, with permission); use the phone's position (secure page,
with permission); keep what you write in the browser's own storage; show a plain notice when the
connection drops.

**What it cannot do.** Most of these show a short message in plain words, or offer something else (choose
a photo, type instead); none leaves a blank screen. Recording a video and background location show no
message because the browser version simply does not offer them. The wording lives in one place,
`src/services/browserAbilities.web.js`.

- Import a whole photo library (it can only open the browser's file chooser).
- Record a video: the browser camera takes photos only (the installed app's camera has a Photo shutter and a Video shutter).
- Record or use the camera or position when the page is not secure, or the person said no.
- Keep what is written if the browser's storage is full or switched off (a private window). What is
  written while offline stays in this browser on this phone only.
- Use the position in the background (not offered), and show a map (a placeholder is shown).
- "Wifi only" sync: it syncs only when the browser says it is on wifi or ethernet. Most browsers do not
  say, so there it does not sync (the person's mobile data is never used by guess). "Cloud sync" mode is
  not affected.

**Not the same as the installed app:** an unsaved draft's text comes back after a reload, but a photo or
recording kept in it is lost when the page reloads, and the draft says so. (Until the final review the
web database did not keep the `capture_drafts` table at all, so the whole draft, text included, was lost
silently; it now does, see *The web database* below.) Phones with a notch get the whole screen (`viewport-fit=cover`), and the
screens pad themselves by the notch as the installed app does.

**One origin, one sign-in.** The phone version and the website are served from the same address
(`https://aqrava.com`), so they share the browser's storage and the same sign-in keys,
`footprint_access_token` and `footprint_refresh_token` in `localStorage`: signing in on one signs in the
other. Signing out is not quite symmetric. The phone version's logout (`AuthContext.logout` and
`SecureTokenStore.web.js` `clearTokens`) removes both tokens, `footprint_token_expiry` and its own
profile `@footprint_auth`, but leaves the website's profile `footprint_user`. The website's logout
(`src/services/authService.js` in `foot-print-web`) removes both tokens and `footprint_user`, but leaves
the phone version's `@footprint_auth`, `footprint_token_expiry` and its local data `footprint_db`. So a
stale profile key can remain in the other version after signing out of one; the tokens themselves are
gone either way.

**Size of the first download.** Measured 2026-12-24 (`npm run build:web`, then the files in
`dist/_expo/static/js`): two files, 3,432,754 bytes in total (3,387,488 and 45,266), about 929 KB
gzip-compressed (913,818 and 14,774 with `gzip -9`). The plan's goal is a first screen no slower than
the website's on the same phone; this figure is the input to that check on a real phone, not the check.

**The deploy is manual.** Nothing deploys by itself. The owner runs the workflow `deploy-web.yml`
(`.github/workflows/deploy-web.yml`) from the Actions tab and types `deploy` to confirm. It builds the site
and copies it into the `__phone/` folder of the website's bucket; it never touches the website itself. An
agent or a builder never runs it. It runs the test suite before it builds, so a failing build is never
shipped. It needs the repository secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`
and **`CLOUDFRONT_DISTRIBUTION_ID`** (for the `__phone/*` invalidation); adding that last one is the
owner's step O2. A phone is sent to this build only once the owner has switched the phone rule on (it
ships switched off).

## Review stage: how `sskit-review` sees the phone version, T036

No real account and no deployed API are needed, and none should be used.

1. In `footprint-mobile-app`, run `npm install` once, then
   `EXPO_PUBLIC_BACKEND_API_URL=http://localhost:9 npx expo start --web`
   (PowerShell: `$env:EXPO_PUBLIC_BACKEND_API_URL='http://localhost:9'; npx expo start --web`).
   The address points at nothing on purpose, so no request can reach the real server.
2. Open the address Expo prints, with the browser window set to 390 wide and 844 high (the browser's
   device toolbar, "iPhone 12 Pro" or a custom size).
3. What is reachable without an account: the sign-in screen and the offline notice
   (switch the browser's network to Offline). Screens behind sign-in need a real session, which a review
   does not have; for those, the repository's own fixtures are the evidence. They are plain data
   (`src/services/testFixtures/`, and the `fixtures/` folders beside the tests, such as
   `src/screens/__tests__/fixtures/`), loaded by the Jest tests, not by the browser. Run
   `npx jest <path>` for the screen in question; `npm test` runs them all.
4. Check `npx expo export --platform web` still succeeds and `dist/index.html` has a viewport meta.

## Backend preflight (CORS) check, T009

**Date:** 2026-12-24. **Method:** plain `curl`, read-only (an `OPTIONS` preflight; no AWS command,
nothing changed). **Result: the Aqrava origin is allowed.**

```bash
curl -i -X OPTIONS https://api.aqrava.com/api/auth/login \
  -H "Origin: https://aqrava.com" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: authorization,content-type"
```

Answer: `HTTP/1.1 204 No Content` with

```
Access-Control-Allow-Origin: https://aqrava.com
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: POST
Access-Control-Allow-Headers: authorization,content-type
Vary: Origin
```

Also checked with `Access-Control-Request-Method` of `GET`, `PUT`, `PATCH` and `DELETE` against
`/api/journal` with the extra header `x-device-id`: each answered 204, allowed `https://aqrava.com`
and echoed the requested method and headers. The same preflight from `Origin: https://evil.example`
returned no `Access-Control-Allow-Origin`, so the allowance is for the Aqrava origin only.

Conclusion: the phone version, served from `https://aqrava.com`, can call the backend the same way
the website does. Not covered here: the real (non-preflight) responses carrying the CORS headers
for every endpoint, which is exercised end to end when the build is tried on a phone.

## Audit: what the browser build does with each phone ability, T022

**Date:** 2026-12-24. **Method:** `git grep` on `HEAD` for every import (and every `require`) of the
ten libraries in `src/` and `App.js`, a second search with a wider pattern, then reading each
caller and the library's own web code in `node_modules/<lib>` (`*.web.js`, "unavailable on web"
stubs). `npx expo export --platform web` succeeds, so no module fails to *bundle*; what follows is
what happens at *run time*, judged by reading. Anything that only a real phone can settle says
"needs the real-phone checklist".

Verdicts: **works** (the library has a real web implementation), **web sibling** (the app has its
own `.web.js` that replaces the file on web), **crashes** (throws or renders wrong when reached on
web), **silent** (does nothing and says nothing).

`expo-av` is **not imported anywhere** (checked twice: the import pattern and a plain-text search
for `expo-av`; every hit is a comment). The app uses `expo-audio` and `expo-video` instead, which
this audit also notes because voice is an ability in FR-009.

| Library | Imported by (non-test) | What the browser build does today |
|---|---|---|
| `expo-camera` | `components/media/CameraCapture.js`, `components/capture/DualShutterCamera.js` | `CameraCapture` has a **web sibling** (a "not available" stub, no way to pick instead). `DualShutterCamera` has **no sibling**; it is used by `screens/capture/CaptureScreen.js`. expo-camera has its own web code (`getUserMedia`), and the camera needs a secure page, so on `https://aqrava.com` it may run, but the dual shutter (front and back at once) is not something a browser does. Verdict: **unsure, probably wrong or silent**; needs the real-phone checklist. |
| `expo-av` | none | Not used. Nothing to do. |
| `expo-audio` (voice) | `media/AudioRecorder.js`, `capture/VoiceRecorderBar.js`, `screens/InterviewModeScreen.js`, `journal/VoicePlayer.js`, `media/AudioPlayer.js` | `AudioRecorder` and `AudioPlayer` have **web siblings** (stubs saying "Audio Recording Not Available"). `VoiceRecorderBar`, `InterviewModeScreen` and `VoicePlayer` have **no sibling**; they call expo-audio directly. expo-audio does have a web recorder, but permission and the file it returns differ from a phone's. Verdict: **unsure, may fail silently**; needs the real-phone checklist. |
| `expo-image-picker` | `media/MediaPicker.js`, `screens/InterviewModeScreen.js` | `MediaPicker` has a **web sibling** using an HTML file input (a real way to choose a photo). `InterviewModeScreen` calls `launchImageLibraryAsync` itself; expo-image-picker has a web version that opens the same file input, so it **works** but yields a `blob:` or data URI, not a file path. |
| `expo-media-library` | `media/MediaPicker.js` | Covered by the `MediaPicker.web.js` sibling, which does not import it. The library's own web module is a stub that always answers "undetermined". Photo import by scanning the library (`runPhotoImport`) cannot work in a browser. Verdict: **silent if reached** (the permission never becomes granted). |
| `expo-video-thumbnails` | `media/VideoThumbnail.js` | **Web sibling** (`VideoThumbnail.web.js`). |
| `expo-location` | `services/LocationService.js`, `hooks/usePlaceRuleCheck.js` | **Works** in principle: expo-location's web code uses `navigator.geolocation`, and only on a secure page. Background permission and background updates do not exist on the web. If the person says no, the library answers "denied" and the app carries on only if the caller handles it. No sibling, no message. Verdict: **works, but nothing tells the person why it failed**; needs the real-phone checklist. |
| `expo-file-system` (`/legacy`) | `api/MediaApi.js`, `services/FileService.js`, `services/CaptureDraftStore.js`, `services/AccountWipe.js`, `utils/contentHash.js`, `components/places/ShareMemorySheet.js` | `MediaApi` has a **web sibling** (`MediaApi.web.js`, uses `fetch` and `Blob`). The other five have **no sibling**. On web the library's legacy module is a shim where `documentDirectory` and `cacheDirectory` are `null` and the file calls are missing, so `FileService` (paths become `"nullmedia/"`), `CaptureDraftStore` (capture drafts), `contentHash` (hashing a picked photo) and `ShareMemorySheet` (saving a card to share) **crash or silently fail** when reached. `AccountWipe` only runs on sign-out and fails inside its own error handling. |
| `expo-sqlite` | `database/index.js` | **Web sibling** (`database/index.web.js`, an in-memory store saved to `localStorage`; since the final review it runs the app's own statements, see *The web database* below). Works, but it is not the phone's database: it is lost if the person clears site data, private mode may not save it, and `localStorage` is small (a few MB), so many entries or photos' details can fill it. Test files `require('expo-sqlite')` only under jest. |
| `@react-native-community/netinfo` | `sync/NetworkMonitor.js`, `screens/LoginScreen.js` (native only: guarded by `Platform.OS !== 'web'`), `data/pendingAnswers.js` | The library has web code (`navigator.onLine` plus the `online` and `offline` events), so **works**. `onLine` is only "a network is attached", not "the internet answers", so it can say online when the server cannot be reached. `NetworkMonitor` has no sibling and does not tell the person when they are offline. |
| `react-native-maps` | 10 files in `components/map/`, `components/timeline/`, `components/journal/` | Every one has a **web sibling** (placeholder text, "maps are not supported on web"); `EntryGalleryModal.js` also `require`s the library lazily, behind a web check. The placeholder is plain text but does not say what to do instead. |

### What each later task must do

| Task | Ability | What it must do |
|---|---|---|
| T027 | Photos and files | Make `InterviewModeScreen`'s picker and the import-from-library path say "pick a photo instead" on web; give `contentHash`, `FileService`, `CaptureDraftStore` and `ShareMemorySheet` a web path (blob and `fetch`) or a clear message, so nothing is called with a `null` directory. |
| T028 | Camera | Give `DualShutterCamera` (the capture screen) a web path: a plain camera on a secure page, or the message "Your browser can't use the camera here..." with "choose a photo instead". Update `CameraCapture.web.js` to use the shared message. |
| T029 | Voice | Give `VoiceRecorderBar` and `InterviewModeScreen` recording a check first; where the microphone is not available, show the message and let the person type instead. Keep `AudioRecorder.web.js` text in step. |
| T030 | Location | Check `navigator.geolocation` and a secure page; on "denied" show how to allow it and carry on without a place. Remove background-location calls on web. |
| T031 | Connection (offline) | Make `NetworkMonitor` show the plain "You're offline" notice from `navigator.onLine`; say that offline writes on web are kept only in this browser's storage; use the storage check before relying on `database/index.web.js`. |

All five read the answers from `src/services/browserAbilities` (added in T024; `src/web/abilities.js` re-exports it for the screens), so the wording lives in
one place.

The error boundary (`src/components/WebErrorBoundary.web.js`) does not catch errors thrown before
the first render, in async code (promises, timers) or in event handlers; React only hands it errors
from rendering.

## Connection and stored data in the phone browser, T031

What the person sees, and what is and is not promised.

- **A small bar at the top** (`src/components/NoConnectionBanner.web.js`, mounted in `App.js` on the web build only; iOS and Android keep their tree) says in plain words when the browser reports no connection (`navigator.onLine`, and the `online` / `offline` events, through `src/sync/NetworkMonitor.web.js`) and when the browser cannot keep what is written. It shows nothing otherwise. It uses the amber fill the app's "Connecting" banner already uses.
- **"Opening with no connection" means precisely this.** A phone that has never loaded the page cannot get the app at all with no connection: there is no service worker (adding one is out of scope), so the browser shows its own offline page. What this feature covers is the app **once it has loaded, or is reloaded from the browser's own cache**, with no connection: it shows the plain message, not a blank page. A connection lost after loading shows the bar as soon as the browser says so.
- **What offline writes mean on the web.** What is written while offline is kept only in this browser's storage on this phone (`database/index.web.js` saves to `localStorage`), so the message says to come back to it in the same browser. It does **not** promise it is "sent when you're back online": the web database is a simplified stand-in for the phone's SQLite. (Since the final review the sync queue on it is tested to send each operation once and to leave completed ones out, see *The web database* below, but no real-phone run has shown an offline write replaying.) The earlier wording ("what you do is sent when you're back online") was softened for that reason. `BrowserAbilities` `connection` now reads: "You're offline. Some things need a connection. What you write now is kept only in this browser on this phone, so come back to it in the same browser."
- **Storage is checked before it is relied on.** `initializeDatabase()` runs the storage check, and every save to `localStorage` that fails (full, or switched off in a private window) raises the plain "Your browser can't keep things on this device right now" message in the same bar, which clears when a later save works. `getStorageProblem()` and `onStorageProblem()` are how the bar reads it.
- **Unsaved drafts after a reload.** A piece captured in the browser is kept as a `blob:` address, which the browser lets go of when the page reloads. When a draft is restored on the web, `CaptureDraftStore.load` checks each such piece, drops the ones that can no longer be read, and sets `droppedPieces` and `droppedMessage`; the capture screen shows the message in its existing notice. Text pieces and remote media are never checked; iOS and Android are untouched. The notice is handed back once, beside the draft, and not kept on it; the stored row is rewritten without the lost pieces, so the next visit has nothing to report.
- **Not covered.** "Online" from the browser only means a network is attached, not that the server answers (see the audit row for `@react-native-community/netinfo`). No real-phone checklist run is part of this task.

## The web database, final review

`src/database/index.web.js` used to know six table names and recognise SQL by substring. Three
things followed, all silent: `INSERT INTO capture_drafts` stored nothing (so an unsaved capture,
text included, was gone after a reload); `WHERE status = ?` on `sync_queue` returned completed
operations too, and `UPDATE ... SET` matched on `local_id` and only bumped `updated_at`, so
`SyncQueue.markCompleted` never took effect and every sync cycle re-sent the same operations; and an
entry edit (`UPDATE journal_entries SET ...`) never reached the stored row.

Now every table comes from the native schema (`src/database/schema.js`: columns, primary key and
defaults), and statements run through `src/database/webSql.js`, a small engine for exactly the
statement shapes the app issues (listed at the top of that file; `index.web.sql.test.js` runs each
one). It honours `WHERE`, `ORDER BY`, `LIMIT ? OFFSET ?`, `GROUP BY` with `COUNT`, `UPDATE ... SET`,
`ON CONFLICT ... DO UPDATE`, `INSERT OR REPLACE / IGNORE`, refuses a duplicate primary key as SQLite
does, and adds `withTransactionAsync` (which `SyncQueue.enqueueBatch` needs). A statement it cannot run
throws instead of doing nothing. Tables the old web database did not keep, and what writes them:
`capture_drafts` (CaptureDraftStore, unsaved captures), `media_queue` (DatabaseService.queueMedia:
capture, PlaceMemory, JournalService, SyncEngine media uploads), `photo_metadata` (savePhotoMetadata:
import), `sync_metadata` (SyncEngine's pull cursor), `cached_users` (cacheUser) and `cached_comments`
(declared, no writer found).

The Hub de-duplicates a batch-sync create by its client id (`JournalsController.cs` 1515-1518, a
unique `(userId, clientId)` index in `MongoDbIndexInitializer.cs` 139-149), so a re-sent batch create
does not make a second memory; the single-entry create the fallback uses carries no client id and is
not de-duplicated.

