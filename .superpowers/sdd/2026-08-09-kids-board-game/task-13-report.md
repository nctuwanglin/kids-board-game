# Task 13 Report — Audio, Rest Reminders, and Offline PWA

## Outcome

- Added a fixed Traditional Chinese coaching prompt map and a safe `playPrompt` controller. It never speaks before pointer/key interaction, honors the live parent voice setting, cancels obsolete speech, selects a `zh-TW`/Chinese browser voice, and returns `played`, `disabled`, `missing`, or `blocked` without throwing.
- Kept the animated, `aria-live` rabbit coach visible for every spoken prompt. Missing speech synthesis, missing voices, and browser playback rejection all fall back to the same visible prompt with no network speech dependency.
- Added a 15-minute active-foreground rest reminder. It counts only while GameScreen is mounted, visible, unpaused, and playing; hidden, paused, disabled, and terminal time do not count. Both rabbit-card actions reset the interval; `休息一下` enters the existing paused rest state and `再玩一小局` continues immediately.
- Added the exact fixed rabbit SVG generator using `sharp`, generated verified 192×192 and 512×512 PNG icons, and added `sharp` as a development dependency. The generated visual contains only the cream background, green ring, and centered white rabbit face.
- Configured `vite-plugin-pwa` 1.3 with prompt registration, a Traditional Chinese standalone manifest, local rabbit icons, application-asset precaching, and `/index.html` navigation fallback for offline SPA routes.
- Added safe update registration with no automatic reload. Update, offline-ready, and registration-error status stays behind the parent gate; `立即更新` applies the waiting worker without forcing a page reload, and all notices can be dismissed. Child routes never show update controls.
- Added an app-wide friendly offline message explaining that downloaded games remain playable. Raw browser/service-worker errors are never shown to children or parents.

## TDD evidence

- Baseline: 20 files and 341/341 tests passed.
- Audio/rest RED: the audio suite could not resolve the missing controller and all 7 rest tests failed because no reminder dialog existed.
- Audio/rest GREEN: 2 files and 16/16 tests passed.
- PWA/parent RED: 4 selected integration tests failed because update controls, parent registration status, and the friendly offline banner were absent.
- PWA/parent GREEN: all 4 selected integration tests passed, followed by a production App test proving a registered update stays outside child routes and runs only from the unlocked parent UI.
- Coverage includes blocked/disabled/missing speech, first-interaction gating, cancellation ordering, latest rapid prompt, `zh-TW`, live voice-off behavior, 899,999/900,000ms timer boundaries, visibility pause, manual pause/resume, both reset actions, setting 0, StrictMode/unmount cleanup, parent gating, offline copy, generated PNG metadata, manifest fields, precache contents, and navigation fallback.

## Verification

- Focused audio/rest verification — 2 files and 16/16 tests passed.
- Focused GameScreen/ParentArea/audio/rest verification — 4 files and 95/95 tests passed before the final App registration case was added.
- Production artifact test runs the real icon generator and production build, then validates both source/dist PNG dimensions, manifest values, service-worker/Workbox output, precached app shell/icons, and `/index.html` navigation fallback.
- Final full Vitest verification — 23 files and 364/364 tests passed.
- `npm run build` — TypeScript and Vite production build passed; Workbox generated a 10-entry precache, `dist/manifest.webmanifest`, `dist/sw.js`, and `dist/workbox-*.js`.
- `git diff --check` — passed with no whitespace errors.

## E2E boundary

Playwright was not requested or run because the external quota is unavailable, as directed in the task brief. No browser E2E result is claimed. Evidence is bounded to Vitest component/integration tests, the real icon generator, TypeScript/Vite production build, and direct inspection of generated PWA artifacts.

## Review fix round 1/5

- Reworked speech results around real browser events: `played` is returned only after the utterance starts, asynchronous errors and synchronous throws return `blocked`, pre-interaction remains `disabled`, and unavailable APIs/voices remain `missing`. Rapid replacement and explicit disposal now settle pending promises, remove listeners and timers, ignore stale events, and use an 8-second bounded fallback for engines that emit neither event.
- Intercepted `vite-plugin-pwa`'s `onNeedReload` callback explicitly. A controller change now produces the parent-only `更新已準備好，下次開啟時生效。` status; no reload is requested. The parent update action is guarded so it invokes the updater once even under repeated clicks.
- Paused rest-time accrual whenever the narrow Jungle notice replaces the playable board (`<336px`) or the local-player handoff overlay blocks interaction. The safe viewport hook supports `matchMedia`, resize fallback, the exact 335/336 boundary, non-Jungle compact play, and listener cleanup.
- Made icon generation callable with an optional output directory. Pixel tests now generate into a disposable temporary directory and compare raw pixels against an independently embedded exact SVG, so tests never overwrite tracked production icons; normal generation still defaults to `public/icons`.
- Review RED evidence: the new focused selection initially had 12 failures across audio lifecycle, PWA reload interception, prepared parent status, narrow/handoff timing, and hermetic icon generation.
- Review focused GREEN: 7 files and 126/126 tests passed, including shared and Jungle GameScreen integration.
- Review final GREEN: 24 files and 373/373 tests passed.
- Re-ran `npm run generate:icons` and `npm run build`. Direct artifact assertions verified both public/dist PNG sizes, the Traditional Chinese standalone manifest, Workbox and navigation fallback, precached icons, and production main-bundle wiring for both `onNeedReload` and `onUpdatePrepared`.
- `git diff --check` passed. Playwright was not requested or run, and no browser E2E result is claimed.

## Review fix round 2/5

- Kept parent voice-off as `disabled`, while reporting the temporary pre-interaction speech gate as `blocked`; both paths remain silent and are covered independently.
- Removed the optimistic `update-prepared` transition from the updater promise. Only the service worker `onNeedReload` lifecycle callback can now establish the parent-only prepared status; a resolved updater alone leaves the status unprepared, and repeated update requests remain guarded.
- Review RED evidence: the two new regressions failed against round 1 because pre-interaction returned `disabled` and a resolved updater immediately showed prepared copy.
- Review focused GREEN: audio, PWA registration, and ParentArea/App integration passed 54/54 tests.
- Review final GREEN: 24 files and 373/373 tests passed. Icon generation and the production PWA build also passed with a 10-entry precache and generated manifest/service-worker artifacts.
- `git diff --check` passed. The existing real-browser quota boundary remains unchanged, so no fresh Playwright result is claimed.
