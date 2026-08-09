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
