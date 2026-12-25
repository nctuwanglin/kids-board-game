import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GameScreen } from '../../src/features/play/GameScreen';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { grapeRules } from '../../src/games/grape/rules';
import { GrapeBoard } from '../../src/features/play/GrapeBoard';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}
const grape = (row: number, col: number) => screen.getByRole('button', { name: `第 ${row} 排第 ${col} 顆葡萄` });

it('opens grape chess from the forest through two-player and free play', () => {
  render(<App storage={new MemoryStorage()} />);
  fireEvent.click(screen.getByRole('button', { name: /葡萄小園/ }));
  expect(screen.getByRole('heading', { name: '葡萄棋要怎麼玩？' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  fireEvent.click(screen.getByRole('button', { name: /15 顆葡萄自由對局/ }));
  expect(screen.getByRole('group', { name: '葡萄棋棋盤' })).toBeVisible();
});

it('requires confirmation, rejects gaps, and persists the completed turn across reopening', () => {
  const storage = new MemoryStorage();
  const view = render(<GameScreen gameId="grape" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  fireEvent.click(grape(1, 1));
  fireEvent.click(grape(1, 3));
  expect(screen.getByRole('button', { name: /摘下葡萄/ })).toBeDisabled();
  fireEvent.click(grape(1, 2));
  expect(screen.getByText(/還有/)).toHaveTextContent('15');
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  expect(screen.getByText(/還有/)).toHaveTextContent('12');
  view.unmount();
  render(<GameScreen gameId="grape" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  expect(screen.getByText(/還有/)).toHaveTextContent('12');
  expect(screen.getByText('二號小棋手輪到你')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getByText(/還有/)).toHaveTextContent('15');
});

it('lets the NPC take a legal turn after the child confirms', async () => {
  render(<GameScreen gameId="grape" mode="single" npcDifficulty="practice" storage={new MemoryStorage()} />);
  fireEvent.click(grape(1, 1));
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  expect(grape(1, 2)).toBeDisabled();
  await waitFor(() => expect(screen.getByText('一號小棋手輪到你')).toBeVisible());
  const remaining = within(screen.getByRole('group', { name: '葡萄棋棋盤' })).getAllByRole('button').filter(b => !(b as HTMLButtonElement).disabled);
  expect(remaining.length).toBeLessThan(14);
  expect(remaining.length).toBeGreaterThanOrEqual(11);
});

it('marks the last-grape taker as loser and supports restart', () => {
  const data = createDefaultAppData();
  data.savedGames['grape:local-two-player:free'] = {
    mode: 'local-two-player', lessonId: null, state: { remaining: [0], turn: 'first' }, history: [],
  };
  render(<GameScreen gameId="grape" mode="local-two-player" npcDifficulty="practice" data={data} storage={new MemoryStorage()} />);
  fireEvent.click(grape(1, 1));
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  expect(screen.getByText('二號小棋手獲勝')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '再玩一次' }));
  expect(screen.getByText(/還有/)).toHaveTextContent('15');
});

it('awards the first grape lesson only after a confirmed one-grape move', () => {
  const onDataChange = vi.fn();
  render(<GameScreen gameId="grape" mode="local-two-player" npcDifficulty="practice" initialLesson="grape-pieces" storage={new MemoryStorage()} onDataChange={onDataChange} />);
  fireEvent.click(grape(1, 1));
  expect(onDataChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  expect(onDataChange.mock.lastCall?.[0].progress.grape.completedLessons).toEqual(['grape-pieces']);
  expect(onDataChange.mock.lastCall?.[0].rewards.unlocked).toContain('grape-first');
});

it('selects a hint only when asked, and disabled boards cannot submit moves', async () => {
  const onMove = vi.fn();
  const props = { state: grapeRules.initialState(), disabled: false, rotated: false, hintCount: 0, onMove };
  const view = render(<GrapeBoard {...props} />);
  await act(async () => view.rerender(<GrapeBoard {...props} hintCount={1} />));
  expect(screen.getByRole('button', { name: /摘下葡萄/ })).toBeEnabled();
  view.rerender(<GrapeBoard {...props} hintCount={1} disabled />);
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  expect(onMove).not.toHaveBeenCalled();
});

it('encourages the child instead of celebrating when the forest partner wins', () => {
  const data = createDefaultAppData();
  data.savedGames['grape:single:free'] = {
    mode: 'single', lessonId: null, state: { remaining: [0], turn: 'first' }, history: [],
  };
  render(<GameScreen gameId="grape" mode="single" npcDifficulty="practice" data={data} storage={new MemoryStorage()} />);
  fireEvent.click(grape(1, 1));
  fireEvent.click(screen.getByRole('button', { name: /摘下葡萄/ }));
  const card = screen.getByRole('status', { name: '棋局結束' });
  expect(card).toHaveTextContent('這局森林夥伴贏了，你下得很認真！');
  expect(within(card).queryByRole('img', { name: '勝利獎盃' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '再挑戰一次' }));
  expect(screen.getByText(/還有/)).toHaveTextContent('15');
});
