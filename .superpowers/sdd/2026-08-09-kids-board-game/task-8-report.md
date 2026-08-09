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

### 5. 不可能子力配置防線

RED：`chessState` 與 `deserialize` 都接受九個兵、八兵外加第二皇后、八兵外加第三城堡。

```text
npm test -- --run tests/unit/chess.test.ts -t "impossible material|promotion surplus"
Tests 3 failed | 1 passed | 20 skipped
```

GREEN：每方現在必須恰有一王、至多八兵／十六子；皇后、城堡、主教、騎士超過原始配額的總數，必須由缺少的兵支付。七兵升變成第二皇后的合法序列仍能 serialize／deserialize。

### 6. 升變 pending 跨重載保存

RED：升變 dialog 開啟後沒有保存座標、合法 pending 重載後不恢復、離開路由不清除 pending。

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx -t "promotion|pending"
Tests 3 failed | 2 passed | 12 skipped
```

GREEN：存檔只保存 `{from,to}`；重載時完全不信任 payload，而是由目前棋局重新推導並要求 q/r/b/n 四個合法候選。合法 pending 恢復 dialog 與棋盤鎖定，Enter／Space 純鍵盤選擇只套用一次；tampered、格式錯誤、過期座標在記憶體／UI 丟棄且不被正規化成有效值，下一次正常保存即移除。完成升變、悔棋、重開與三種離開入口都清除 pending。

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx -t "promotion|pending|expired|tampered"
Test Files 1 passed
Tests 6 passed | 12 skipped
```

### 7. 誠實的走法課程與 event progress

RED：舊 fixture 的預期主教位置實為兵、騎士位置為空，且沒有 `successMovePredicate`。

```text
npm test -- --run tests/unit/chess.test.ts -t "teaches rook"
Tests 1 failed | 24 skipped
```

GREEN：fixture 明確提供可移動的城堡、主教、騎士，文案同步改為三種走法。progress 只接受這三種棋子的合法 move event，並要求 after state 精確等於實際套用結果；直接測試三者移動成功、國王移動不會誤過關。

### 8. Responsive 整體幾何與 mutation 驗證

第一輪 RED 揭露 compact 48px 按鈕的 3px border 使 `client` 為 42px、角落 badge 的 `scroll` 為 45px；內容仍完整位於 48px outer border-box，因此修正裁切判準為同時比較 rect／client／scroll，只有 scroll extent 超過 outer rect 才視為裁切。

完整 geometry guard 逐一驗證可見 interactive controls 能捲入 viewport、48px 操作目標、主要面板與 overview bounds、正面積 control／跨面板 overlap、水平 document overflow 與 clipped content。狀態涵蓋 compact 白方、交棒、黑方、升變 dialog、終局，以及三個 direct-board viewport。

兩次暫時 mutation 都如預期 RED，之後已移除：

- 把 tools 絕對定位到頂端，測試抓到 header／coach／tools 的 control 與 panel overlap。
- 把 compact controls 改為 500px hidden panel 並加入 650px child，測試同時抓到 viewport 越界與 clipping。

### 9. 單人 NPC 升變 pending ownership

RED：single 模式黑方合法 `a2→a1` pending 會恢復成人類 promotion dialog；同時 `npcOwnsTurn` 為真、NPC timer 也會啟動，形成 stale dialog 與 NPC 落子 race。

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx \
  -t "single-player NPC promotion|single-player human promotion|local black-player promotion"
Tests 1 failed | 2 passed | 18 skipped
```

GREEN：pending restore 現在接收 mode，single 模式只允許目前的人類 owner（現為白方／`first`）恢復；local 模式仍允許雙方。NPC effect 另以 `pendingPromotion` 明確 gate。直接 regression 證明 single 黑方 payload 不出 dialog、NPC 250ms 後正常完成一步且正常存檔移除 stale pending；single 白方與 local 黑方仍恢復四選項 dialog。

```text
npm test -- --run tests/components/ChessGameScreen.test.tsx \
  -t "single-player NPC promotion|single-player human promotion|local black-player promotion|promotion|pending"
Test Files 1 passed
Tests 9 passed | 12 skipped
```

### 10. 跨平台 Playwright launcher

原先 `env -u NO_COLOR` 只適用 POSIX shell。RED 直接執行尚不存在的 `scripts/run-playwright.mjs --help` 得到 `MODULE_NOT_FOUND`；第一個 GREEN 嘗試也揭露 `playwright/cli` 未由套件 exports 公開。最終 launcher 經由已公開的 `playwright/package.json` 定位 bin `cli.js`，用 `process.execPath` spawn，複製環境後刪除 `NO_COLOR`，並轉送 argv、stdio、signal 與 exit code。

```text
node scripts/run-playwright.mjs --help
npm run test:e2e -- --help
exit 0；global/test help 正常，無 NO_COLOR/FORCE_COLOR warning
```

### 11. 標準 Vitest 穩定執行

Round 1 的預設並行完整套件兩次都只有既有 Checkers NPC deadline 壓力測試在 5.08–5.32 秒碰到 5 秒 timeout；同一測試單跑為 2.45 秒。根因是 test-file worker 並行競爭 CPU，而非 Checkers contract 或 timeout 過嚴。

`vite.config.ts` 設定 `maxWorkers: 1`，未修改、跳過或放寬任何 Checkers 斷言／timeout。修正後依 gate 只跑一次標準指令，195/195 通過；本次完整 suite 為 24.34 秒，tradeoff 是以較長 wall time 換取穩定的 CPU deadline 測試。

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
Tests 195 passed
Duration 24.34s
```

Vitest 的單 worker concurrency 已是 repo config，因此呼叫者不需另加 CLI flag，標準 `npm test -- --run` 本身即使用穩定設定。

```text
npm run test:e2e
11 passed
```

Playwright 真實瀏覽器量測涵蓋：

- Chess 390×844：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 768×1024：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 1024×768：64 個 direct gridcell，全部至少 48×48px、無重疊、無水平溢位。
- Chess 375×812：compact overview + 白／黑方各 16 個 48px 棋子按鈕 + 48px 合法落點按鈕，可完成落子與交棒。
- Chess 375×812 promotion：overview、四個選項、modal bounds／裁切／重疊全數通過。
- Chess 375×812 terminal：overview、操作盤、工具列與終局卡 bounds／裁切／重疊全數通過。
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
- `package.json`（Playwright script 改由跨平台 Node launcher 執行）
- `scripts/run-playwright.mjs`（新增）
- `vite.config.ts`（Vitest `maxWorkers: 1`）
- `tests/unit/chess.test.ts`（新增）
- `tests/unit/session.test.ts`
- `tests/components/ChessGameScreen.test.tsx`（新增）
- `tests/e2e/chess-responsive.spec.ts`（新增）
- `.superpowers/sdd/2026-08-09-kids-board-game/task-8-report.md`（本報告）

## 剩餘風險

- 棋子使用系統 Unicode chess glyph；已提供文字 accessible name 與 `△`／`●` side cue，但不同作業系統字型外觀仍可能略有差異，需在目標家庭裝置做人工視覺抽查。
- NPC expert 深度搜尋受共享 1.5 秒 deadline 限制，會安全回退到已完成評估的合法 root move；低階裝置棋力可能因此下降，但不會卡住或產生非法著法。
- 自動測試已覆蓋規則與裝置尺寸；3–5 歲兒童能否理解棋子圖像、課程語音與 compact tray，仍需要規格所要求的實際幼兒可用性測試。
- Playwright Node launcher 在所有平台以複製後的環境移除 `NO_COLOR`；最終完整輸出無該 warning。
