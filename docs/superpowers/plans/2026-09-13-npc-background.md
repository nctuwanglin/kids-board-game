# NPC Background Computation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline. Sites ownership requires the owning agent to make all checkout changes; delegate only read-only review.

**Goal:** Keep NPC computation off the UI thread with cancellation and retry, preserving difficulty.

**Architecture:** A pure seven-game registry and message handler execute the unchanged search inside a dedicated Vite Worker. A cancellable client owns Worker lifetime; GameScreen owns request validity and renders errors/retry.

**Tech Stack:** Existing React, TypeScript, Vite, Vitest and Playwright; native Worker, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-09-13-npc-background-design.md` (approved by user).

## Global Constraints

- Preserve three difficulties, depth 1/3/5, 1,500ms search budget, 250ms start delay, existing saves and rules.
- Worker watchdog 5,000ms; never fall back to synchronous search.
- Terminate completed/cancelled/failed workers; ignore stale and duplicate responses.
- Precache Worker output for offline NPC play; preserve current Site and audience.

### Task 1: Worker engine and cancellable client

Status: complete. Seven-game × three-difficulty coverage, transport error/cancel/timeout tests passed; committed as 7854396.

Files: create `src/core/npc/engine.ts`, `worker.ts`, `client.ts`; create `tests/unit/npc-worker.test.ts`.

Interfaces: `computeNpcResponse(input: unknown): NpcResponse`; request `{requestId:number, gameId:GameId, state:unknown, difficulty:NpcDifficulty}`; response success `{requestId, move}` or failure `{requestId,error}`. `startNpcRequest(input, factory?): {result:Promise<unknown>, cancel():void}`; factory returns a Worker-compatible postMessage/terminate/event-handler boundary.

- [ ] Add failing registry test for each game's serialized initial state and every difficulty; validate returned move against independently invoked legalMoves, reject unknown games/malformed state.
- [ ] Add transport tests: reply resolves once and terminates, timeout rejects and terminates, cancel rejects with AbortError and ignores saved callbacks, worker error/messageerror/postMessage throw reject and clean up, malformed reply rejects, wrong request ID cannot resolve.
- [ ] Run `npm test -- --run tests/unit/npc-worker.test.ts`, verify missing feature failures.
- [ ] Implement pure generic registry factory around each existing rules/evaluate pair; validated message handler catches exceptions. Worker entry uses `self.onmessage = event => self.postMessage(computeNpcResponse(event.data))`.
- [ ] Implement client around `new Worker(new URL('./worker.ts', import.meta.url), {type:'module'})`, monotonically increasing request IDs and 5-second watchdog, terminate on all outcomes.
- [ ] Rerun focused tests; commit tested engine and transport.

### Task 2: GameScreen lifecycle integration

Status: complete. Focused lifecycle and existing component tests passed; full unit suite 474/474; committed as 69ac5d7.

Files: modify `src/features/play/GameScreen.tsx`; create `tests/components/NpcLifecycle.test.tsx`, `tests/helpers/npcWorker.ts`; update `tests/setup.ts` for a jsdom-only Worker test boundary.

Interfaces: GameScreen calls `startNpcRequest` with rules.serialize(session.state); cancellation closure is owned by effect plus ref for immediate user-action cancellation. Engine and search remain unchanged.

- [ ] Write UI tests with manually controlled worker replies: child move shows thinking; pending work does not prevent exit; timeout/error shows retry; successful retry applies once; pause/restart/unmount ignore late replies; local two-player never creates a request.
- [ ] Run focused UI tests and verify failures before changing GameScreen.
- [ ] Replace synchronous NPC effect with async client; preserve 250ms start. Validate playMove before all result side effects. Cleanup invalidates closure, clears delay and cancels client. Retry increments an explicit attempt state.
- [ ] Keep existing thinking label; error state replaces thinking and adds accessible retry button. Unsupported Worker message explains browser support and retains exit. Restart clears error and cancels immediately.
- [ ] Existing component tests use a jsdom Worker double calling the real handler asynchronously; no production test hooks. New lifecycle tests override that boundary to inject faults and delayed responses.
- [ ] Run component and full unit suites; commit integration.

### Task 3: Browser verification and publication

Status: NPC-specific browser acceptance 12/12 and final full browser regression 47/47 passed. Read-only review approved with no Critical/Important findings; difficulty-forwarding coverage suggestion implemented. Source ready for publication; final deployment outcome is recorded by the Sites response in the owning conversation.

Files: create `tests/e2e/npc-worker.spec.ts`; update `docs/manual-testing/2026-09-13-npc-background-acceptance.md` with measured results.

- [ ] Seven real browser cases: open each NPC game using its default thinking difficulty, make legal player move, await actual Worker response and player turn or legitimate terminal state. All three difficulty settings are separately covered in engine tests.
- [ ] Test slow Worker fixture by serving a busy worker in an isolated browser context: return map/restart must remain operable and old result must not change new board. Test load failure, timeout and retry in isolated contexts without production debug endpoints.
- [ ] Install production SW online, take context offline, play an NPC move; verify generated Worker cached and executed. Test phone/tablet dimensions.
- [ ] Run `npm run test:e2e` (includes production build); full suite must pass. Run read-only code review and resolve important findings.
- [ ] Record actual QA coverage and device limitations. Commit exact validated source, publish with Sites hosting to existing public Site, confirm terminal deployment success and return URL.
