import { expect, test, type Page } from 'playwright/test';

const STORAGE_KEY = 'qiqi-forest:v1';

interface SeedOptions {
  readonly fen: string;
  readonly pendingPromotion?: { readonly from: string; readonly to: string };
}

async function seedChess(page: Page, options: SeedOptions): Promise<void> {
  await page.addInitScript(({ key, fen, pendingPromotion }) => {
    const entry = {
      mode: 'local-two-player',
      lessonId: 'chess-full',
      state: { version: 1, initialFen: fen, fen, moves: [] },
      history: [],
      ...(pendingPromotion ? { pendingPromotion } : {}),
    };
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      child: { nickname: '', avatar: 'rabbit' },
      settings: {
        npcDifficulty: 'auto', voice: true, sound: true, moveHints: true,
        restReminderMinutes: 15, rotateTwoPlayerBoard: false,
      },
      progress: {
        chess: {
          completedLessons: ['chess-pieces', 'chess-moves', 'chess-mini'],
          hintCount: 0,
        },
      },
      savedGames: { 'chess:local-two-player:chess-full': entry },
      rewards: { unlocked: [], placements: {} },
    }));
  }, { key: STORAGE_KEY, ...options });
}

async function openChess(page: Page): Promise<void> {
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
    data.progress.chess = {
      completedLessons: ['chess-pieces', 'chess-moves', 'chess-mini'], hintCount: 0,
    };
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: STORAGE_KEY });
  await page.goto('/');
  await page.getByRole('button', { name: /城堡山谷/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: /8×8 完整對局/ }).click();
}

async function expectChessLayout(page: Page, state: string): Promise<void> {
  const modal = page.locator('[role="dialog"][aria-modal="true"]');
  const controls = await modal.count() > 0
    ? modal.locator('button:visible')
    : page.locator('.game-screen button:visible');
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  for (let index = 0; index < await controls.count(); index += 1) {
    const control = controls.nth(index);
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    expect(box, `${state}: control ${index + 1} has a rectangle`).not.toBeNull();
    expect(box!.x, `${state}: control ${index + 1} left viewport bound`).toBeGreaterThanOrEqual(-0.5);
    expect(box!.x + box!.width, `${state}: control ${index + 1} right viewport bound`)
      .toBeLessThanOrEqual(viewport!.width + 0.5);
    expect(box!.y, `${state}: control ${index + 1} top viewport bound`).toBeGreaterThanOrEqual(-0.5);
    expect(box!.y + box!.height, `${state}: control ${index + 1} bottom viewport bound`)
      .toBeLessThanOrEqual(viewport!.height + 0.5);
  }

  const report = await page.evaluate(() => {
    const visible = (element: Element): element is HTMLElement => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0
        && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const modalElement = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    const controlRoot = modalElement ?? document.querySelector<HTMLElement>('.game-screen');
    const controlsToCheck = [...(controlRoot?.querySelectorAll('button') ?? [])].filter(visible);
    const panels = [...document.querySelectorAll([
      '.game-header', '.coach-panel', '.board-panel', '.chess-board',
      '.compact-chess-overview', '.compact-chess-controls', '.game-tools',
      '.promotion-card', '.game-over-card', '.handoff-overlay',
    ].join(','))].filter(visible);
    const targets = [...document.querySelectorAll([
      '.chess-board .board-cell', '.compact-chess-target', '.game-tools button',
      '.promotion-choices button', '.game-over-card button',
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
    controlsToCheck.forEach((element) => checkBox(element, 'control'));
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
    for (let first = 0; first < controlsToCheck.length; first += 1) {
      for (let second = first + 1; second < controlsToCheck.length; second += 1) {
        if (overlapping(controlsToCheck[first], controlsToCheck[second])) {
          issues.push(`controls overlap: ${describe(controlsToCheck[first])} / ${describe(controlsToCheck[second])}`);
        }
      }
    }
    for (let first = 0; first < panels.length; first += 1) {
      for (let second = first + 1; second < panels.length; second += 1) {
        const a = panels[first];
        const b = panels[second];
        const intentionalOverlay = a.matches('.promotion-card,.handoff-overlay')
          || b.matches('.promotion-card,.handoff-overlay');
        if (!intentionalOverlay && !a.contains(b) && !b.contains(a) && overlapping(a, b)) {
          issues.push(`panels overlap: ${describe(a)} / ${describe(b)}`);
        }
      }
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      issues.push(`document overflows horizontally: ${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`);
    }
    return { issues, controlCount: controlsToCheck.length, panelCount: panels.length };
  });

  expect(report.controlCount, `${state}: visible interactive controls`).toBeGreaterThan(0);
  expect(report.panelCount, `${state}: major panels`).toBeGreaterThanOrEqual(3);
  expect(report.issues, `${state}: ${report.issues.join('\n')}`).toEqual([]);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} keeps the complete chess layout intact`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openChess(page);
    await expect(page.getByRole('grid', { name: '西洋棋城堡棋盤' })).toBeVisible();
    await expect(page.getByRole('gridcell')).toHaveCount(64);
    await expectChessLayout(page, `complete board ${viewport.width}×${viewport.height}`);
  });
}

test('375px compact white turn and handoff keep every control and panel intact', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openChess(page);
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect(page.getByRole('group', { name: '西洋棋棋盤總覽' })).toBeVisible();
  const pieces = page.getByRole('button', { name: /選擇白方.*棋/ });
  await expect(pieces).toHaveCount(16);
  await expectChessLayout(page, 'compact white turn');

  await pieces.filter({ hasText: '♙' }).first().click();
  await expect(page.getByRole('button', { name: /移動到.*格/ }).first()).toBeVisible();
  await expectChessLayout(page, 'compact selected piece');
  await page.getByRole('button', { name: /移動到.*格/ }).first().click();
  await expect(page.getByText('換你囉')).toBeVisible();
  await expectChessLayout(page, 'compact handoff');
});

test('375px compact black turn keeps all sixteen black controls intact', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedChess(page, {
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  });
  await openChess(page);
  await expect(page.getByRole('button', { name: /選擇黑方.*棋/ })).toHaveCount(16);
  await expectChessLayout(page, 'compact black turn');
});

test('375px promotion dialog and underlying overview stay within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedChess(page, {
    fen: '8/P7/8/8/8/8/8/k6K w - - 0 1',
    pendingPromotion: { from: 'a7', to: 'a8' },
  });
  await openChess(page);
  await expect(page.getByRole('group', { name: '西洋棋棋盤總覽' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: '選擇升變棋子' })).toBeVisible();
  await expect(page.locator('.promotion-choices button')).toHaveCount(4);
  await expectChessLayout(page, 'compact promotion');
});

test('375px terminal state keeps compact overview, controls, tools, and result card intact', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedChess(page, { fen: '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1' });
  await openChess(page);
  await expect(page.getByRole('group', { name: '西洋棋棋盤總覽' })).toBeVisible();
  await expect(page.getByRole('status', { name: '棋局結束' })).toBeVisible();
  await expectChessLayout(page, 'compact terminal');
});
