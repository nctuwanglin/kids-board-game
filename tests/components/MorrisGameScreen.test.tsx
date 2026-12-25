import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../../src/app/App';
import { GameScreen } from '../../src/features/play/GameScreen';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { loadAppData } from '../../src/core/storage/store';
import { createMorrisState } from '../../src/games/morris/rules';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

it('opens three-piece morris from the map and places a piece in local play', () => {
  render(<App storage={new MemoryStorage()} />);
  fireEvent.click(screen.getByRole('button', { name: /三子花園/ }));
  fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  fireEvent.click(screen.getByRole('button', { name: /三子棋自由對局/ }));
  expect(screen.getByRole('grid', { name: '三子棋棋盤' })).toBeVisible();
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  expect(screen.getByText('藍三角輪到你')).toBeVisible();
});

it('restores placements after reopening and can undo them', () => {
  const storage = new MemoryStorage();
  const props = {gameId: 'morris' as const, mode: 'local-two-player' as const, npcDifficulty: 'practice' as const, storage};
  const view = render(<GameScreen {...props} />);
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  view.unmount();
  render(<GameScreen {...props} />);
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  expect(screen.getByText('藍三角輪到你')).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: '悔棋'}));
  expect(screen.getByText('紅圈輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).not.toHaveAccessibleName(/紅圈/);
});

it('selects a piece, rejects nonadjacent moves, wins by movement and saves a summary', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['morris:local-two-player:free'] = {mode: 'local-two-player', lessonId: null,
    state: createMorrisState(['first', 'first', null, 'second', null, 'first', 'second', 'second', null]), history: []};
  render(<GameScreen gameId="morris" mode="local-two-player" npcDifficulty="practice" data={data} storage={storage} />);
  expect(screen.getByText('沿線移動')).toBeVisible();
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getAllByRole('gridcell')[2]);
  expect(screen.getByText('紅圈輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  fireEvent.click(screen.getAllByRole('gridcell')[5]);
  fireEvent.click(screen.getAllByRole('gridcell')[2]);
  expect(screen.getByText('紅圈獲勝')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[2]).toBeDisabled();
  expect(loadAppData(storage).data.gameSummaries[0]).toMatchObject({gameId: 'morris', result: 'win'});
  fireEvent.click(screen.getByRole('button', {name: '再玩一次'}));
  expect(screen.getByText('先放子')).toBeVisible();
  expect(screen.getAllByRole('gridcell').filter(b => /紅圈|藍三角/.test(b.getAttribute('aria-label') ?? ''))).toHaveLength(0);
});

it('awards the first lesson only after placing and unlocks the movement lesson', () => {
  const storage = new MemoryStorage();
  render(<GameScreen gameId="morris" mode="local-two-player" npcDifficulty="practice" initialLesson="morris-pieces" storage={storage} />);
  expect(loadAppData(storage).data.progress.morris).toBeUndefined();
  fireEvent.click(screen.getAllByRole('gridcell')[4]);
  expect(loadAppData(storage).data.progress.morris.completedLessons).toEqual(['morris-pieces']);
  expect(loadAppData(storage).data.rewards.unlocked).toContain('morris-seed');
});

it('does not let a player move existing pieces while still placing', () => {
  const data = createDefaultAppData();
  data.savedGames['morris:local-two-player:free'] = {mode: 'local-two-player', lessonId: null,
    state: createMorrisState(['first', null, null, null, 'second', null, null, null, null]), history: []};
  render(<GameScreen gameId="morris" mode="local-two-player" npcDifficulty="practice" data={data} storage={new MemoryStorage()} />);
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(screen.getAllByRole('gridcell')[1]);
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  expect(screen.getAllByRole('gridcell')[1]).toHaveAccessibleName(/紅圈/);
});

it('points the line lesson hint at the piece that can complete the line', () => {
  render(<GameScreen gameId="morris" mode="local-two-player" npcDifficulty="practice" initialLesson="morris-line" storage={new MemoryStorage()} />);
  fireEvent.click(screen.getByRole('button', {name: '小兔子提示'}));
  expect(screen.getAllByRole('gridcell')[5]).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('gridcell')[2]).toHaveAccessibleName(/可以走到這裡/);
  expect(screen.getAllByRole("gridcell")[2]).toHaveClass("hint-cell");
});

it('lets the NPC respond to a placement', async () => {
  render(<App storage={new MemoryStorage()} />);
  fireEvent.click(screen.getByRole('button', { name: /三子花園/ }));
  fireEvent.click(screen.getByRole('button', { name: '選關卡／自由對局' }));
  fireEvent.click(screen.getByRole('button', { name: /三子棋自由對局/ }));
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  await waitFor(() => expect(screen.getByText('紅圈輪到你')).toBeVisible());
  expect(screen.getAllByRole('gridcell').filter(b => /藍三角/.test(b.getAttribute('aria-label') ?? ''))).toHaveLength(1);
});
