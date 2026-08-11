# Task 12 Report — Protected Parent Area

## Outcome

- Added a protected parent area reached from the forest map. It relocks whenever the route is left and requires one uninterrupted three-second pointer or keyboard hold before entry.
- Added a safe return to the forest map from the locked gate, visible hold progress, cancellation for release/leave/blur/pointer loss, and 48px adult controls.
- Added persisted NPC difficulty, voice, sound, move-hint, rest-reminder, and two-player rotation settings with friendly storage-failure warnings.
- Added truthful progress, completed-game, and sticker summaries from the current application data, including empty states and non-technical fallback copy.
- Added the exact two-step destructive reset flow. Cancel and Escape preserve data; a failed clear preserves the original data and reports the failure; a successful clear restores defaults and returns to the map.
- Wired settings and persistence through live application state so memory-only changes survive route changes when browser storage is unavailable. Move hints and local two-player board rotation now honor parent settings.

## TDD evidence

- Initial focused tests failed because the parent area did not exist and the new hint/rotation behavior was absent.
- Added boundary tests for the hold gate at 2,999ms and 3,000ms, all pointer/keyboard cancellation paths, duplicate inputs, relocking, save/clear failures, safe reset, source-of-truth summaries, memory-only state, route behavior, control sizing, and compact-board rotation.
- Final focused verification: 6 files and 111 tests passed.

## Verification

- `npm test -- --run tests/components/ParentArea.test.tsx tests/unit/storage.test.ts tests/components/GameScreen.test.tsx tests/components/ForestMap.test.tsx tests/components/Treehouse.test.tsx tests/components/CheckersGameScreen.test.tsx` — 111/111 passed.
- `npm test -- --run` — 19 files and 327/327 tests passed.
- `npm run build` — TypeScript and Vite production build passed.
- `git diff --check` — passed with no whitespace errors.

## E2E boundary

Playwright was not run. A prior escalation request was rejected by the external usage limit, so no further Playwright request was made and no E2E result is claimed. Component and integration tests cover the production route, gate timing, persistence, reset, hint, and rotation behavior.

## Review fix round 1

- Made App-owned `AppDataV1` the only GameScreen source when supplied: no storage read or stale reconciliation write occurs, every game save updates App memory, and leaving play no longer reloads stale storage. A throwing read/write adapter journey now preserves parent settings, the first-move reward, restored board progress, Treehouse state, and the storage warning across routes.
- Reworked the parent hold gate without pointer capture. Matching pointer move/up/cancel events are observed at window level, actual button bounds cancel a drag-out, other pointers are ignored, and native leave/lost-capture listeners plus StrictMode cleanup cover browser lifecycle edges.
- Counter-rotated real readable content inside spatially rotated direct Reversi, Jungle, Checkers, Chess, and Xiangqi boards and all three compact board overviews. Single-player orientation and the local handoff lock remain unchanged.
- Made completed-game summaries mode-aware: single games retain child-view win/loss and NPC difficulty; local games use first-player win, second-player win, or draw wording and omit NPC difficulty.
- A successful settings save now clears temporary storage/save warnings while preserving corrupt/unsupported initial-load warnings. Failed clear continues to close its dialog so the retained-data warning is visible.

### Review verification

- Focused App, parent, GameScreen, board, Treehouse, and storage verification — 9 files and 170/170 tests passed.
- Full Vitest verification — 20 files and 341/341 tests passed.
- TypeScript and Vite production build passed.
- `git diff --check` passed with no whitespace errors.
- Playwright was not requested or run in this review round.

## Review fix round 2

- Restored the established single-player draw label `平手` while keeping local two-player draws labeled `和局`.
- Added a focused regression containing both single and local draw summaries, together with their mode-specific difficulty display rules.
- RED: the new single summary rendered `跳棋・和局`; GREEN: it renders `跳棋・平手`, while the local summary remains `鬥獸棋・和局`.
