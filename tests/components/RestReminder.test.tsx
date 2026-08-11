import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { GameScreen } from '../../src/features/play/GameScreen';

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

function enabledSettings() {
  return createDefaultAppData().settings;
}

function game(settings = enabledSettings()) {
  return (
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      settings={settings}
    />
  );
}

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.dispatchEvent(new Event('resize'));
}

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility('visible');
});

afterEach(() => {
  vi.useRealTimers();
  setVisibility('visible');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

it('does not count non-playable narrow Jungle time and starts at the 336px boundary', () => {
  setWidth(335);
  render(
    <GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" />,
  );

  expect(screen.getByRole('status', { name: '需要較寬的畫面' })).toBeVisible();
  act(() => { vi.advanceTimersByTime(1_800_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  act(() => { setWidth(336); });
  act(() => { vi.advanceTimersByTime(899_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('still counts compact playable games at 335px', () => {
  setWidth(335);
  render(game());

  act(() => { vi.advanceTimersByTime(900_000); });

  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('does not count the noninteractive local handoff overlay', () => {
  render(game());
  act(() => { vi.advanceTimersByTime(899_000); });

  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(screen.getByText('換你囉')).toBeVisible();
  act(() => { vi.advanceTimersByTime(2_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  act(() => { vi.advanceTimersByTime(999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('appears at exactly 900000ms of active foreground play, never at 899999ms', () => {
  render(game());

  act(() => { vi.advanceTimersByTime(899_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('does not count hidden time and continues with the remaining foreground time', () => {
  render(game());
  act(() => { vi.advanceTimersByTime(400_000); });

  act(() => { setVisibility('hidden'); });
  act(() => { vi.advanceTimersByTime(900_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  act(() => { setVisibility('visible'); });
  act(() => { vi.advanceTimersByTime(499_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('does not count paused time and resumes from the remaining active time', () => {
  render(game());
  act(() => { vi.advanceTimersByTime(500_000); });

  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  act(() => { vi.advanceTimersByTime(900_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '繼續玩' }));
  act(() => { vi.advanceTimersByTime(399_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('resets after continuing for one more game', () => {
  render(game());
  act(() => { vi.advanceTimersByTime(900_000); });

  const reminder = screen.getByRole('dialog', { name: '休息提醒' });
  expect(reminder).toHaveTextContent('🐰');
  fireEvent.click(screen.getByRole('button', { name: '再玩一小局' }));
  act(() => { vi.advanceTimersByTime(899_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('resets into a paused rest state and can resume when ready', () => {
  render(game());
  act(() => { vi.advanceTimersByTime(900_000); });

  fireEvent.click(screen.getByRole('button', { name: '休息一下' }));
  expect(screen.getByRole('dialog', { name: '棋局暫停' })).toBeVisible();
  act(() => { vi.advanceTimersByTime(900_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '繼續玩' }));
  act(() => { vi.advanceTimersByTime(900_000); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('stays off at setting 0 and resets immediately when the setting is disabled', () => {
  const on = enabledSettings();
  const off = { ...on, restReminderMinutes: 0 as const };
  const view = render(game(on));
  act(() => { vi.advanceTimersByTime(899_999); });

  view.rerender(game(off));
  act(() => { vi.advanceTimersByTime(1_000_000); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();

  view.rerender(game(on));
  act(() => { vi.advanceTimersByTime(899_999); });
  expect(screen.queryByRole('dialog', { name: '休息提醒' })).not.toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1); });
  expect(screen.getByRole('dialog', { name: '休息提醒' })).toBeVisible();
});

it('keeps one timer in StrictMode and removes it on unmount', () => {
  const view = render(<StrictMode>{game()}</StrictMode>);

  act(() => { vi.advanceTimersByTime(900_000); });
  expect(screen.getAllByRole('dialog', { name: '休息提醒' })).toHaveLength(1);

  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
