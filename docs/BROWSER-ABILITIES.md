# Mobile app in the phone browser: abilities and checks

Feature 076. The mobile app's browser build (`npm run build:web`) is served from the website's
bucket under the prefix `__phone/` and runs at `https://aqrava.com`. This file records what was
checked about it. Later sections (what the browser cannot do) are added by later tasks.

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
| `expo-sqlite` | `database/index.js` | **Web sibling** (`database/index.web.js`, an in-memory store saved to `localStorage`). Works, but it is not the phone's database: it is lost if the person clears site data, private mode may not save it, and `localStorage` is small (a few MB), so many entries or photos' details can fill it. Test files `require('expo-sqlite')` only under jest. |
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
