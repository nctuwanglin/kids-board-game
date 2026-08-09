# Task 7 Report: 兩人跳棋規則與課程接入

## Status

Complete. Implementation commit: `feat: add chinese checkers kingdom` (this task commit).

## Delivered behavior

- Added a 121-hole Chinese-checkers star generated from logical axial `q,r` coordinates. The geometry owns the only rules-to-screen conversion, with 17 staggered rows and unique screen positions.
- Added the official opposite two-player camps with ten pieces per side, six adjacent directions, one-hole steps, recursive multi-hop reachability with a visited set, occupied-landing rejection, and immutable move application without capture.
- Victory is awarded only when all ten pieces of one player occupy the opponent camp. Six- and nine-piece target fixtures remain non-terminal.
- Added structural state validation, duplicate/invalid coordinate rejection, a fresh serialization round trip, runtime adapter guards, and screen-position ownership lookup.
- Added a symmetric NPC evaluator covering total target distance, target-camp occupancy, and backward-move penalties. Shared NPC search returns legal generated moves and keeps its deadline fallback.
- Registered `checkersRules` as the built-in `checkers` game while preserving Jungle and Reversi registrations.
- Added `checkers-pieces` → `checkers-step` → `checkers-mini` → `checkers-full`, with four distinct pictorial activities, goals, voice copy, move-aware adjacent-step completion, a six-piece-per-side mini fixture on the standard star, and full official play.
- Routed 彩虹池塘 through App → mode/difficulty → all four lessons in local play and single-player NPC play. Saves remain isolated by game, mode, and lesson.
- Added named red/blue glass-marble pictograms, water-ripple holes, legal-destination cues, direct selection, local handoff, terminal winner/replay UI, hint/undo/pause integration, and responsive board rotation through the existing `GameScreen` session path.
- At widths of 624px and above, the 121 direct star-hole controls are 48×48px and occupy 26 non-overlapping 24px half-tracks (each hole spans two tracks).
- Below 624px, the full star remains visible as a non-interactive overview. A compact 48px control tray first presents every current-player marble as a distinct numbered control, then presents that marble's legal destinations as numbered 48px controls. Selection and legal targets are mirrored on the overview; “換一顆玻璃珠” returns to piece choice. The same tray supports lessons with fewer pieces, fits phone portrait without horizontal scrolling, and applies moves through the same `handleCellPress`/session/rules path.

## TDD record

1. Domain RED — `npm test -- --run tests/unit/checkers.test.ts`
   - `Test Files 1 failed (1)`, `Tests no tests`: expected unresolved import for the not-yet-created `src/games/checkers/geometry.ts`.
2. First domain GREEN attempt — `npm test -- --run tests/unit/checkers.test.ts tests/unit/npc.test.ts`
   - `Test Files 1 failed | 1 passed (2)`, `Tests 1 failed | 25 passed (26)`.
   - The failing “nine red pieces” fixture also put all ten blue pieces in blue's target camp, so blue correctly won. The fixture was corrected without weakening production victory rules.
3. Domain GREEN — same focused command
   - `Test Files 2 passed (2)`, `Tests 26 passed (26)`.
4. Production UI RED — `npm test -- --run tests/components/CheckersGameScreen.test.tsx`
   - `Test Files 1 failed (1)`, `Tests 11 failed (11)`: App still showed the unavailable arrival screen and direct `GameScreen gameId="checkers"` fell back to Reversi, with no star, lessons, NPC route, pictograms, victory UI, or compact phone controls.
5. First production UI GREEN attempt — same component command
   - `Tests 2 failed | 9 passed (11)`.
   - The remaining failures were test-input issues: fake timers were enabled before asynchronous route clicks, and the terminal test clicked an arbitrary legal destination instead of the missing target-camp hole.
6. Production UI GREEN — same component command
   - `Test Files 1 passed (1)`, `Tests 11 passed (11)`.
7. Cross-game regression — focused Checkers/NPC/Reversi/Jungle rules and component command
   - `Test Files 7 passed (7)`, `Tests 122 passed (122)`.

## Fresh final verification

Command:

```bash
npm test -- --run
```

Output: `Test Files 10 passed (10)`, `Tests 141 passed (141)`.

Command:

```bash
npm run build
```

Output: TypeScript passed; Vite transformed 35 modules and built successfully in 93ms. Assets: CSS 19.24kB (gzip 4.67kB), JS 240.19kB (gzip 75.69kB).

Command:

```bash
git diff --check
```

Output: no whitespace errors.

## Changed files

- `src/games/checkers/geometry.ts` — 121-hole axial star, camps, directions, distance, and screen mapping.
- `src/games/checkers/rules.ts` — official setup, steps, recursive hops, victory, immutable application, validation, and serialization.
- `src/games/checkers/evaluate.ts` — symmetric target-distance, camp-occupancy, and backward-move evaluation.
- `src/core/game/registry.ts` — built-in Chinese checkers registration.
- `src/features/lessons/catalog.ts` — four linked pictorial Checkers lessons and fixtures.
- `src/features/play/gameAdapters.ts` — guarded Checkers rules/presentation/move adapter.
- `src/features/play/CompactCheckersView.tsx` — phone overview and 48px piece/destination trays.
- `src/features/play/GameScreen.tsx` — Checkers route, responsive interaction surface, copy, and winner naming.
- `src/features/play/BoardView.tsx` — staggered-grid cell placement while preserving existing defaults.
- `src/features/play/ModePicker.tsx` — catalog-driven Checkers activities and frog guide copy.
- `src/app/App.tsx` — production Checkers play route.
- `src/app/app.css` — direct star, glass marbles, overview/trays, 48px, and 624px responsive contracts.
- `tests/unit/checkers.test.ts` — geometry, rules, victory, validation, NPC/evaluator, registry, and lessons.
- `tests/components/CheckersGameScreen.test.tsx` — App routes, both modes, all lessons, pictograms, saves, terminal flow, direct controls, and phone tray play.

## Design critique and concerns

Axial strings keep move generation independent of rendering, while the adapter is the only place that translates those coordinates into the shared screen-position contract. The compact phone surface deliberately remains a view/controller over the same session and legal move list; it does not create a second rules path. Numbered pictorial trays make ten similar marbles distinguishable without shrinking or overlapping touch targets, and the overview preserves spatial context without pretending its small holes are interactive.

The shared NPC remains synchronous. Expert search is deadline-limited and always has a legal fallback, but it may occupy the browser main thread until that deadline; a worker remains the appropriate future performance improvement outside Task 7 scope.
