# Task 9 Report: 象棋完整規則與課程接入

## Outcome

完成正式 9×10 象棋 production 接線。象棋現可從 App 的「將軍竹林」進入單人或同機雙人，選擇四階圖像課程或自由對局；規則、NPC、存檔、悔棋、提示、暫停、交接鎖、將軍、終局和重玩均使用共用 production 流程。

## TDD RED / GREEN Record

1. Domain bootstrap RED
   - Command: `npm test -- --run tests/unit/xiangqi.test.ts`
   - Result: suite failed before collection because `src/games/xiangqi/evaluate.ts` did not exist; 0 tests collected.
   - GREEN: after rules/evaluator/registry/lessons implementation, `tests/unit/xiangqi.test.ts tests/unit/npc.test.ts` passed 39/39.

2. Domain assertion calibration
   - First collected run: 38 passed, 1 failed.
   - Cause: the test incorrectly expected a general move that would face the opposing general. Production king-safety filtering was correct; the assertion was corrected without weakening the safety requirement.
   - GREEN: 39/39 across Xiangqi plus generic NPC tests.

3. Production UI RED
   - Command: `npm test -- --run tests/components/XiangqiGameScreen.test.tsx`
   - Result: 10/10 failed. App still showed the arrival placeholder, and direct `gameId="xiangqi"` fell through to the 64-cell Reversi adapter.
   - GREEN: after App/ModePicker/GameScreen/adapter/BoardView/compact/CSS wiring, 10/10 passed.

4. Real browser geometry RED
   - First focused Playwright run: 6 passed, 1 test-code error.
   - Cause: the new Playwright test used the DOM matcher `toHaveTextContent`; production geometry had no failing case. Corrected to Playwright's `toContainText`.
   - GREEN: focused Xiangqi Playwright 7/7.

5. Existing placeholder contract RED
   - First full Vitest: 230 passed, 2 failed.
   - Causes: one old test still expected Xiangqi to be unavailable; one old registry test attempted the first registration of the now production-registered Xiangqi rules.
   - Resolution: strengthened both tests to require the production Xiangqi mode picker/registry and continued duplicate protection.
   - GREEN: focused affected suites 71/71; later full suite 238/238.

6. Terminal save consistency RED
   - Added winner/turn and terminal piece-position corruption cases.
   - RED: 27 passed, 2 failed because both forged terminal saves were accepted.
   - GREEN: terminal winner must match the missing general and the turn must belong to the losing side; non-general position guards remain active.

7. Reachable-position guard RED
   - Added impossible advisor, elephant, and pre-river soldier save cases.
   - RED: 29 passed, 4 failed because structural bounds alone accepted them.
   - GREEN: advisors are restricted to their five palace points, elephants to their seven home-side points, and soldiers cannot appear behind their origin or on an odd file before crossing. Final Xiangqi unit/component focused run passed 43/43.

## Rules and State

- Per-piece pseudo moves cover rook rays, horse legs, elephant eyes/home river half, advisor palace diagonals, general palace/flying-general capture, cannon screens, and soldiers before/after crossing.
- Every pseudo move is applied to a cloned position and filtered if it leaves the moving side's general attacked or exposes the two generals.
- Check restricts the legal list to evasions. Checkmate and any other no-legal-move state award the opponent a win, as required by the plan.
- Applying a general capture creates an explicit terminal winner. A missing general is accepted only in this consistent terminal representation; arbitrary missing-general saves are rejected.
- State operations clone pieces and do not mutate prior state.
- Runtime guards enforce version, 9×10 integer bounds, unique occupancy, player/type validity, material ceilings, general/winner consistency, and reachable advisor/elephant/soldier positions.
- Evaluator includes material, mobility, general safety, advanced soldiers, and opponent-palace pressure. Generic NPC search always begins with a legal fallback and obeys its supplied deadline.

## Lessons and Production Flow

- Added `xiangqi-pieces`, `xiangqi-moves`, `xiangqi-mini`, and `xiangqi-full`.
- Every stage uses `successMovePredicate`; a forged/restored state change alone cannot complete a lesson.
- Movement lesson contains generals plus rook/horse/cannon only. Mini/full positions retain formal general-safety rules.
- App routing now supports mode, difficulty, lesson, and a separate 9×10 free-play entry.
- Save keys remain isolated by game/mode/lesson. Invalid saved states fall back safely.
- Single-player is red/human first. Single undo restores the previous red turn after both human and NPC plies.
- Local two-player keeps all board input disabled during the handoff overlay.

## Board and Accessibility

- Direct board exposes 90 named grid cells. At 438px and wider it provides 9×48px columns and 10×48px rows.
- Below 438px, a non-interactive 9×10 overview is paired with separate 48×48 piece/destination controls.
- The board includes a visible 楚河漢界 sash, palace diagonals, large traditional piece glyphs, circular red and diamond black side cues, selection/legal/capture/check treatments, and accessible names.
- Playwright measures real rectangles, target size, viewport width, control/panel overlap, clipping, and document overflow for compact red/handoff/black/check/terminal, direct boundary, tablet portrait, and tablet landscape.

## Changed Files

- `src/games/xiangqi/rules.ts` (new)
- `src/games/xiangqi/evaluate.ts` (new)
- `src/core/game/registry.ts`
- `src/features/lessons/catalog.ts`
- `src/app/App.tsx`
- `src/features/play/ModePicker.tsx`
- `src/features/play/gameAdapters.ts`
- `src/features/play/GameScreen.tsx`
- `src/features/play/BoardView.tsx`
- `src/features/play/CompactXiangqiView.tsx` (new)
- `src/app/app.css`
- `tests/unit/xiangqi.test.ts` (new)
- `tests/components/XiangqiGameScreen.test.tsx` (new)
- `tests/e2e/xiangqi-responsive.spec.ts` (new)
- `tests/unit/session.test.ts`
- `tests/components/GameScreen.test.tsx`

## Final Verification

- `npm test -- --run` — PASS, 14 files / 238 tests.
- `npm run test:e2e` — PASS, 18/18 real-browser tests.
- `npm run build` — PASS.
- `git diff --check` — PASS.

## Residual Risks / Scope Notes

- The plan defines no-legal-move as a loss, so Xiangqi stalemate follows that explicit product rule.
- Perpetual-check/repetition adjudication was not requested for Task 9 and is not added here.
- Automated accessibility and viewport geometry are covered, but the design spec's later observational test with 3–5-year-old children remains a product validation activity outside this implementation task.
- Reward, parent, and PWA scope was intentionally unchanged.

## Fix Round 1: Pinned Attackers and River Boundary

### Reviewer Findings Addressed

1. `generalAttacked` previously treated every opponent pseudo destination as a legal attack. A horse pinned to its own general could therefore produce a false check.
2. The river border used `:nth-of-type(-n + 46)`, which included one extra cell and made the direct-board river edge asymmetric.

### RED / GREEN

- Added the exact pinned geometry with black general `(0,4)`, black horse `(5,4)`, red general `(7,3)`, and red rook `(9,4)`.
  - RED: `xiangqiInCheck` incorrectly returned `true`.
  - GREEN: the pinned horse is no longer a checking attacker.
- Added an unpinned version of the same horse attack plus normal rook and screened-cannon checks. All remain true checks after the fix.
- Existing checkmate/no-legal-move result coverage remains green.
- Added component metadata coverage requiring exactly nine `.xiangqi-river-boundary` direct cells and no legacy `.xiangqi-river-bank` cells.
  - RED: 0 explicit boundary cells were present.
  - GREEN: exactly the nine row-4 cells carry the boundary metadata.
- Added Playwright geometry checks at 438×1000, 768×1024, and 1024×768: all nine river cells share one bottom coordinate and each measures 48px wide.

### Attack-Layer Design

- `rawGeneralAttacked` is geometry-only and never calls legal move generation.
- `generalAttacked` first finds pseudo candidates that capture the target general, applies each candidate to a clone, then accepts it only when the attacker's own general still exists and is not attacked by the remaining defender pieces' raw geometry.
- This is deliberately a two-layer non-recursive probe, so pinned attackers are excluded without introducing `legalMoves → generalAttacked → legalMoves` recursion.
- Terminal and missing-general handling is unchanged.

### Reviewer Move Example Clarification

The reviewer also proposed that red rook `(9,4) → (9,5)` should be legal in the pinned-horse fixture. Applying that move removes the rook's file pin; the black horse then becomes a legal attacker of the red general. Allowing the move would therefore leave the moving side in check and contradict the requested candidate-after-state safety definition. The regression records the consistent outcomes instead:

- `(9,4) → (8,4)` preserves the pin and is legal.
- `(9,4) → (9,5)` releases the horse and is illegal.

### Focused Verification

- `npm test -- --run tests/unit/xiangqi.test.ts tests/components/XiangqiGameScreen.test.tsx` — PASS, 47/47.
- `npm run test:e2e -- tests/e2e/xiangqi-responsive.spec.ts` — PASS, 7/7.
- `npm test -- --run` — PASS, 14 files / 242 tests.
- `npm run test:e2e` — PASS, 18/18.
- `npm run build` — PASS.
- `git diff --check` — PASS.
