# Offline reload debugging report

## Phase 1 observations

- Reproduction command: `npm run test:e2e -- tests/e2e/resume-offline.spec.ts --grep 'a controlled production app shell reloads offline after an online load' --workers=1 --repeat-each=5`.
- Before the controlled offline reload, Chromium reported `navigator.onLine === false`, the visible offline status was present, and `sessionStorage['qiqi-forest:offline'] === 'true'`.
- On a failing reload, the new controlled document reported `navigator.onLine === true` while offline; the session marker was also absent. The app consequently initialized `online` to true and rendered no offline status.
- The initial online app shell is precached by Workbox's navigation fallback. The connectivity URL is `/manifest.webmanifest?online-check=<timestamp>`; generated Workbox only ignores `utm_` and `fbclid`, so this timestamp query does not match the manifest precache and must reach the network. Therefore a failed probe is authoritative evidence of offline connectivity, not a service-worker cache success.
- The application only ran its connectivity probe when the initial state was already offline (a remembered marker). In the failing state—browser online hint plus a missing marker—there was no probe and no recovery path to set offline.

## Root cause and fix

`navigator.onLine` is only a browser reachability hint and can be true after the controlled offline reload; the app treated it as authoritative when the session marker was missing. The effect now probes whenever the browser hint is not explicitly false, including startup. A non-aborted failed probe records offline state and shows the existing offline status; a successful probe retains the online state and clears any stale marker.

Only `src/app/App.tsx` and its component regression test changed. The Task 1 navigation files were not changed.

## TDD evidence

- RED: `npm test -- tests/components/GameScreen.test.tsx --run --reporter=verbose` before the production change: new test `shows offline status when the startup connectivity probe fails despite navigator reporting online` failed as expected: `expected "vi.fn()" to be called 1 times, but got 0 times`.
- GREEN focused: same command after the change: 44/44 passed.
- Real browser reproduction: `npm run test:e2e -- tests/e2e/resume-offline.spec.ts --grep 'a controlled production app shell reloads offline after an online load' --workers=1 --repeat-each=5`: 5/5 passed.
- Full Vitest: `npm test -- --run`: 24 files, 379/379 passed.
- Build: `npm run build`: passed; PWA generated 10 precache entries.
- Full Chromium: `npm run test:e2e -- --workers=1` was launched twice. Both runner sessions were externally interrupted after reporting progress through test 16/30 and before any failure; the test server had exited afterward. No complete 30-test result is asserted here.

## Concerns

- No behavior concern identified. The full Chromium gate needs one uninterrupted rerun at the integrator level because the local runner session ended before it emitted a final summary.

## Follow-up review correction

- Reviewer verification found that the first fix left a two-second `setInterval` active after a successful online startup probe.
- RED: the new `stops connectivity probes after a successful online startup check` test recorded its successful startup calls, advanced fake timers six seconds, and failed because the old interval added calls.
- GREEN: probes now run on startup and after an `online` event; only failed or non-OK probes schedule the next attempt. A successful probe schedules nothing.
- Focused Vitest passed 45/45. The production offline reload repeat command passed 5/5 after this correction.
- A subsequent review caught that an active request aborted by the five-second timeout did not schedule a retry. The minimal timeout regression was RED at one call after advancing seven seconds; after the correction it was GREEN in focused Vitest 46/46. The offline Chromium repeat was rerun and passed 5/5.
