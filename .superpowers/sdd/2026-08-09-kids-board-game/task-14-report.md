# Task 14 Report — Full-flow, Responsive, Accessibility, and Recovery Acceptance

## Outcome

- Added five production-route smoke cases that take Xiangqi, Chess, Checkers, Jungle, and Reversi through both the NPC and local two-player choices into their real free-play boards.
- Added recovery coverage for a persisted legal Reversi move across reload/re-entry, a controlled production PWA shell across an offline reload, and throwing `localStorage` writes while the in-memory game remains playable and the warning stays behind the parent gate.
- Added the three required 390×844, 768×1024, and 1024×768 child-flow viewport cases. Each measures document overflow, a square Reversi board within one pixel, computed accessible names, viewport containment, and at least 48×48 geometry for every visible enabled child control.
- Added a production journey that completes the first Reversi lesson, verifies the fixed Panda Leaf reward, places and removes it in the treehouse, observes the three-second parent-gate progress, verifies the lesson summary, changes settings, reloads, and verifies persistence.
- Switched Playwright's web server from the Vite development server to the production preview so the offline acceptance case targets the generated service worker. `pretest:e2e` builds and type-checks before browser execution; `test:e2e:list` provides an explicit static-discovery command.
- Added a privacy-limited child-usability script with a 30-second demonstration, a three-minute independent task, age-band-only recording, the three required child outcomes, objective confusion notes, and a four-of-five passing threshold.

## Acceptance design

- The new specs use the real ForestMap, ModePicker, GameScreen, Treehouse, ParentGate, ParentArea, storage schema, and generated service worker. No test-only production route or application bypass was added.
- Existing detailed Checkers, Chess, and Xiangqi geometry specs were preserved. The new responsive file covers the cross-screen map → mode → activity → Reversi path instead of duplicating those game-specific assertions.
- Board persistence compares independently observed cell labels, piece colours, and legal-destination classes before and after reload/re-entry.
- The storage-failure case injects only the external failing boundary (`Storage.prototype.setItem`) and checks application behavior rather than mock calls.

## Verified in this task

- Baseline full Vitest before edits: 24 files, 373/373 tests passed.
- Final `npm test -- --run`: 24 files, 373/373 tests passed.
- Final `npm run build`: TypeScript project build and Vite production build passed; PWA generated the manifest, service worker, and Workbox bundle.
- Final `npm run test:e2e -- --list`: the package pre-hook repeated the production build/type validation, then Playwright statically discovered 30 tests in 7 files (18 preserved tests plus 12 Task 14 tests).
- The static listing loaded the final Playwright configuration and every spec without parse, import, duplicate-title, or TypeScript build errors.
- `git diff --cached --check` passed with no whitespace errors across tracked and newly added files.

## Explicitly not fresh-run

- Chromium installation was not run.
- The Playwright suite was not executed against a local server, and no browser process was launched or retried. The known external quota approval was already denied; this task did not attempt to bypass it.
- Therefore the 30 Playwright cases are statically validated acceptance specifications, not fresh browser PASS evidence. Historical browser results from earlier tasks are not counted as Task 14 verification.
- The real five-child usability study remains a family testing activity and was not performed here.
- The Task 14 release gate is **not complete** until the full Playwright suite passes in a permitted real-browser environment and at least four of five children meet the manual script threshold.

## Final hardening round

- Replaced the broad failed-storage E2E piece-count check with a stable 64-position `B`/`W`/`.` board snapshot. The case now captures the board immediately after the first failed save and requires the second legal in-memory move to change that exact state, preventing an initial-count false positive.
- Verified the deferred Task 3 concern against the real recovery path: `Object.assign` with a parsed own `__proto__` key changed the `savedGames` dictionary prototype and exposed an inherited attacker value, while the V1 validated path retained reserved own keys.
- Added supported-V1 and legacy-recovery regressions. Both require `__proto__`, `constructor`, and `prototype` saved-game keys to be dropped, the dictionary prototype and global `Object.prototype` to remain intact, and a normal `reversi:local-two-player:free` save to survive unchanged.
- Storage TDD RED: focused storage had 2 expected failures, one for each load path. GREEN: 1 file and 14/14 tests passed.
- Final full Vitest: 24 files and 375/375 tests passed. `npm run build` passed, including PWA production artifacts. `npm run test:e2e -- --list` repeated the build/type validation and statically discovered 30 tests in 7 files.
- No local server or browser was started. The real-browser and five-child release gates remain open exactly as documented above.

## Hardening fix round 2

- Split the two board contracts instead of sharing the simplified storage-failure snapshot. Reload/resume equality again records every cell's accessible label, `B`/`W`/empty piece state, and `legal-cell` state, so a restored board with the right piece placement but the wrong turn or legal destinations cannot pass. The 64-character position-only snapshot remains limited to proving consecutive in-memory moves during failed storage writes.
- Focused static discovery found all 3 resume/offline cases. Full Vitest passed 24 files and 375/375 tests; `npm run build` passed; the full package-integrated static listing repeated the build/type check and found 30 tests in 7 files.
- Verification remains bounded to Playwright static discovery; no local server or browser was started.

## Real-browser execution — 2026-08-12

- The first permitted Chromium run executed all 30 cases against the production preview: 26 passed and 4 failed. Three failures exposed 48×34 Reversi rows at every required viewport; one exposed Chromium resetting `navigator.onLine` to `true` after an offline service-worker reload.
- Added explicit Reversi grid rows so every enabled 8×8 cell retains a 48×48 target. Added same-tab offline-event memory so the friendly offline notice survives an app-shell reload until a real `online` event clears it; unavailable session storage still falls back safely to in-memory status.
- TDD evidence: the new app-shell reload component case failed before the network-state change, then the focused component suite passed 42/42. The original four browser failures then passed 4/4 in a single-worker Chromium rerun.
- Final fresh verification: full Vitest passed 24 files and 376/376 tests. The production build generated the manifest, service worker, Workbox bundle, and 10-entry precache. Full Chromium acceptance passed 30/30 tests using three workers in 24.6 seconds.
- The automated browser gate is now complete. The separate real five-child usability study remains open and still requires at least four of five children to meet the manual-script threshold.

## Real-browser review fix

- Closed the stale offline-marker edge case identified in review. While a remembered offline state is active and Chromium reports `navigator.onLine === true`, the app now checks a cache-busted same-origin manifest URL every two seconds. A successful non-cached response clears the marker and notice even when Chromium emits no `online` event; failed requests keep the offline notice visible.
- The probe runs only for the remembered-offline mismatch, stops immediately after recovery or unmount, and performs no cross-origin request. Session-storage access and failed network requests remain guarded.
- RED evidence: the component case failed when recovery occurred without an `online` event, and the real Chromium case timed out with the stale banner after connectivity was restored. GREEN: focused component passed 42/42 and the full offline service-worker journey passed in Chromium, including post-recovery notice removal.
- Final fresh verification after the review fix: full Vitest passed 24 files and 376/376 tests; the production PWA build passed; full Chromium acceptance passed 30/30 tests using three workers in 25.1 seconds.

## Connectivity probe lifecycle fix

- Bounded the recovery probe to one in-flight request. Each request has a five-second `AbortController` timeout; interval ticks are ignored while it is pending, and unmount/recovery cleanup aborts the active request and clears the interval.
- RED evidence: a never-settling fetch was invoked three times in four seconds before the fix. GREEN: it remains one request, its signal is aborted on unmount, and no later timer creates another request.
- Final fresh verification: full Vitest passed 24 files and 377/377 tests; the production PWA build passed; full Chromium acceptance passed 30/30 tests using three workers in 25.1 seconds.
