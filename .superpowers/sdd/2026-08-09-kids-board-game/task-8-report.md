# Task 8 Report — 西洋棋完整規則與城堡山谷接入

- 日期：2026-08-09
- 基準 HEAD：`ef0a473b95c91dc08443772804a77a784a0efb84`
- chess.js：`1.4.0`
- 交付狀態：完成

## 交付摘要

- 以 chess.js 1.4.0 建立不可變 `GameRules` adapter。狀態保存起始 FEN、目前 FEN 與完整 UCI move history，能在重載後保留三次重複判定所需資訊。
- 完整接入王車易位、吃過路兵、皇后／城堡／主教／騎士四種升變、將軍、將死、逼和、三次重複、五十回合與子力不足。
- `deserialize` 驗證 runtime 結構、FEN、逐步 history 合法性、重播後 FEN 一致性、兩王不相鄰、兵不在底線、易位權對應正確王車，以及非行棋方國王不在非法受攻狀態。公開 `chessState` 建構邊界也套用相同棋局有效性驗證。
- 加入 material、king safety、mobility、center control evaluator，並沿用共享 deadline-aware NPC search；單人 NPC 只會選合法著法。
- 新增 `chess-pieces`、`chess-moves`、`chess-mini`、`chess-full` 四階段圖像課程，另有獨立 `8×8 自由對局`；完整串接 App → 城堡山谷 → 單人／雙人 → 難度 → 課程／自由對局。
- 正式棋盤使用 32 個具棋種名稱的 Unicode 棋子圖像；白／黑方同時有 `△`／`●` 非色彩 side cue。選取、合法落點、吃子外框、將軍國王提示與終局卡清楚可辨識。
- 升變先顯示四個具 accessible name 的選擇按鈕，每個至少 48×48px；未選定前不落子、不切換回合、不寫入新棋局狀態。
- Chess 沿用共享存檔、重載、暫停、提示、悔棋、單人撤回兩 ply、雙人交棒、終局與重玩流程；存檔 key 以 `chess:<mode>:<lesson|free>` 隔離。
- 390px 以上直接使用 64 個實際 48×48px 格；375px 等較窄手機使用 noninteractive 64 格總覽搭配 48px 棋子／落點 tray，仍能完成實際落子。

## TDD RED / GREEN 紀錄

### 1. Domain、adapter、特殊規則與 NPC

RED：

```text
npm test -- --run tests/unit/chess.test.ts
FAIL tests/unit/chess.test.ts
Failed to resolve import "../../src/games/chess/rules"
Test Files 1 failed
```

失敗原因符合預期：Chess production module 尚不存在。

GREEN：

```text
npm test -- --run tests/unit/chess.test.ts tests/unit/npc.test.ts
Test Files 2 passed
Tests 29 passed
```

後續加入更嚴格 invalid-position cases 後，focused 最終結果為 32 個 domain/NPC tests 全通過（包含在最終 focused 45 tests 中）。

### 2. App、課程、升變、共享棋局流程與 responsive UI

RED：

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx
Test Files 1 failed
Tests 12 failed
```

失敗原因符合預期：App 尚把城堡山谷導向 coming-soon，GameScreen 尚未接受 chess adapter。

第一次 GREEN 收斂：12 項中 10 項通過，剩餘 2 項揭露 Chess hint 未選出建議棋子，以及 compact control accessible name 順序不符。修正後：

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx \
  tests/components/GameScreen.test.tsx \
  tests/components/JungleGameScreen.test.tsx \
  tests/components/CheckersGameScreen.test.tsx
Test Files 4 passed
Tests 73 passed
```

### 3. 獨立自由對局入口

RED：

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx -t "independent free game"
Tests 1 failed | 12 skipped
Unable to find button /8×8 自由對局/
```

GREEN：

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx
Test Files 1 passed
Tests 13 passed
```

### 4. 反序列化棋局有效性 hardening

RED A：兩王相鄰與沒有城堡卻保留易位權的存檔，chess.js 1.4.0 基礎 FEN validator 會接受。

```text
npm test -- --run tests/unit/chess.test.ts -t "malformed, illegal"
Tests 2 failed | 5 passed | 12 skipped
expected deserialize to throw
```

RED B：公開 state constructor 尚未拒絕兩王相鄰。

```text
npm test -- --run tests/unit/chess.test.ts -t "public state-construction"
Tests 1 failed | 19 skipped
expected chessState to throw
```

GREEN：自訂棋局一致性 validator 套用在 `chessState` 與 history replay／deserialize 邊界，所有 invalid cases 與合法特殊規則同時通過。

## 最終驗證

```text
npm test -- --run tests/unit/chess.test.ts tests/unit/npc.test.ts \
  tests/components/ChessGameScreen.test.tsx
Test Files 3 passed
Tests 45 passed
```

```text
npm test -- --run
Test Files 12 passed
Tests 182 passed
```

```text
npm run test:e2e
8 passed
```

Playwright 真實瀏覽器量測涵蓋：

- Chess 390×844：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 768×1024：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 1024×768：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 375×812：compact overview + 16 個 48px 棋子按鈕 + 48px 合法落點按鈕，可完成落子、無重疊、無水平溢位。
- 既有 Checkers 623、624、768、1024 viewport 回歸同時全綠。

```text
npm run build
tsc -b && vite build
✓ built
```

```text
git diff --check
exit 0
```

完整 Vitest 曾出現一項 registry 測試失敗，根因是舊測試使用 `chess` 作為「尚未註冊的示例 ID」，與本任務要求預註冊 Chess 直接衝突。測試示例改用仍未註冊的 `xiangqi`，原本「首次註冊成功、重複註冊拒絕」的 contract 與斷言強度維持不變。

## Changed files

- `src/games/chess/rules.ts`（新增）
- `src/games/chess/evaluate.ts`（新增）
- `src/core/game/registry.ts`
- `src/features/lessons/catalog.ts`
- `src/features/play/gameAdapters.ts`
- `src/features/play/GameScreen.tsx`
- `src/features/play/BoardView.tsx`
- `src/features/play/CompactChessView.tsx`（新增）
- `src/features/play/ModePicker.tsx`
- `src/app/App.tsx`
- `src/app/app.css`
- `tests/unit/chess.test.ts`（新增）
- `tests/unit/session.test.ts`
- `tests/components/ChessGameScreen.test.tsx`（新增）
- `tests/e2e/chess-responsive.spec.ts`（新增）
- `.superpowers/sdd/2026-08-09-kids-board-game/task-8-report.md`（本報告）

## 剩餘風險

- 棋子使用系統 Unicode chess glyph；已提供文字 accessible name 與 `△`／`●` side cue，但不同作業系統字型外觀仍可能略有差異，需在目標家庭裝置做人工視覺抽查。
- NPC expert 深度搜尋受共享 1.5 秒 deadline 限制，會安全回退到已完成評估的合法 root move；低階裝置棋力可能因此下降，但不會卡住或產生非法著法。
- 自動測試已覆蓋規則與裝置尺寸；3–5 歲兒童能否理解棋子圖像、課程語音與 compact tray，仍需要規格所要求的實際幼兒可用性測試。
- Playwright 執行時只有 `NO_COLOR`／`FORCE_COLOR` 環境 warning，沒有產品或測試 failure。
