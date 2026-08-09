import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { GameScreen } from '../../src/features/play/GameScreen';

const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

it('opens mode selection for the Reversi kingdom', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));

  expect(screen.getByRole('button', { name: '單人對森林夥伴' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
});

it('offers three named NPC levels and starts a single-player board', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '單人對森林夥伴' }));

  expect(screen.getByRole('button', { name: /一起練習/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /動動腦/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /小小高手/ })).toBeVisible();

  await user.click(screen.getByRole('button', { name: /一起練習/ }));
  expect(screen.getByRole('heading', { name: '黑白竹谷棋局' })).toBeVisible();
});

it('starts a movement lesson, highlights legal cells, saves and undoes', async () => {
  const storage = new MemoryStorage();
  const user = userEvent.setup();
  const props = {
    mode: 'local-two-player' as const,
    npcDifficulty: 'practice' as const,
    initialLesson: 'reversi-moves-4' as const,
    storage,
  };
  render(<GameScreen {...props} />);

  await user.click(screen.getByRole('button', { name: /白棋/ }));
  const legalCells = screen.getAllByLabelText('可以走到這裡');
  expect(legalCells.length).toBeGreaterThan(0);

  await user.click(legalCells[0]);
  expect(storage.getItem(STORAGE_KEY)).toContain('savedGames');
  const savedData = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(savedData.progress.reversi.completedLessons).toContain('reversi-moves-4');

  await user.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
});

it('keeps the board unchanged and gives polite feedback for an illegal cell', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const { container } = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  const blackCount = screen.getAllByLabelText(/黑棋$/).length;

  await user.click(screen.getByLabelText('第 1 列第 1 格，空格'));

  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(blackCount);
  expect(screen.getByText('這裡還不能放，看看珊瑚色的小果子。')).toBeVisible();
  expect(container.querySelector('.reversi-board')).toHaveClass('shake');
});

it('uses the rabbit hint to reveal a legal destination and records it', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );

  await user.click(screen.getByRole('button', { name: '小兔子提示' }));

  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);
  expect(screen.getByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
  expect(storage.getItem(STORAGE_KEY)).toContain('"hintCount":1');
});

it('pauses the board until the child chooses to continue', async () => {
  const user = userEvent.setup();
  render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  await user.click(screen.getByRole('button', { name: '暫停' }));

  expect(screen.getByRole('dialog', { name: '棋局暫停' })).toBeVisible();
  expect(screen.getByRole('button', { name: '繼續玩' })).toBeVisible();
  expect(screen.getByRole('button', { name: '重新開始' })).toBeVisible();
  expect(screen.getByRole('button', { name: '回森林地圖' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: '繼續玩' }));
  expect(screen.queryByRole('dialog', { name: '棋局暫停' })).not.toBeInTheDocument();
});

it('shows the local player handoff and rotates only when the setting is enabled', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.settings.rotateTwoPlayerBoard = true;
  saveAppData(storage, data);
  const rotatedRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getByText('白棋輪到你')).toBeVisible();
  expect(rotatedRender.container.querySelector('.reversi-board')).toHaveClass('board-rotated');

  rotatedRender.unmount();
  const fixedRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(fixedRender.container.querySelector('.reversi-board')).not.toHaveClass('board-rotated');
});

it('locks input for the NPC reply and single-player undo removes both moves', async () => {
  const user = userEvent.setup();
  render(
    <GameScreen mode="single" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();

  await waitFor(() => {
    expect(screen.getByText('黑棋輪到你')).toBeVisible();
    expect(screen.queryByText('森林夥伴正在想')).not.toBeInTheDocument();
  });

  await user.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(2);
  expect(screen.getAllByLabelText(/白棋$/)).toHaveLength(2);
});

it('restores the last completed local move after reload', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const firstRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const blackCount = screen.getAllByLabelText(/黑棋$/).length;
  const whiteCount = screen.getAllByLabelText(/白棋$/).length;
  firstRender.unmount();

  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(blackCount);
  expect(screen.getAllByLabelText(/白棋$/)).toHaveLength(whiteCount);
  expect(screen.getByText('白棋輪到你')).toBeVisible();
});
