import { expect, test, type Page } from 'playwright/test';

const STORAGE_KEY = 'qiqi-forest:v1';

type Piece = {
  readonly type: 'general' | 'advisor' | 'elephant' | 'horse' | 'rook' | 'cannon' | 'soldier';
  readonly player: 'first' | 'second';
  readonly row: number;
  readonly col: number;
};

const OFFICIAL: readonly Piece[] = [
  ...(['rook', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'rook'] as const)
    .map((type, col) => ({ type, player: 'second' as const, row: 0, col })),
  { type: 'cannon', player: 'second', row: 2, col: 1 },
  { type: 'cannon', player: 'second', row: 2, col: 7 },
  ...[0, 2, 4, 6, 8].map((col) => ({ type: 'soldier' as const, player: 'second' as const, row: 3, col })),
  ...[0, 2, 4, 6, 8].map((col) => ({ type: 'soldier' as const, player: 'first' as const, row: 6, col })),
  { type: 'cannon', player: 'first', row: 7, col: 1 },
  { type: 'cannon', player: 'first', row: 7, col: 7 },
  ...(['rook', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'rook'] as const)
    .map((type, col) => ({ type, player: 'first' as const, row: 9, col })),
];

async function seedXiangqi(
  page: Page,
  pieces: readonly Piece[],
  turn: 'first' | 'second',
): Promise<void> {
  await page.addInitScript(({ key, savedPieces, savedTurn }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      child: { nickname: '', avatar: 'rabbit' },
      settings: {
        npcDifficulty: 'auto', voice: true, sound: true, moveHints: true,
        restReminderMinutes: 15, rotateTwoPlayerBoard: false,
      },
      progress: {
        xiangqi: {
          completedLessons: ['xiangqi-pieces', 'xiangqi-moves', 'xiangqi-mini'],
          hintCount: 0,
        },
      },
      savedGames: {
        'xiangqi:local-two-player:xiangqi-full': {
          mode: 'local-two-player',
          lessonId: 'xiangqi-full',
          state: { version: 1, pieces: savedPieces, turn: savedTurn },
          history: [],
        },
      },
      rewards: { unlocked: [], placements: {} },
    }));
  }, { key: STORAGE_KEY, savedPieces: pieces, savedTurn: turn });
}

async function openXiangqi(page: Page): Promise<void> {
  await page.addInitScript(({ key }) => {
    const existing = localStorage.getItem(key);
    const data = existing ? JSON.parse(existing) : {
      version: 1,
      child: { nickname: '', avatar: 'rabbit' },
      settings: {
        npcDifficulty: 'auto', voice: true, sound: true, moveHints: true,
        restReminderMinutes: 15, rotateTwoPlayerBoard: false,
      },
      progress: {}, savedGames: {}, rewards: { unlocked: [], placements: {} },
    };
    data.progress.xiangqi = {
      completedLessons: ['xiangqi-pieces', 'xiangqi-moves', 'xiangqi-mini'], hintCount: 0,
    };
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: STORAGE_KEY });
  await page.goto('/');
  await page.getByRole('button', { name: /將軍竹林/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: /9×10 完整對局/ }).click();
}

async function expectXiangqiLayout(page: Page, state: string): Promise<void> {
  const report = await page.evaluate(() => {
    const visible = (element: Element): element is HTMLElement => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0
        && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const controls = [...document.querySelectorAll('.game-screen button')].filter(visible);
    const panels = [...document.querySelectorAll([
      '.game-header', '.coach-panel', '.board-panel', '.xiangqi-board',
      '.compact-xiangqi-overview', '.game-tools',
      '.game-over-card', '.handoff-overlay',
    ].join(','))].filter(visible);
    const targets = [...document.querySelectorAll([
      '.xiangqi-board .board-cell', '.game-tools button',
      '.game-over-card button',
    ].join(','))].filter(visible);
    const issues: string[] = [];
    const describe = (element: Element) => {
      const html = element as HTMLElement;
      return html.getAttribute('aria-label') || html.textContent?.trim().slice(0, 28)
        || html.className || element.tagName;
    };
    const rect = (element: Element) => {
      const value = element.getBoundingClientRect();
      return {
        left: value.left,
        right: value.right,
        top: value.top + scrollY,
        bottom: value.bottom + scrollY,
        width: value.width,
        height: value.height,
      };
    };
    const checkBox = (element: Element, kind: string) => {
      const box = rect(element);
      const html = element as HTMLElement;
      if (box.width <= 0 || box.height <= 0) issues.push(`${kind} has no area: ${describe(element)}`);
      if (box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5) {
        issues.push(`${kind} leaves viewport width: ${describe(element)}`);
      }
      const widthBoundary = Math.max(html.clientWidth, box.width);
      const heightBoundary = Math.max(html.clientHeight, box.height);
      if (html.scrollWidth > widthBoundary + 1 || html.scrollHeight > heightBoundary + 1) {
        issues.push(`${kind} clips content (${html.clientWidth}×${html.clientHeight} / ${html.scrollWidth}×${html.scrollHeight}): ${describe(element)}`);
      }
    };
    controls.forEach((element) => checkBox(element, 'control'));
    panels.forEach((element) => checkBox(element, 'panel'));
    targets.forEach((element) => {
      const box = rect(element);
      if (box.width < 48 || box.height < 48) {
        issues.push(`target below 48px (${box.width}×${box.height}): ${describe(element)}`);
      }
    });
    const overlapping = (first: Element, second: Element) => {
      const a = rect(first);
      const b = rect(second);
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
        && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    };
    for (let first = 0; first < controls.length; first += 1) {
      for (let second = first + 1; second < controls.length; second += 1) {
        if (overlapping(controls[first], controls[second])) {
          issues.push(`controls overlap: ${describe(controls[first])} / ${describe(controls[second])}`);
        }
      }
    }
    for (let first = 0; first < panels.length; first += 1) {
      for (let second = first + 1; second < panels.length; second += 1) {
        const a = panels[first];
        const b = panels[second];
        const overlay = a.matches('.handoff-overlay') || b.matches('.handoff-overlay');
        if (!overlay && !a.contains(b) && !b.contains(a) && overlapping(a, b)) {
          issues.push(`panels overlap: ${describe(a)} / ${describe(b)}`);
        }
      }
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      issues.push(`document overflows horizontally: ${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`);
    }
    return { issues, controls: controls.length, panels: panels.length };
  });

  expect(report.controls, `${state}: visible controls`).toBeGreaterThan(0);
  expect(report.panels, `${state}: visible panels`).toBeGreaterThanOrEqual(3);
  expect(report.issues, `${state}: ${report.issues.join('\n')}`).toEqual([]);
}

test('437px phone compact supports red selection and handoff with intact controls', async ({ page }) => {
  await page.setViewportSize({ width: 437, height: 900 });
  await openXiangqi(page);
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect(page.getByRole('group', { name: '象棋棋盤總覽' })).toBeVisible();
  const points = page.locator('.compact-xiangqi-overview-cell');
  await expect(page.locator('.compact-xiangqi-overview-cell.is-red')).toHaveCount(16);
  await expectXiangqiLayout(page, 'compact red turn');

  await points.nth(9 * 9 + 1).click();
  await expect(page.locator('.compact-xiangqi-overview-cell.is-legal')).toHaveCount(2);
  await expectXiangqiLayout(page, 'compact selected piece');
  await points.nth(7 * 9 + 2).click();
  await expect(page.getByText('換你囉')).toBeVisible();
  await expectXiangqiLayout(page, 'compact handoff');
});

for (const viewport of [
  { width: 438, height: 1000 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} uses 90 direct non-overlapping 48px points`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openXiangqi(page);
    const board = page.getByRole('grid', { name: '象棋楚河漢界棋盤' });
    await expect(board).toBeVisible();
    await expect(board.getByRole('gridcell')).toHaveCount(90);
    const riverBoundary = board.locator('.xiangqi-river-boundary');
    await expect(riverBoundary).toHaveCount(9);
    const riverGeometry = await riverBoundary.evaluateAll((cells) => cells.map((cell) => {
      const box = cell.getBoundingClientRect();
      return { left: box.left, right: box.right, bottom: box.bottom, width: box.width };
    }));
    expect(new Set(riverGeometry.map(({ bottom }) => bottom)).size).toBe(1);
    expect(riverGeometry.every(({ width }) => width === 48)).toBe(true);
    expect(riverGeometry[0].left).toBeLessThan(riverGeometry[8].right);
    await expectXiangqiLayout(page, `direct ${viewport.width}×${viewport.height}`);
  });
}

test('437px compact black turn lets black move on the board', async ({ page }) => {
  await page.setViewportSize({ width: 437, height: 900 });
  await seedXiangqi(page, OFFICIAL, 'second');
  await openXiangqi(page);
  await page.locator('.compact-xiangqi-overview-cell').nth(1).click();
  await expect(page.locator('.compact-xiangqi-overview-cell.is-legal')).toHaveCount(2);
  await expectXiangqiLayout(page, 'compact black turn');
});

test('437px compact check cue keeps only legal evasion controls intact', async ({ page }) => {
  await page.setViewportSize({ width: 437, height: 900 });
  await seedXiangqi(page, [
    { type: 'general', player: 'second', row: 0, col: 3 },
    { type: 'rook', player: 'second', row: 5, col: 4 },
    { type: 'rook', player: 'first', row: 8, col: 0 },
    { type: 'general', player: 'first', row: 9, col: 4 },
  ], 'first');
  await openXiangqi(page);
  await expect(page.getByText(/帥被將軍了/)).toBeVisible();
  await expect(page.locator('.compact-xiangqi-overview-cell.is-check')).toHaveCount(1);
  await expectXiangqiLayout(page, 'compact check');
});

test('437px compact terminal state keeps overview and replay card intact', async ({ page }) => {
  await page.setViewportSize({ width: 437, height: 900 });
  await seedXiangqi(page, [
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'rook', player: 'first', row: 1, col: 4 },
    { type: 'soldier', player: 'first', row: 1, col: 3 },
    { type: 'soldier', player: 'first', row: 1, col: 5 },
    { type: 'general', player: 'first', row: 9, col: 4 },
  ], 'second');
  await openXiangqi(page);
  await expect(page.getByRole('status', { name: '棋局結束' })).toContainText('紅方獲勝');
  await expect(page.getByRole('group', { name: '象棋棋盤總覽' })).toBeVisible();
  await expectXiangqiLayout(page, 'compact terminal');
});
