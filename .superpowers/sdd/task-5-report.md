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
