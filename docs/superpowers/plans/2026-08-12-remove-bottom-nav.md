# 棋棋森林移除底部導覽列 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 移除森林地圖重複的底部導覽列，保留上方樹屋與家長入口，完成全套驗收後更新同一個公開網址。

**Architecture:** 這是 ForestMap 的單一呈現層變更，不改動 App 的畫面狀態或回呼介面。元件測試鎖定底部導覽不存在且兩個上方入口仍可操作；CSS 只移除底部列規則並把首頁底部空間改為安全區留白。部署沿用 `.openai/hosting.json` 既有 `project_id`，儲存並發布新的 Sites 版本。

**Tech Stack:** React 19、TypeScript、CSS、Vitest、Testing Library、Playwright、Vite PWA、OpenAI Sites

## Global Constraints

- 不建立替代底部選單，也不保留「地圖／寶物／家長設定」按鈕。
- 保留「我的樹屋」、「家長專區」及所有子頁面的「回森林地圖」流程。
- 不改動棋類規則、NPC、雙人模式、存檔、家長鎖、獎勵、語音或離線功能。
- 所有可見幼兒操作按鈕維持至少 48×48，且 390×844、768×1024、1024×768 無水平溢出。
- 只在完整測試通過後更新現有公開網站；部署失敗時不得取代現有線上版本。

---

### Task 1: 移除森林地圖底部導覽並收合版面

**Files:**
- Modify: `tests/components/ForestMap.test.tsx`
- Modify: `src/features/map/ForestMap.tsx`
- Modify: `src/app/app.css`
- Modify: `tests/e2e/responsive.spec.ts`

**Interfaces:**
- Consumes: `ForestMapProps.onOpenTreehouse` 與 `ForestMapProps.onOpenParentArea`。
- Produces: 不含 `nav[aria-label="主要導覽"]` 的森林地圖；既有上方入口回呼保持不變。

- [ ] **Step 1: 寫下會失敗的元件測試**

在 `tests/components/ForestMap.test.tsx` 新增：

```tsx
it('uses only the top treehouse and parent entries without a duplicate bottom navigation', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.queryByRole('navigation', { name: '主要導覽' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /我的樹屋/ })).toBeVisible();
  expect(screen.getByRole('button', { name: '家長專區' })).toBeVisible();
  expect(screen.queryByRole('button', { name: '寶物' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '家長設定' })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: 執行測試並確認 RED**

Run: `npm test -- --run tests/components/ForestMap.test.tsx`

Expected: FAIL，因為目前仍找到 `主要導覽`、`寶物` 或 `家長設定`。

- [ ] **Step 3: 做最小元件與樣式修改**

從 `src/features/map/ForestMap.tsx` 刪除：

```tsx
<nav className="bottom-nav" aria-label="主要導覽">
  <button type="button">地圖</button>
  <button type="button" onClick={onOpenTreehouse}>寶物</button>
  <button type="button" onClick={onOpenParentArea}>家長設定</button>
</nav>
```

從 `src/app/app.css` 刪除 `.bottom-nav`、`.bottom-nav button` 與 `.bottom-nav button:first-child` 規則，並將首頁改成只保留手機安全區：

```css
.forest-map {
  min-height: 100dvh;
  padding: 24px 16px max(24px, env(safe-area-inset-bottom));
  background: linear-gradient(180deg, #bfe9ff 0%, var(--forest-mist) 35%);
}
```

- [ ] **Step 4: 加強真實瀏覽器首頁驗收**

在 `tests/e2e/responsive.spec.ts` 的 `page.goto('/')` 後新增：

```ts
await expect(page.getByRole('navigation', { name: '主要導覽' })).toHaveCount(0);
await expect(page.getByRole('button', { name: /我的樹屋/ })).toBeVisible();
await expect(page.getByRole('button', { name: '家長專區' })).toBeVisible();
```

既有 `expectResponsiveState(page, 'forest map')` 繼續驗證三種 viewport、48×48 與無水平溢出。

- [ ] **Step 5: 執行 focused GREEN**

Run: `npm test -- --run tests/components/ForestMap.test.tsx tests/components/Treehouse.test.tsx tests/components/ParentArea.test.tsx`

Expected: PASS；上方兩入口與對應返回流程保持正常。

- [ ] **Step 6: 執行完整驗證**

Run: `npm test -- --run`

Expected: 全部 Vitest PASS。

Run: `npm run test:e2e`

Expected: 正式建置及 30 項 Chromium 驗收全部 PASS，包含三種 viewport。

- [ ] **Step 7: 提交介面變更**

```bash
git add src/features/map/ForestMap.tsx src/app/app.css tests/components/ForestMap.test.tsx tests/e2e/responsive.spec.ts
git commit -m "refactor: simplify forest map navigation"
```

---

### Task 2: 更新現有公開網站

**Files:**
- Reuse: `.openai/hosting.json`
- Reuse: `dist/`

**Interfaces:**
- Consumes: Task 1 已通過驗證的 Git HEAD 與 Sites `project_id`。
- Produces: 原公開網址 `https://qiqi-forest-game.nctuwanglin.chatgpt.site` 的新正式版本。

- [ ] **Step 1: 確認發布輸入**

Run: `git status --short && git rev-parse HEAD && npm run build`

Expected: 工作目錄沒有未提交檔案，build PASS，`dist/server/index.js` 與 `dist/.openai/hosting.json` 存在。

- [ ] **Step 2: 上傳精確來源並封裝版本**

依 Sites hosting 流程取得短期寫入憑證，將目前 HEAD 推送至既有網站來源分支，再執行：

```bash
/Users/wanglin/.codex/plugins/cache/openai-bundled/sites/0.1.33/scripts/package-site.sh \
  /Users/wanglin/kids-board-game/.worktrees/qiqi-forest-prototype \
  /private/tmp/qiqi-forest-remove-bottom-nav.tar.gz
```

Expected: 封裝檔包含 `dist/server/index.js` 與 `dist/.openai/hosting.json`。

- [ ] **Step 3: 儲存並發布既有 Sites 專案的新版本**

使用 `.openai/hosting.json` 的既有 `project_id`、目前 HEAD SHA 與上一步封裝檔呼叫 Sites 儲存版本；維持既有 public access，部署該版本並輪詢直到 `succeeded`。

Expected: 返回的 production URL 仍為 `https://qiqi-forest-game.nctuwanglin.chatgpt.site`。

- [ ] **Step 4: 開啟並交付網址**

在 Codex 內開啟正式網址，向使用者回報底部導覽已移除、原網址已更新，以及完整 Vitest／Chromium 驗收結果。
