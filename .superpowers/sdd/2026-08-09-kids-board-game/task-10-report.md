# Task 10 Report — Lesson Progress and Adaptive Difficulty

## Outcome

- All five kingdoms remain open. Each game unlocks its four catalog lessons in order; free play remains available.
- `completeLesson()` is immutable and idempotent, rejects unknown and out-of-order lesson ids, isolates games, and salvages only a valid contiguous catalog prefix from damaged progress.
- Forest cards show exactly three accessible guided-milestone dots. ModePicker disables locked lessons, shows a pictorial next-step prompt, and shows either the automatic recommendation or the fixed parent difficulty.
- Terminal sessions persist a bounded, idempotent `GameSummary` with game, mode, free/lesson activity, human-perspective result, session hints, opening difficulty, completion time, and stable session-derived id.
- Lesson success persists independently and immediately; abandoned games create no summary. Reloading a terminal session does not duplicate its summary.
- Automatic difficulty uses only the latest three completed single-player free non-draw summaries, ordered by `completedAt` then `id`, and is isolated per game. Manual parent settings bypass recommendations.
- Each saved session snapshots its opening difficulty and hint count. Reload preserves that snapshot; terminal recomputation applies only to the next session, including replay.
- App data remains `version: 1`. Legacy V1 data gains safe defaults, damaged new fields are salvaged, duplicate summary ids are removed deterministically, and history is capped at 100.

## TDD Evidence

### RED 1 — Pure progress, difficulty, and storage

Command:

```text
npm test -- --run tests/unit/progress.test.ts tests/unit/difficulty.test.ts tests/unit/storage.test.ts
```

Observed:

- `progress.ts` and `difficulty.ts` imports failed because the modules did not exist.
- Three storage tests failed for new-field round trip, legacy V1 defaults, and damaged-field salvage.
- Seven pre-existing storage tests still passed.

### GREEN 1

- Focused progress/difficulty/storage: 3 files, 23/23 passed.

### RED 2 — Production UI and terminal flow

Command:

```text
npm test -- --run tests/components/ForestMap.test.tsx tests/components/GameScreen.test.tsx
```

Observed 9 intended failures for missing map dots, automatic/manual ModePicker behavior, lesson locking, immediate unlock, terminal summary persistence, reload deduplication, and saved difficulty snapshots. The other 27 component tests passed.

### GREEN 2

- Focused progress/difficulty/storage/map/game screen: 5 files, 59/59 passed.
- After the duplicate-summary salvage case was added: 5 files, 60/60 passed.

### Regression investigation

The first full Vitest run exposed 17 route-test failures. Every failure attempted to click lesson 2–4 without prerequisite progress; the buttons were correctly disabled by the new requirement. Test fixtures now provide the necessary completed prefix while preserving all original target-lesson, board, save-slot, progress, and NPC assertions.

## Verification

- Focused Vitest: **5 files, 60 tests passed**.
- Full Vitest: **16 files, 265 tests passed**.
- Production build: **passed** (`tsc -b && vite build`, 44 modules transformed).
- `git diff --check`: **passed**.
- Full Playwright after prerequisite-fixture updates: **18/18 passed in 14.0s**.
- The 623px Playwright scenario was then extended (without increasing the 18-test count) to check 15 map progress dots, 48px kingdom/activity controls, and no horizontal overflow on the map and picker. A final rerun was attempted, but the execution environment rejected local-server escalation because its Codex usage limit was reached; this was an infrastructure refusal, not a test failure. The added browser assertions therefore still require one fresh rerun when execution quota is available.

## Scope Notes

- No rewards or parent-area UI was added; those remain for Tasks 11 and 12.
- Existing clear confirmation, storage-unavailable memory behavior, game save isolation, and all five rules/NPC/session behaviors remain covered.

## Review Fix Round 1

### Findings and root causes

- Reversi alone exempted terminal sessions from the undo button's disabled condition, while `handleUndo` had no terminal guard. A completed summary could therefore remain stored while the visible session returned to `playing`.
- `reversi-pieces` treated the presence of both colors as success. Its initial board already satisfied that state predicate, so exiting without moving completed the lesson.

### RED 3

Command:

```text
npm test -- --run tests/unit/reversi.test.ts tests/components/GameScreen.test.tsx
```

Observed 3 intended failures with 48 existing tests passing:

- The first lesson's initial state returned `true` for success.
- Exiting that lesson without a move persisted `reversi-pieces` as completed.
- The terminal Reversi undo control remained enabled.

### GREEN 3

- Every terminal game now disables undo natively and exposes `aria-disabled`; the handler independently rejects terminal calls. The regression removes the DOM `disabled` property before firing a click to prove the handler cannot be bypassed.
- A terminal Reversi session remains terminal, its saved state is unchanged, and reload keeps its summary exactly once.
- Playing-state local undo and single-player two-ply undo remain covered and passing.
- `reversi-pieces` now succeeds only for a real move event: the move must occur in the before-state legal move list and the after-state must exactly equal `applyMove(before, move)`. Its goal, coach voice, and activity detail now ask the child to make that move.
- Entering and exiting without moving neither completes the lesson nor unlocks lesson two. One legal move completes it immediately and idempotently; exit preserves completion and unlocks lesson two.
- Focused Reversi unit/component tests: **2 files, 51 tests passed**.

### Summary integration coverage

Targeted production tests now cover:

- a first-player human win and a second-player/NPC win mapped to human loss;
- a rules-derived draw;
- the terminal hint-count and opening-difficulty snapshots;
- a new session id on replay without adding another summary;
- terminal summary persistence through an actual legal winning Checkers move;
- stable summary identity and exactly-once persistence after reload.

The focused Reversi and Checkers set passed: **3 files, 68 tests passed**.

### Review-fix verification

- Full Vitest: **16 files, 268 tests passed**.
- Production build: **passed** (`tsc -b && vite build`, 44 modules transformed).
- `git diff --check`: **passed**.
- The latest Playwright assertions were not changed. No new browser run was attempted because the environment had already rejected the required local-server approval due to its external usage quota. The earlier evidence boundary above remains unchanged; this report does not claim a fresh E2E pass.
