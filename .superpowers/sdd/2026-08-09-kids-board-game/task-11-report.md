# Task 11 實作報告：故事貼紙與森林樹屋

## 完成範圍

- 建立 27 張固定故事貼紙的 catalog：20 堂課各一張、第一次自由對局獨立落子、第一次完成棋局，以及五個王國各自完成四堂課的里程碑。
- `earnedRewards(event, current)` 使用明確、可重現的事件對照；未知事件安全 no-op，同一事件不重複，且不移除既有解鎖。
- `placeReward` 與 `removePlacement` 維持 AppData immutable；只允許已解鎖且已知的貼紙，座標必須 finite 並 clamp 到 `0..1`，重放只更新指定貼紙，收回不取消解鎖。
- AppDataV1 storage validation/recovery 只保留 known unique reward ids；placement 必須屬於已解鎖貼紙，recovery 會 clamp normalized coordinates 並捨棄 unknown、locked 或 malformed placement。
- GameScreen 接上 production lesson completion、free-play human/local independent move、terminal summary 與 four-lesson kingdom completion。NPC 自動落子不會觸發 independent-move reward；既有 summary/session id 與固定 sticker id 共同維持 reload/replay exactly-once。
- ForestMap 增加 48px 小兔子「我的樹屋」入口；App 增加 production Treehouse route、返回與 storage persistence。
- Treehouse 提供 locked silhouette、每張 unlocked 48×48 accessible sticker button（含名稱與來源）、pointer normalized placement、鍵盤中心 placement、收回收藏冊、空收藏狀態與可略過的溫和 feedback。
- Treehouse sticker positioning 使用 normalized CSS variables，resize 後仍以場景相對位置呈現；場景 clamp 不溢位，並加入 mobile/tablet overflow 與 geometry contracts。

## TDD 與測試

- Rewards core RED：module 尚未存在；加入完整事件表、idempotence、unknown no-op、catalog safety 與 immutable placement tests 後實作至 GREEN。
- Storage RED：既有 recovery 保留 unknown/duplicate ids、未 clamp 且接受 locked placement；收斂 schema/recovery 後 GREEN。
- Treehouse/route RED：元件與入口尚未存在；加入 pointer、keyboard、reload、locked-target、48px 與 CSS contract tests 後實作至 GREEN。
- GameScreen events RED：lesson/free/terminal/kingdom rewards 都尚未寫入；接上 production persistence 與 feedback 後 GREEN。

最新驗證結果：

- Focused rewards/Treehouse/storage/ForestMap/GameScreen：`67/67` tests passed。
- Full Vitest：`18/18` files、`286/286` tests passed（原 268 tests 全數保留並通過，新增 18 tests）。
- Production build：`tsc -b && vite build` exit 0。
- `git diff --check`：exit 0。

## E2E 證據邊界

依任務既有環境資訊，fresh Playwright 執行受 quota 限制。本任務沒有重複申請或執行 Playwright，也不宣稱 Playwright 通過。響應式與幾何證據目前來自 component behavior、normalized-coordinate persistence 與 CSS contract tests；待 quota 恢復後仍應補跑真實手機／平板 viewport 的 pointer、keyboard、target overlap 與 horizontal-overflow 檢查。

## 範圍界線

- 沒有加入 random、rarity、currency、daily timestamp、彩帶、排行榜或失去獎勵機制。
- 沒有實作或修改 Task 12 家長專區。

## Fix round 1/5：reviewer findings

### Legacy entitlement reconciliation

- 新增 pure、immutable、referentially idempotent 的 `reconcileRewards(data)`。
- 只從 `getCompletedLessons` 產生的 canonical contiguous lesson prefix、各王國四課完成狀態與已驗證的 game summaries 推導舊 entitlement；沒有歷史證據時不猜 first-independent-move。
- 保留既有 unlocked 順序與 placements reference，缺少的 entitlement 依固定 reward catalog order append。
- `loadAppData` 回傳 reconciled view 與 guarded-save marker，本身維持 read-only；App 與直接掛載的 GameScreen 透過 ref-guarded effect 只保存一次，避免 render write 與 StrictMode effect replay 重複寫入。
- GameScreen 所有 normal persistence 入口會先 reconcile；補帳不加入 live `newRewardIds`，因此不顯示或重播貼紙 feedback。真正首次發生的 terminal/lesson/move 事件仍顯示既有可略過 feedback。
- 新測試覆蓋單課、四課與 kingdom、summary-only 且無 terminal save、mixed order/placements、canonical damaged progress、App/Treehouse 首載、GameScreen direct mount、reload silent/no duplicate。

### Truthful target-size contracts

- `.treehouse-entry`、`.treehouse-zone`、`.sticker-button`、`.collect-button` 與 `.reward-feedback button` 都有 selector-specific `min-width`/`min-height` 48px CSS contract。
- CSS component tests 解析精確 selector block，不再只信任 `data-target-size`。
- Mobile sticker grid 改用 `repeat(auto-fit, minmax(min(56px, 100%), 1fr))`，並驗證 screen horizontal clipping、collection `min-width: 0` 與 zone overflow containment。

### Fix round 驗證

- Focused rewards/storage/App/Treehouse/ForestMap/GameScreen：`5/5` files、`77/77` tests passed。
- Full Vitest：`18/18` files、`296/296` tests passed。
- Production build：`tsc -b && vite build` exit 0。
- `git diff --check`：exit 0。
- Playwright 仍受既有 quota 限制，本輪未申請、未執行，也未宣稱通過。
