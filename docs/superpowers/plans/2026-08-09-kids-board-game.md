# 棋棋森林 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立一款可在手機和平板瀏覽器使用、包含五種棋、漸進教學、單人 NPC、同機雙人、故事獎勵與家長專區的「棋棋森林」家庭原型。

**Architecture:** 使用 React + TypeScript 建立可安裝的響應式 PWA。每種棋實作成符合相同 `GameRules` 介面的純函式規則模組；共用棋局控制器負責選取、落子、悔棋、NPC、保存和換手，課程、進度、獎勵與音訊則透過獨立模組接入。

**Tech Stack:** Node.js 26、npm、React、TypeScript、Vite、Vitest、Testing Library、chess.js、vite-plugin-pwa、Playwright、CSS

## Global Constraints

- 使用者年齡為 3–5 歲；主要流程不得依賴閱讀文字。
- 支援手機直向、平板直向與平板橫向。
- 主要觸控目標至少 48×48 CSS 像素。
- 所有棋種均提供認識棋子、移動練習、迷你棋局與完整對局。
- 所有棋種均提供單人 NPC 與同機雙人。
- 棋局不限時間，並支援暫停、續玩、悔棋和提示。
- 第一版資料只保存在本機，不要求帳號，不蒐集真實姓名、照片、生日、位置或聯絡資料。
- 第一版不包含線上對戰、廣告、付費、排行榜、抽獎、寶箱或連續登入獎勵。
- 主要角色固定為小兔子；視覺方向固定為森林故事冒險。
- NPC 每步在 1.5 秒內完成或使用合法備援步。
- 首次完成載入後，主要內容可離線使用。

## File Structure

```text
src/
  app/App.tsx                    # 路由狀態、森林地圖與全域錯誤提示
  app/app.css                    # 響應式版面、設計 token、減少動態效果
  app/gameCatalog.ts             # 五王國文案、角色與棋種註冊
  core/game/types.ts             # GameId、GameRules、Move、Position、GameResult 等共用型別
  core/game/registry.ts          # 五個規則模組註冊與查找
  core/game/session.ts           # 選取、落子、歷史、悔棋、換手與終局流程
  core/npc/search.ts             # 有時間上限的通用 minimax/評估搜尋
  core/storage/schema.ts         # 本機資料格式與版本
  core/storage/store.ts          # 讀寫、遷移、容量失敗與記憶體備援
  core/audio/audio.ts            # 語音、音效、瀏覽器封鎖與無聲替代
  games/reversi/rules.ts         # 黑白棋規則
  games/reversi/evaluate.ts      # 黑白棋 NPC 評估
  games/jungle/rules.ts          # 鬥獸棋規則
  games/jungle/evaluate.ts       # 鬥獸棋 NPC 評估
  games/checkers/rules.ts        # 兩人跳棋規則
  games/checkers/evaluate.ts     # 跳棋 NPC 評估
  games/chess/rules.ts           # chess.js 的共用介面轉接器
  games/chess/evaluate.ts        # 西洋棋 NPC 評估
  games/xiangqi/rules.ts         # 象棋規則
  games/xiangqi/evaluate.ts      # 象棋 NPC 評估
  features/map/ForestMap.tsx     # 五王國首頁
  features/play/GameScreen.tsx   # 共用棋局畫面
  features/play/BoardView.tsx    # 棋盤與合法位置顯示
  features/play/ModePicker.tsx   # 單人/雙人與難度選擇
  features/lessons/catalog.ts    # 五種棋四階段課程資料
  features/rewards/rewards.ts    # 固定貼紙解鎖規則
  features/rewards/Treehouse.tsx # 收藏與樹屋配置
  features/parents/ParentGate.tsx# 長按三秒成人操作
  features/parents/ParentArea.tsx# 進度與設定
  main.tsx                       # 應用入口
tests/
  unit/                          # 規則、NPC、儲存、獎勵純函式測試
  components/                    # React 元件互動測試
  e2e/                           # 五棋種、恢復、離線與響應式流程
scripts/
  generate-icons.mjs             # 從固定小兔子 SVG 產生 192px 與 512px PWA 圖示
public/
  icons/                         # 產生後的 PWA 圖示
```

---

### Task 1: 建立可測試的森林地圖應用外殼

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `src/main.tsx`
- Create: `src/app/App.tsx`
- Create: `src/app/app.css`
- Create: `src/app/gameCatalog.ts`
- Create: `src/core/game/types.ts`
- Create: `src/features/map/ForestMap.tsx`
- Test: `tests/components/ForestMap.test.tsx`

**Interfaces:**
- Consumes: 無。
- Produces: `GameId`、`GAME_CATALOG`、`ForestMap({ onSelect })` 與可在瀏覽器執行的 React 應用。

- [ ] **Step 1: 寫森林地圖失敗測試**

```tsx
import { render, screen } from '@testing-library/react';
import { ForestMap } from '../../src/features/map/ForestMap';

it('shows all five open kingdoms and the rabbit profile', () => {
  render(<ForestMap onSelect={() => undefined} />);
  expect(screen.getByText('將軍竹林')).toBeVisible();
  expect(screen.getByText('城堡山谷')).toBeVisible();
  expect(screen.getByText('彩虹池塘')).toBeVisible();
  expect(screen.getByText('勇者草原')).toBeVisible();
  expect(screen.getByText('黑白竹谷')).toBeVisible();
  expect(screen.getByLabelText('小兔子棋手')).toBeVisible();
});
```

- [ ] **Step 2: 安裝依賴並確認測試因缺少元件而失敗**

Run:

```bash
npm install react react-dom chess.js
npm install -D typescript vite @vitejs/plugin-react vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event vite-plugin-pwa playwright
npm test -- --run tests/components/ForestMap.test.tsx
```

Expected: FAIL，指出 `ForestMap` 模組不存在。

- [ ] **Step 3: 建立最小應用與五王國資料**

```ts
// src/core/game/types.ts
export type GameId = 'xiangqi' | 'chess' | 'checkers' | 'jungle' | 'reversi';

// src/app/gameCatalog.ts
import type { GameId } from '../core/game/types';

export const GAME_CATALOG: readonly {
  id: GameId; name: string; gameName: string; guide: string; icon: string;
}[] = [
  { id: 'xiangqi', name: '將軍竹林', gameName: '象棋', guide: '大象', icon: '🐘' },
  { id: 'chess', name: '城堡山谷', gameName: '西洋棋', guide: '貓頭鷹', icon: '🦉' },
  { id: 'checkers', name: '彩虹池塘', gameName: '跳棋', guide: '青蛙', icon: '🐸' },
  { id: 'jungle', name: '勇者草原', gameName: '鬥獸棋', guide: '獅子', icon: '🦁' },
  { id: 'reversi', name: '黑白竹谷', gameName: '黑白棋', guide: '熊貓', icon: '🐼' },
] as const;
```

Implement `ForestMap` with five `<button>` elements, a `🐰` element labelled `小兔子棋手`, bottom navigation placeholders, and `onSelect(game.id)` handlers. Implement `App` with an initial `map` screen and import `app.css`. Configure Vitest with `environment: 'jsdom'` and a setup file importing `@testing-library/jest-dom/vitest`.

Set package scripts to `"dev": "vite"`, `"build": "tsc -b && vite build"`, `"test": "vitest"`, and `"test:e2e": "playwright test"`.

- [ ] **Step 4: 套用幼兒響應式基礎樣式**

Define `--touch-min: 48px`, forest colors, rounded cards, visible `:focus-visible`, `@media (prefers-reduced-motion: reduce)`, phone single-column layout and tablet map layout in `src/app/app.css`. Every kingdom button and bottom-nav button must use `min-height: var(--touch-min)`.

- [ ] **Step 5: 執行測試與建置**

Run: `npm test -- --run && npm run build`

Expected: all tests PASS and Vite creates `dist/` without TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json index.html tsconfig.json vite.config.ts src tests/components/ForestMap.test.tsx
git commit -m "feat: scaffold responsive forest map"
```

### Task 2: 定義五種棋共用規則介面與棋局控制器

**Files:**
- Create: `src/core/game/types.ts`
- Create: `src/core/game/registry.ts`
- Create: `src/core/game/session.ts`
- Test: `tests/unit/session.test.ts`

**Interfaces:**
- Consumes: `GameId` from `src/core/game/types.ts`.
- Produces: `GameRules<S, M>`, `GameSession<S, M>`, `createSession()`、`selectPosition()`、`playMove()`、`undoTurn()`。

- [ ] **Step 1: 寫棋局控制器失敗測試**

```ts
it('rejects illegal moves and undoes npc plus child moves together', () => {
  const rules = makeLineGameRules();
  let session = createSession(rules, 'single');
  expect(playMove(session, { from: 0, to: 2 }).accepted).toBe(false);
  session = playMove(session, { from: 0, to: 1 }).session;
  session = playMove(session, { from: 3, to: 2 }).session;
  expect(undoTurn(session).state).toEqual(rules.initialState());
});
```

- [ ] **Step 2: 執行並確認介面尚未存在**

Run: `npm test -- --run tests/unit/session.test.ts`

Expected: FAIL，指出 `createSession` 尚未匯出。

- [ ] **Step 3: 實作共用型別**

```ts
export type Player = 'first' | 'second';
export type GameId = 'xiangqi' | 'chess' | 'checkers' | 'jungle' | 'reversi';
export type Position = { row: number; col: number };
export type GameResult = { status: 'playing' | 'win' | 'draw'; winner?: Player };
export type GameMode = 'single' | 'local-two-player';

export interface GameRules<S, M> {
  id: string;
  initialState(): S;
  currentPlayer(state: S): Player;
  legalMoves(state: S): readonly M[];
  isSameMove(a: M, b: M): boolean;
  applyMove(state: S, move: M): S;
  result(state: S): GameResult;
  serialize(state: S): unknown;
  deserialize(value: unknown): S;
}
```

Define `GameSession` with `state`, `history`, `mode`, `selected`, `result`, and `lastError`. `playMove` must compare against `legalMoves`, preserve state for illegal moves, append previous state for accepted moves, and update `result`. `undoTurn` removes two history entries in single-player mode and one in local-two-player mode.

Implement `selectPosition(session, position)` to store the selected position only when it belongs to the current player; selecting it again clears selection, and selecting another current-player piece replaces the selection.

- [ ] **Step 4: 建立規則註冊器**

Implement `registerGame(id, rules)`, `getGameRules(id)` and a duplicate-registration error. Keep registration independent of React.

- [ ] **Step 5: 執行測試**

Run: `npm test -- --run tests/unit/session.test.ts`

Expected: PASS，包含非法落子不變更狀態、雙人悔一步、單人悔兩步。

- [ ] **Step 6: Commit**

```bash
git add src/core/game tests/unit/session.test.ts
git commit -m "feat: add shared game rules and session core"
```

### Task 3: 本機保存、版本升級與失敗備援

**Files:**
- Create: `src/core/storage/schema.ts`
- Create: `src/core/storage/store.ts`
- Test: `tests/unit/storage.test.ts`

**Interfaces:**
- Consumes: serialized state from `GameRules.serialize()`.
- Produces: `AppDataV1`、`loadAppData(storage)`、`saveAppData(storage, data)`、`clearAppData(storage)` 與 `SaveResult`。

- [ ] **Step 1: 寫保存、損壞資料與容量錯誤測試**

```ts
it('returns defaults for malformed data without deleting the source value', () => {
  const storage = new MemoryStorage('{broken');
  const result = loadAppData(storage);
  expect(result.data.version).toBe(1);
  expect(result.warning).toBe('corrupt-data');
  expect(storage.raw()).toBe('{broken');
});

it('keeps an in-memory copy when browser storage throws', () => {
  const result = saveAppData(new ThrowingStorage(), makeAppData());
  expect(result.ok).toBe(false);
  expect(result.reason).toBe('storage-unavailable');
  expect(result.memoryCopy).toEqual(makeAppData());
});
```

- [ ] **Step 2: 執行並確認失敗**

Run: `npm test -- --run tests/unit/storage.test.ts`

Expected: FAIL，指出 storage exports 不存在。

- [ ] **Step 3: 實作版本化資料**

```ts
export interface AppDataV1 {
  version: 1;
  child: { nickname: string; avatar: 'rabbit' };
  settings: {
    npcDifficulty: 'auto' | 'practice' | 'thinking' | 'expert';
    voice: boolean;
    sound: boolean;
    moveHints: boolean;
    restReminderMinutes: 15 | 0;
    rotateTwoPlayerBoard: boolean;
  };
  progress: Record<string, { completedLessons: string[]; hintCount: number }>;
  savedGames: Record<string, unknown>;
  rewards: { unlocked: string[]; placements: Record<string, { x: number; y: number }> };
}
```

Use the single key `qiqi-forest:v1`. Parse into a fresh validated object, preserve the raw value on validation failure, and return a warning instead of throwing. Catch `QuotaExceededError` and other storage exceptions, returning the current data as `memoryCopy`.

- [ ] **Step 4: 執行測試並提交**

Run: `npm test -- --run tests/unit/storage.test.ts`

Expected: PASS for round trip, malformed JSON, unsupported version, quota failure and clear confirmation helper.

```bash
git add src/core/storage tests/unit/storage.test.ts
git commit -m "feat: add resilient local progress storage"
```

### Task 4: 黑白棋規則、三級 NPC 與四階段課程

**Files:**
- Create: `src/games/reversi/rules.ts`
- Create: `src/games/reversi/evaluate.ts`
- Create: `src/core/npc/search.ts`
- Create: `src/features/lessons/catalog.ts`
- Test: `tests/unit/reversi.test.ts`
- Test: `tests/unit/npc.test.ts`

**Interfaces:**
- Consumes: `GameRules`, `Player`, `GameResult`.
- Produces: `reversiRules`、`findNpcMove()`、`LESSONS.reversi`。

- [ ] **Step 1: 寫黑白棋規則失敗測試**

```ts
it('flips every bracketed direction and passes when a player has no move', () => {
  const state = reversiStateFromRows([
    '......',
    '.W.B..',
    '..WW..',
    '.BWB..',
    '......',
    '......',
  ], 'first');
  const next = reversiRules.applyMove(state, { row: 2, col: 1 });
  expect(next.board[2][2]).toBe('B');
  expect(reversiRules.currentPlayer(next)).toBeDefined();
});
```

Add cases for initial 4×4, 6×6 and 8×8 boards, occupied squares, no bracket, multi-direction flip, forced pass, two consecutive passes and final count.

- [ ] **Step 2: 確認測試失敗後實作純規則**

Run: `npm test -- --run tests/unit/reversi.test.ts`

Expected before implementation: FAIL because `reversiRules` is missing.

Implement eight direction scans. A move is legal only when at least one direction has one or more opponent discs followed by the current player's disc. After applying a move, switch to the opponent if they have a move; otherwise retain the current player; end when neither player has a move.

- [ ] **Step 3: 寫有截止時間的 NPC 測試**

```ts
it('always returns a legal move before the supplied deadline', () => {
  const state = reversiRules.initialState();
  const legal = reversiRules.legalMoves(state);
  const move = findNpcMove(reversiRules, state, {
    difficulty: 'thinking', now: fakeClock([0, 5, 10, 1501]), deadlineMs: 1500,
  });
  expect(legal.some(candidate => reversiRules.isSameMove(candidate, move))).toBe(true);
});
```

- [ ] **Step 4: 實作迭代加深搜尋與三級策略**

`practice` 搜尋 1 層並加入可重現的小幅選步變化；`thinking` 搜尋 3 層；`expert` 迭代加深到 5 層或截止時間。每完成一層就保存最佳合法走法。黑白棋評估使用角落、可走步數、邊線與棋子差。

- [ ] **Step 5: 建立黑白棋四階段課程資料**

Define lesson ids `reversi-pieces`, `reversi-moves-4`, `reversi-mini-6`, `reversi-full-8`. Each record includes `boardSize`, `initialState`, `goal`, `voiceKey`, `successPredicate`, and `nextLessonId`. The 4×4 lesson succeeds after the child makes one legal bracket; the 6×6 lesson succeeds after flipping at least three discs; the 8×8 lesson uses normal terminal result.

- [ ] **Step 6: 執行並提交**

Run: `npm test -- --run tests/unit/reversi.test.ts tests/unit/npc.test.ts`

Expected: PASS including 1,000 generated reachable states where the NPC result is always legal.

```bash
git add src/core/npc src/games/reversi src/features/lessons/catalog.ts tests/unit/reversi.test.ts tests/unit/npc.test.ts
git commit -m "feat: add reversi lessons and npc"
```

### Task 5: 完成第一個端到端可玩棋局

**Files:**
- Create: `src/features/play/ModePicker.tsx`
- Create: `src/features/play/BoardView.tsx`
- Create: `src/features/play/GameScreen.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/app.css`
- Test: `tests/components/GameScreen.test.tsx`

**Interfaces:**
- Consumes: `GameSession`、`reversiRules`、`findNpcMove()`、storage APIs、lesson record.
- Produces: 共用 `GameScreen` 與 `BoardView`，供五種棋使用。

- [ ] **Step 1: 寫兒童操作流程失敗測試**

```tsx
it('starts a lesson, highlights legal cells, saves, hints and undoes', async () => {
  render(<TestApp initialGame="reversi" initialLesson="reversi-moves-4" />);
  await user.click(screen.getByRole('button', { name: /白棋/ }));
  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(fakeStorage.getItem('qiqi-forest:v1')).toContain('savedGames');
  await user.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
});
```

- [ ] **Step 2: 實作模式選擇與共用棋盤**

`ModePicker` presents `單人對森林夥伴` and `兩個人輪流玩`, with three labelled NPC levels. `BoardView` renders buttons from a game-provided view model, uses `aria-pressed` for selection, `aria-label="可以走到這裡"` for legal destinations, and never requires drag gestures.

- [ ] **Step 3: 實作棋局畫面**

Connect selection, legal highlights, move application, immediate saving, NPC response, current-player banner, hint, pause and undo. Disable input while NPC is calculating. In local-two-player mode show a two-second `換你囉` overlay and rotate the board only when the setting is enabled.

- [ ] **Step 4: 加入小兔子教學回饋與非法落子動畫**

Map `voiceKey` to visible child-friendly copy. Illegal moves keep the state unchanged, add a short `shake` class, and announce the nearest lesson hint through an `aria-live="polite"` region.

- [ ] **Step 5: 驗證端到端垂直切片**

Run: `npm test -- --run tests/components/GameScreen.test.tsx && npm run build`

Expected: PASS; black-and-white lesson and free play work in both modes, reload restores the last completed move.

- [ ] **Step 6: Commit**

```bash
git add src/app src/features/play tests/components/GameScreen.test.tsx
git commit -m "feat: deliver playable reversi vertical slice"
```

### Task 6: 鬥獸棋規則與課程接入

**Files:**
- Create: `src/games/jungle/rules.ts`
- Create: `src/games/jungle/evaluate.ts`
- Modify: `src/core/game/registry.ts`
- Modify: `src/features/lessons/catalog.ts`
- Test: `tests/unit/jungle.test.ts`

**Interfaces:**
- Consumes: shared `GameRules`, NPC search and `GameScreen`.
- Produces: `jungleRules`、`LESSONS.jungle` and jungle board view data.

- [ ] **Step 1: 寫完整特殊規則測試**

Cover rank captures, rat captures elephant, elephant cannot capture rat, land rat versus water rat, lion/tiger river jumps, jump blocked by a rat, own/opponent traps, water entry restrictions, own den restriction, opponent den victory and elimination victory.

```ts
it('blocks a lion river jump when a rat occupies the path', () => {
  const state = jungleFixture('blocked-river-jump');
  expect(jungleRules.legalMoves(state)).not.toContainEqual({ from: [0, 0], to: [0, 3] });
});
```

- [ ] **Step 2: 實作 7×9 棋盤與勝負**

Represent terrain separately from pieces. Calculate effective rank as zero inside the opponent trap. A player wins by entering the opponent den or when the opponent has no pieces.

- [ ] **Step 3: 接入 NPC 和四階段課程**

Evaluate den distance, material, trapped pieces and immediate threats. Create `jungle-pieces`, `jungle-terrain`, `jungle-mini`, `jungle-full`; the mini lesson uses rat, elephant, lion and tiger while preserving official movement.

- [ ] **Step 4: 執行完整測試與提交**

Run: `npm test -- --run tests/unit/jungle.test.ts tests/unit/npc.test.ts`

Expected: PASS and generated NPC moves are legal.

```bash
git add src/games/jungle src/core/game/registry.ts src/features/lessons/catalog.ts tests/unit/jungle.test.ts
git commit -m "feat: add jungle chess kingdom"
```

### Task 7: 兩人跳棋規則與課程接入

**Files:**
- Create: `src/games/checkers/geometry.ts`
- Create: `src/games/checkers/rules.ts`
- Create: `src/games/checkers/evaluate.ts`
- Modify: `src/core/game/registry.ts`
- Modify: `src/features/lessons/catalog.ts`
- Test: `tests/unit/checkers.test.ts`

**Interfaces:**
- Consumes: shared `GameRules`, NPC search and `GameScreen`.
- Produces: `checkersRules`、star-board coordinate mapping、`LESSONS.checkers`。

- [ ] **Step 1: 寫星形棋盤與連跳測試**

Test 121 playable holes, two opposite 10-piece camps, six adjacent directions, single step, multi-hop without capturing, no landing on occupied holes, and victory only when all ten pieces occupy the opponent camp.

```ts
it('generates every reachable landing in one multi-hop turn without removing jumped pieces', () => {
  const state = checkersFixture('three-hop-chain');
  const moves = checkersRules.legalMoves(state).filter(move => move.from === '0,0');
  expect(moves.map(move => move.to)).toEqual(expect.arrayContaining(['2,0', '4,0', '4,2']));
  expect(checkersRules.applyMove(state, moves[2]).pieces).toHaveLength(state.pieces.length);
});
```

- [ ] **Step 2: 實作 cube/axial 座標轉畫面座標**

Keep rules in logical axial coordinates and expose `toScreenPosition(coord)` only from `geometry.ts`. Generate moves by checking one adjacent hole or any recursively reachable jump landing, using a visited set to prevent cycles.

- [ ] **Step 3: 接入 NPC 和課程**

Evaluate total distance to target camp, number of pieces already in target and backward moves. Define `checkers-pieces`, `checkers-step`, `checkers-mini`, `checkers-full`; the mini lesson uses six pieces per side on the same valid star geometry.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/unit/checkers.test.ts tests/unit/npc.test.ts`

Expected: PASS including multi-hop and target-camp victory.

```bash
git add src/games/checkers src/core/game/registry.ts src/features/lessons/catalog.ts tests/unit/checkers.test.ts
git commit -m "feat: add chinese checkers kingdom"
```

### Task 8: 西洋棋完整規則與課程接入

**Files:**
- Create: `src/games/chess/rules.ts`
- Create: `src/games/chess/evaluate.ts`
- Modify: `src/core/game/registry.ts`
- Modify: `src/features/lessons/catalog.ts`
- Test: `tests/unit/chess.test.ts`

**Interfaces:**
- Consumes: chess.js and shared `GameRules`.
- Produces: `chessRules` adapter、promotion choice data、`LESSONS.chess`。

- [ ] **Step 1: 寫 chess.js 轉接器測試**

```ts
it.each([
  ['castling', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1'],
  ['en-passant', '8/8/8/3pP3/8/8/8/8 w - d6 0 1', 'e5d6'],
  ['promotion', '8/P7/8/8/8/8/8/k6K w - - 0 1', 'a7a8q'],
])('%s is exposed as a legal move', (_name, fen, uci) => {
  expect(chessRules.legalMoves(chessState(fen)).map(toUci)).toContain(uci);
});
```

Also test check, checkmate, stalemate, threefold repetition, fifty-move rule and insufficient material.

- [ ] **Step 2: 實作不可變 chess.js 轉接器**

Store FEN plus move history needed for repetition. Recreate a `Chess` instance for each operation, call verbose legal moves, apply to a clone and serialize the resulting FEN/history. Map chess.js terminal queries to shared `GameResult`.

- [ ] **Step 3: 接入升變選擇、NPC 和課程**

When a pawn reaches the last rank, `GameScreen` opens four 48px choices for queen, rook, bishop and knight before applying the move. Evaluate material, king safety, mobility and center control. Define `chess-pieces`, `chess-moves`, `chess-mini`, `chess-full`.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/unit/chess.test.ts tests/unit/npc.test.ts`

Expected: PASS for all listed special and draw rules.

```bash
git add src/games/chess src/core/game/registry.ts src/features/lessons/catalog.ts tests/unit/chess.test.ts
git commit -m "feat: add western chess kingdom"
```

### Task 9: 象棋完整規則與課程接入

**Files:**
- Create: `src/games/xiangqi/rules.ts`
- Create: `src/games/xiangqi/evaluate.ts`
- Modify: `src/core/game/registry.ts`
- Modify: `src/features/lessons/catalog.ts`
- Test: `tests/unit/xiangqi.test.ts`

**Interfaces:**
- Consumes: shared `GameRules`, NPC search and `GameScreen`.
- Produces: `xiangqiRules`、`LESSONS.xiangqi` and river/palace board metadata.

- [ ] **Step 1: 寫所有棋子與王安全測試**

Test rook paths, horse-leg blocking, elephant-eye blocking and river restriction, advisor palace restriction, general palace movement, flying generals, cannon screen count, soldier direction before/after river, check evasion, checkmate and no-legal-move loss.

```ts
it('rejects a move that leaves the two generals facing each other', () => {
  const state = xiangqiFixture('screen-between-generals');
  expect(xiangqiRules.legalMoves(state)).not.toContainEqual({ from: [5, 4], to: [5, 3] });
});
```

- [ ] **Step 2: 實作先產生偽合法走法、再過濾王安全**

Create per-piece move generators. Apply each candidate to a cloned board, reject positions where the current general is attacked or both generals face with no intervening piece. Terminal state is a win for the opponent when the side to move has no legal move.

- [ ] **Step 3: 接入 NPC 與課程**

Evaluate material, mobility, general safety, advanced soldiers and palace pressure. Define `xiangqi-pieces`, `xiangqi-moves`, `xiangqi-mini`, `xiangqi-full`; movement lessons isolate one piece type, while mini positions retain the generals and legal king-safety rules.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/unit/xiangqi.test.ts tests/unit/npc.test.ts`

Expected: PASS for all listed movement and king-safety rules.

```bash
git add src/games/xiangqi src/core/game/registry.ts src/features/lessons/catalog.ts tests/unit/xiangqi.test.ts
git commit -m "feat: add xiangqi kingdom"
```

### Task 10: 統一五王國課程進度與自動難度

**Files:**
- Create: `src/features/lessons/progress.ts`
- Create: `src/core/npc/difficulty.ts`
- Modify: `src/features/map/ForestMap.tsx`
- Modify: `src/features/play/GameScreen.tsx`
- Test: `tests/unit/progress.test.ts`
- Test: `tests/unit/difficulty.test.ts`

**Interfaces:**
- Consumes: lesson catalog, `AppDataV1`, completed game summary.
- Produces: `completeLesson()`、`getUnlockedLessons()`、`recommendDifficulty()`。

- [ ] **Step 1: 寫全部棋種開放、棋內逐步解鎖測試**

```ts
it('keeps all kingdoms open but unlocks lessons in order within one game', () => {
  const data = makeAppData();
  expect(getOpenGames(data)).toHaveLength(5);
  expect(getUnlockedLessons(data, 'reversi')).toEqual(['reversi-pieces']);
  const next = completeLesson(data, 'reversi-pieces');
  expect(getUnlockedLessons(next, 'reversi')).toEqual(['reversi-pieces', 'reversi-moves-4']);
});
```

- [ ] **Step 2: 寫精確自動難度測試**

Use the last three completed single-player free games only. Two wins with at most one hint in each game raise one level; two losses with at least three hints in each game lower one level; draws, lessons and abandoned games do not count; manual setting bypasses recommendation.

- [ ] **Step 3: 實作並接回地圖與棋局結算**

Display three progress dots per kingdom without locking the kingdom. At terminal result, persist a `GameSummary`, update lesson completion, compute difficulty for the next game, and keep the current game's difficulty unchanged.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/unit/progress.test.ts tests/unit/difficulty.test.ts`

Expected: PASS for unlock order and every difficulty boundary.

```bash
git add src/features/lessons src/core/npc/difficulty.ts src/features/map/ForestMap.tsx src/features/play/GameScreen.tsx tests/unit/progress.test.ts tests/unit/difficulty.test.ts
git commit -m "feat: add lesson progress and adaptive difficulty"
```

### Task 11: 故事貼紙與森林樹屋

**Files:**
- Create: `src/features/rewards/rewards.ts`
- Create: `src/features/rewards/Treehouse.tsx`
- Modify: `src/app/App.tsx`
- Test: `tests/unit/rewards.test.ts`
- Test: `tests/components/Treehouse.test.tsx`

**Interfaces:**
- Consumes: lesson completion and game summary.
- Produces: `earnedRewards(event, current)`、`placeReward()`、`Treehouse`。

- [ ] **Step 1: 寫固定、不可失去、不可重複發放測試**

```ts
it('awards a fixed sticker once and never removes existing stickers', () => {
  const first = earnedRewards({ type: 'lesson-complete', lessonId: 'reversi-pieces' }, []);
  expect(first).toEqual(['panda-leaf']);
  expect(earnedRewards({ type: 'lesson-complete', lessonId: 'reversi-pieces' }, first)).toEqual(first);
});
```

- [ ] **Step 2: 實作獎勵事件對照表**

Use explicit event-to-sticker records for first lesson, first independent move, first completed game and each kingdom's four lesson completions. Do not add random numbers, rarity, currency or daily timestamps.

- [ ] **Step 3: 實作樹屋收藏與擺放**

Render unlocked sticker buttons at least 48×48. Selecting a sticker then tapping a treehouse zone saves normalized `x`/`y` coordinates; selecting an already placed sticker offers `收回收藏冊`. Keyboard activation must perform the same actions.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/unit/rewards.test.ts tests/components/Treehouse.test.tsx`

Expected: PASS; no reward is random or removed.

```bash
git add src/features/rewards src/app/App.tsx tests/unit/rewards.test.ts tests/components/Treehouse.test.tsx
git commit -m "feat: add story stickers and treehouse"
```

### Task 12: 家長專區、成人操作與安全重設

**Files:**
- Create: `src/features/parents/ParentGate.tsx`
- Create: `src/features/parents/ParentArea.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/core/storage/store.ts`
- Test: `tests/components/ParentArea.test.tsx`

**Interfaces:**
- Consumes: `AppDataV1`, storage APIs and progress summaries.
- Produces: three-second `ParentGate`, settings form, progress view and two-step reset.

- [ ] **Step 1: 寫長按、設定與刪除確認測試**

```tsx
it('requires a three-second hold and two confirmations before reset', async () => {
  const clock = useFakeTimers();
  render(<ParentAreaHarness />);
  fireEvent.pointerDown(screen.getByRole('button', { name: '進入家長專區' }));
  clock.advanceTimersByTime(2999);
  expect(screen.queryByText('各棋種學習進度')).not.toBeInTheDocument();
  clock.advanceTimersByTime(1);
  expect(screen.getByText('各棋種學習進度')).toBeVisible();
  await user.click(screen.getByRole('button', { name: '重設全部資料' }));
  expect(screen.getByRole('button', { name: '確認清除且無法復原' })).toBeVisible();
});
```

- [ ] **Step 2: 實作成人操作與設定**

Cancel the hold on pointer-up, pointer-cancel or pointer-leave. Parent settings include NPC mode, voice, sound, move hints, 15-minute reminder and two-player rotation. Save each change immediately and surface storage warnings in the parent area.

- [ ] **Step 3: 實作進度摘要與安全重設**

Show completed lesson stages, learned concept labels, hint count, recent game and unlocked stickers. Reset first opens an explanation dialog; only the exact second action `確認清除且無法復原` calls `clearAppData`.

- [ ] **Step 4: 執行與提交**

Run: `npm test -- --run tests/components/ParentArea.test.tsx`

Expected: PASS for short hold rejection, cancelled hold, successful hold, setting persistence and two-step reset.

```bash
git add src/features/parents src/app/App.tsx src/core/storage/store.ts tests/components/ParentArea.test.tsx
git commit -m "feat: add protected parent area"
```

### Task 13: 語音、休息提醒、PWA 與離線錯誤體驗

**Files:**
- Create: `src/core/audio/audio.ts`
- Create: `scripts/generate-icons.mjs`
- Create: `public/icons/icon-192.png`
- Create: `public/icons/icon-512.png`
- Modify: `vite.config.ts`
- Modify: `src/features/play/GameScreen.tsx`
- Modify: `src/app/App.tsx`
- Test: `tests/unit/audio.test.ts`
- Test: `tests/components/RestReminder.test.tsx`

**Interfaces:**
- Consumes: visible prompt copy and parent settings.
- Produces: `playPrompt(key)`、audio status, 15-minute reminder and installable offline PWA.

- [ ] **Step 1: 寫音訊被阻擋與關閉時的測試**

```ts
it('returns blocked without throwing and leaves visible copy available', async () => {
  const audio = makeRejectingAudio(new DOMException('blocked', 'NotAllowedError'));
  await expect(playPrompt('choose-move', audio)).resolves.toEqual({ status: 'blocked' });
});
```

- [ ] **Step 2: 實作音訊控制器**

Do not speak before user interaction. Use `SpeechSynthesisUtterance` with locale `zh-TW`, cancel obsolete prompts before speaking the next prompt, return `played`, `disabled`, `missing` or `blocked`, and always keep the matching visible/animated prompt on screen. The prototype does not depend on network speech services; if the browser has no usable voice, it uses the visible prompt and animation.

- [ ] **Step 3: 實作休息提醒**

Count active foreground play time only. At 15 minutes show a non-punitive full-screen rabbit card with `休息一下` and `再玩一小局`; pausing or hiding the page stops the timer, and either action resets it.

- [ ] **Step 4: 產生小兔子圖示並設定 PWA 快取與更新提示**

Install `sharp` as a development dependency. `scripts/generate-icons.mjs` must render the same fixed SVG—a cream circular background, green forest ring and centered white rabbit face—to 192×192 and 512×512 PNG files:

```js
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="250" fill="#fff8dc"/>
  <circle cx="256" cy="256" r="220" fill="#79a963"/>
  <ellipse cx="202" cy="150" rx="44" ry="108" fill="#fff"/>
  <ellipse cx="310" cy="150" rx="44" ry="108" fill="#fff"/>
  <circle cx="256" cy="292" r="142" fill="#fff"/>
  <circle cx="208" cy="278" r="13" fill="#35563c"/>
  <circle cx="304" cy="278" r="13" fill="#35563c"/>
  <path d="M241 326 Q256 340 271 326" fill="none" stroke="#ef875d" stroke-width="12" stroke-linecap="round"/>
</svg>`;

await mkdir('public/icons', { recursive: true });
await Promise.all([192, 512].map(size =>
  sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/icons/icon-${size}.png`)
));
```

Configure `vite-plugin-pwa` with these two icons and `registerType: 'prompt'`; show updates only in the parent area. Precache the app assets and use an app-shell navigation fallback so previously visited game screens open offline.

- [ ] **Step 5: 執行與提交**

Run: `npm test -- --run tests/unit/audio.test.ts tests/components/RestReminder.test.tsx && npm run build`

Expected: PASS and `dist/manifest.webmanifest` plus service worker files exist.

```bash
git add src/core/audio scripts/generate-icons.mjs src/app src/features/play public vite.config.ts package.json package-lock.json tests/unit/audio.test.ts tests/components/RestReminder.test.tsx
git commit -m "feat: add audio rest reminders and offline pwa"
```

### Task 14: 全流程、響應式、無障礙與恢復驗收

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/five-games.spec.ts`
- Create: `tests/e2e/resume-offline.spec.ts`
- Create: `tests/e2e/responsive.spec.ts`
- Create: `tests/e2e/parent-rewards.spec.ts`
- Create: `docs/manual-testing/child-usability-script.md`
- Modify: `package.json`

**Interfaces:**
- Consumes: complete application.
- Produces: repeatable browser acceptance suite and child usability script.

- [ ] **Step 1: 寫五棋種雙模式冒煙測試**

```ts
for (const game of ['象棋', '西洋棋', '跳棋', '鬥獸棋', '黑白棋']) {
  test(`${game} supports npc and local two-player`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: new RegExp(game) }).click();
    await expect(page.getByRole('button', { name: '單人對森林夥伴' })).toBeVisible();
    await expect(page.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
  });
}
```

- [ ] **Step 2: 寫保存、重新整理、離線與儲存失敗測試**

Start a legal move, reload and compare the board. Complete one online load, switch the browser context offline and reload. Inject a throwing storage shim and verify the parent-facing warning while the in-memory game remains playable.

- [ ] **Step 3: 寫三種 viewport 與觸控尺寸測試**

Run at 390×844, 768×1024 and 1024×768. Assert there is no horizontal document overflow, the board remains square within one pixel, and every visible actionable child control has a bounding box of at least 48×48.

- [ ] **Step 4: 寫家長與獎勵全流程測試**

Complete a first lesson, verify its fixed sticker, place and remove it, hold the parent gate for three seconds, verify progress, update settings, reload, and verify persistence.

- [ ] **Step 5: 建立人工幼兒測試腳本**

Document a 30-second demonstration followed by a three-minute independent task. Record participant age band only, whether the child independently selected a kingdom, started the first lesson and completed one legal move, plus observed confusion. Passing threshold is at least 4 of 5 children; do not record names, photos or contact data.

- [ ] **Step 6: 執行完整驗證**

Run:

```bash
npm test -- --run
npm run build
npx playwright install chromium
npx playwright test
```

Expected: all unit, component and browser tests PASS; production build succeeds; five games are reachable in both modes; resume and offline tests pass at all three viewports.

- [ ] **Step 7: Commit**

```bash
git add playwright.config.ts tests/e2e docs/manual-testing/child-usability-script.md package.json package-lock.json
git commit -m "test: verify complete kids board game experience"
```

## Execution Order and Checkpoints

1. Tasks 1–5 produce the first testable vertical slice: a responsive forest map and complete black-and-white game experience.
2. Tasks 6–9 each add one independently reviewable chess kingdom.
3. Tasks 10–13 integrate progression, rewards, parents, audio and offline use.
4. Task 14 is the release gate. Do not claim the prototype complete until every automated check passes and the manual child-usability script is ready; the real five-child study remains a family testing activity.
