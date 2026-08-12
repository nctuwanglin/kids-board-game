# SDD ledger — plan: /Users/wanglin/kids-board-game/.worktrees/qiqi-forest-prototype/docs/superpowers/plans/2026-08-12-remove-bottom-nav.md

Branch start: `354c528`
Task 1: implementation pending from base `354c528`; baseline ForestMap 5/5 passed
Task 2: deployment pending after Task 1 review and full verification
Task 1: implementation complete at `5505935`; focused 57/57, Vitest 378/378, build passed, Chromium 29/30 with reproducible unrelated offline reload failure
Task 1: complete (commits `354c528..5505935`, spec compliance and code quality approved; no findings)
Acceptance blocker before Task 2: diagnose and correct reproducible offline app-shell reload failure; Task 1 reviewer confirmed no causal overlap with navigation diff
Task 1: complete — `5505935 refactor: simplify forest map navigation`; TDD RED verified then focused GREEN 57/57, full Vitest 378/378, production build passed. Real Playwright ran 30 Chromium tests: 29 passed, 1 reproducible out-of-scope offline reload failure in `tests/e2e/resume-offline.spec.ts`; report: `task-1-report.md`.
Offline acceptance blocker: root cause found in startup reliance on `navigator.onLine` when the controlled reload loses its session marker; diagnostic evidence and TDD report: `offline-debug-report.md`. Focused offline Chromium repeat passed 5/5; full Vitest passed 379/379 and build passed. Two full Chromium attempts were externally interrupted after test 16/30 without a failure summary; final full gate remains for integration.
Offline follow-up: review found success-path polling after `1204b07`. Added an online-success no-poll regression; changed retry scheduling to run only after a failed or non-OK probe. Focused Vitest 45/45 and real offline Chromium repeat 5/5 passed.
Offline follow-up: timeout abort retry regression RED at 1 call after 7 seconds, then GREEN at focused 46/46; full build and real offline Chromium repeat 5/5 passed.
