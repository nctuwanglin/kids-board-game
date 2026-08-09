# Task 5 Report：完成第一個端到端可玩棋局

## 狀態

完成。黑白棋現在可由森林地圖進入模式選擇，支援單人 NPC 與同機雙人、4×4 移動教學與 8×8 自由對局、提示、非法落子回饋、暫停、悔棋、即時保存及重新載入。

## 設計計畫與檢視

- **主體／任務：** 3–5 歲孩子在小兔子教練陪伴下完成一次黑白棋落子，棋盤是唯一主焦點。
- **色彩：** 竹墨 `#35563c`、苔綠 `#79a963`、草地 `#dff0c8`、羊皮紙 `#fff8dc`、珊瑚 `#ef875d`、天空 `#cceef2`。
- **字體：** 故事標題節制使用 BiauKai／DFKai-SB fallback；內文使用 PingFang TC／Noto Sans TC／system。
- **版面：** 手機採教練→棋盤→工具的直向單線流程；平板採教練與正方棋盤平衡並列。主要按鈕至少 48px，鍵盤焦點清楚，並尊重 reduced motion。
- **識別元素：** 合法落點是長在棋盤上的珊瑚色森林莓果；除小兔子、棋子與莓果外不加無關裝飾。
- **對照既有森林冒險設計：** 保留地圖的圓潤卡片、自然色與角色引導，但移除地圖式的多卡資訊密度。原本容易落入通用「可愛遊戲卡片」的模式，因此把記憶點收斂成棋盤內的莓果，而非再加徽章、漸層或漂浮裝飾。

## TDD 證據

### RED

依序觀察到下列預期失敗，再加入最小實作：

1. 模式選擇：找不到 `單人對森林夥伴`。
2. 進入棋局：找不到 `黑白竹谷棋局`。
3. 教學操作：找不到含 `白棋` 的大按鈕。
4. 非法落子：棋盤缺少 `shake` class。
5. 提示：找不到 `小兔子提示`。
6. 暫停：找不到 `暫停` 與暫停 dialog。
7. 雙人交棒／旋轉：找不到 `黑棋輪到你`。
8. NPC 鎖定：找不到 `森林夥伴正在想`。
9. 重新載入：已保存的黑棋數預期 4、實際回到 2。
10. 課程完成：`progress.reversi` 尚未建立。

### GREEN

- 每次 RED 後均重跑 `npm test -- --run tests/components/GameScreen.test.tsx`，最終 9/9 通過。
- 測試使用實際 `GameScreen`／`BoardView`、實際 `GameSession`／`reversiRules`／`findNpcMove`，以及真實記憶體版 `StorageAdapter`；未以 mock 斷言行為，也未加入 test-only production API。

## 最終驗證（2026-08-09 13:54 Asia/Taipei）

```text
npm test -- --run tests/components/GameScreen.test.tsx
Test Files  1 passed (1)
Tests       9 passed (9)

npm test -- --run
Test Files  6 passed (6)
Tests       55 passed (55)

npm run build
tsc -b && vite build
✓ 28 modules transformed
✓ built in 90ms

git diff --check
exit 0, no output
```

## 變更檔案

- `src/features/play/ModePicker.tsx`
- `src/features/play/BoardView.tsx`
- `src/features/play/GameScreen.tsx`
- `src/app/App.tsx`
- `src/app/app.css`
- `tests/components/GameScreen.test.tsx`
- `.superpowers/sdd/task-5-report.md`

## 自我檢視

- 模式：單人顯示三個具名難度；同機雙人直接開始。
- 教學：白棋控制才揭示合法莓果；自由對局可直接點合法落點，沒有假裝移動既有棋子。
- 棋局：合法落子走既有規則並即時保存；非法落子不改 state，提供 shake 與 polite live feedback。
- NPC：使用既有搜尋與評估；思考期間棋盤、提示、悔棋鎖定；回應後單人悔棋一次撤銷孩子與 NPC 兩手。
- 雙人：每手顯示兩秒 `換你囉`；只在設定開啟且輪到白棋時旋轉。
- 保存：保存 state 與 history；同模式／同課程重新載入可恢復最近完成的一手；課程完成與提示次數寫入既有 schema。
- 無障礙：按鈕不用拖曳、合法落點有文字 label 與形狀、cell 有 `aria-pressed`、focus-visible 明確、動畫可降低。

## 已知限制／疑慮

- 本垂直切片只實作黑白棋；其餘四個王國仍沒有棋盤規則畫面，符合本任務明訂範圍。
- 8×8 棋盤為避免手機橫向捲動會隨視窗縮小；在小於 384px 的極窄螢幕，單格無法同時維持 48px。4×4 幼兒教學棋盤與所有主要操作按鈕維持至少 48px。
- 尚未進行真機觸控與 3–5 歲兒童可用性測試；本次證據為 jsdom 元件測試與 production build。

---

## Review 修正輪（2026-08-09）

### 設計補充與檢視

- 在既有竹墨、苔綠、草地、羊皮紙、珊瑚與天空色系內新增活動選擇，不引入新視覺語言。
- 4×4 教學與 8×8 自由對局各以真正不同格數的迷你棋盤圖支援尚未識字的孩子；難度使用樹苗、松果、山峰，工具使用燈籠、回頭腳印、暫停樹樁，所有圖像都有可存取名稱且未從 accessibility tree 隱藏。
- 非黑白棋王國使用自己的 catalog 圖示、名稱與誠實的「正在整理棋盤」抵達畫面，不再錯誤進入黑白棋。
- 自我檢視後仍把珊瑚莓果保留為唯一棋盤內 signature；新增圖像只承擔選擇與操作辨識，不作裝飾。

### Review RED 證據

首次加入 12 個 review regression 後執行：

```text
npm test -- --run tests/components/GameScreen.test.tsx
Test Files  1 failed (1)
Tests       13 failed | 8 passed (21)
```

失敗逐項重現：production flow 缺少活動選擇、其他王國誤開 Reversi、缺少具名圖像、NPC turn reload 未鎖定／續走、pass 未連續排程、pause/restart 未取消 timer、handoff 未鎖盤、save context 互相覆寫、8×8 CSS contract 缺失、重複非法落子 animation marker 不變。

### Review GREEN 證據

```text
# 導覽、production lesson route、placeholder、圖像 cues
Test Files  1 passed (1)
Tests       4 passed | 17 skipped (21)

# NPC ownership/pass、timer cleanup、handoff、persistence、shake、CSS contract
Test Files  1 passed (1)
Tests       9 passed | 12 skipped (21)

# 全部 Task 5 component regressions
Test Files  1 passed (1)
Tests       21 passed (21)
```

### Review 最終驗證（2026-08-09 14:10 Asia/Taipei）

```text
npm test -- --run tests/components/GameScreen.test.tsx
Test Files  1 passed (1)
Tests       21 passed (21)

npm test -- --run
Test Files  6 passed (6)
Tests       67 passed (67)

npm run build
tsc -b && vite build
✓ 28 modules transformed
✓ built in 99ms

git diff --check
exit 0, no output
```

### Review 自我檢視

1. **Production lesson route：** App → 黑白竹谷 → 單人/雙人 → 4×4 移動小教室或 8×8 自由對局；App-level test 驗證 16 格 lesson board 與白棋控制。
2. **NPC ownership/reload/pass：** `npcOwnsTurn` 完全由 `mode`、persisted session `currentPlayer`、`result` 推導；reload 會自動鎖盤續走，second pass 會再走，first pass 停止。
3. **Pending callbacks：** NPC effect 依賴 pause、session identity、難度、mode、lesson 與 storage；cleanup 取消舊 timer；fake-timer tests 驗證 pause、continue、restart 與 stale save。
4. **Legal markers：** 自由雙人每手與 NPC 回應後維持莓果；lesson 仍由大型白棋 control 控制。
5. **390px targets：** `board-size-8 board-target-48` 是穩定 contract；≤420px shell 採 edge-to-edge，390px border-box 扣除 3px×2 邊框後正好 384px grid，每格 48×48，且 shell 隱藏水平 overflow。
6. **Persistence：** key 為 `reversi:${mode}:${lessonId ?? 'free'}`；測試同時保存／恢復 local free、local lesson、single free。
7. **Non-reading cues：** 三難度與 Hint/Undo/Pause 都有不同、醒目、具名的 visible pictogram。
8. **其他王國：** 顯示 catalog icon/name arrival placeholder 與大型回地圖操作，完全沒有 Reversi mode controls。
9. **Handoff：** `換你囉` 顯示完整兩秒期間 board disabled，倒數結束才可下第二手。
10. **Repeated illegal moves：** 遞增 marker 並交替 odd/even keyframe，連續非法點擊每次重新觸發 shake 且棋局 state 不變。

### Review 後剩餘疑慮

- 390px 的實際 browser 幾何量測依 review 指示留給 Task 14；本輪以明確 class contract 與 box-model CSS 固定 384px usable grid。
- 真機觸控與幼兒可用性研究仍屬後續驗收，不影響本輪自動測試與 build 結果。

---

## Pass-aware undo review 修正輪（2026-08-09）

### RED 證據

先以 session-level regression 重現固定撤兩手的錯誤：

```text
npm test -- --run tests/unit/session.test.ts
Test Files  1 failed (1)
Tests       2 failed | 6 passed (8)
```

再加入 production component regressions，首次聚焦執行結果：

```text
Test Files  1 failed (1)
Tests       4 failed | 2 passed | 20 skipped (26)
```

失敗涵蓋：8×8 的 48px CSS target 未實際使用、教學棋子在 NPC／暫停／交棒時仍可操作、混合棋盤尺寸的 saved history 被接受，以及 pass-chain NPC 測試的分段 timer 行為。

### GREEN 與最終驗證

```text
# 聚焦 review regressions
Test Files  1 passed (1)
Tests       6 passed | 20 skipped (26)

# Task 5 component + session regressions
Test Files  2 passed (2)
Tests       34 passed (34)

npm test -- --run
Test Files  6 passed (6)
Tests       74 passed (74)

npm run build
tsc -b && vite build
✓ 28 modules transformed
✓ built in 99ms

git diff --check
exit 0, no output
```

### 自我檢視

1. **Pass-aware undo：** 單人悔棋回溯 history 到最近一次孩子（first）落子前；孩子因 pass 連走只撤一手，NPC 因 pass 連走則完整撤回該輪。雙人仍只撤一手。
2. **操作鎖定：** lesson token 與棋盤共用 NPC ownership、pause、handoff 三種鎖定條件，鎖定期間不會揭示提示或改寫教練訊息。
3. **響應式棋盤：** 兩欄棋局延後至 800px；8×8 使用 `--target-cell-size: 48px` 計算 board border-box，在 390px viewport 搭配 3px 邊框得到 384px grid，在 768px 單欄版面仍維持相同 cell target。
4. **Route reset：** `GameScreen` key 包含 mode 與 lesson id，production flow 在自由對局與課程間切換時會建立新 session state。
5. **Restore safety：** saved state 與每筆 history 必須維持一致棋盤尺寸；課程另須符合 catalog board size。無效 slot 回退新棋局，其他 save slot 不受影響。

---

## Compact phone breakpoint review（2026-08-09）

### RED

新增 CSS contract，要求 compact edge-to-edge 規則涵蓋至 479px，並在同一規則中以 3px 邊框搭配 `--target-board-size`：

```text
npm test -- --run tests/components/GameScreen.test.tsx -t "compact-phone"
Test Files  1 failed (1)
Tests       1 failed | 25 skipped (26)
原因：找不到 @media (max-width: 479px)，現有規則只涵蓋至 420px。
```

### GREEN 與最終驗證

```text
# 聚焦 regression
Test Files  1 passed (1)
Tests       1 passed | 25 skipped (26)

# 完整 GameScreen component suite
Test Files  1 passed (1)
Tests       26 passed (26)

npm test -- --run
Test Files  6 passed (6)
Tests       74 passed (74)

npm run build
tsc -b && vite build
✓ 28 modules transformed
✓ built in 251ms
```

### 自我檢視

- compact rule 改為 `max-width: 479px`，421–447px 常見手機寬度不再承受 screen 與 board-panel 的雙層水平 padding。
- 規則持續讓 board panel edge-to-edge、隱藏溢出，並以 3px 邊框產生 390px board border-box／384px grid；480px 起正常 padding 仍可容納 394px board target。
