import { act, fireEvent, render, screen } from '@testing-library/react';
import { GameScreen } from '../../src/features/play/GameScreen';
import { gameAdapterFor } from '../../src/features/play/gameAdapters';
import { computeNpcResponse, type NpcRequest } from '../../src/core/npc/engine';
import { chessRules, chessState } from '../../src/games/chess/rules';
import type { GameId } from '../../src/core/game/types';
import { createDefaultAppData } from '../../src/core/storage/schema';

class DelayedWorker {
  static instances: DelayedWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  request!: NpcRequest;
  stopped = false;
  constructor() { DelayedWorker.instances.push(this); }
  postMessage(request: NpcRequest) { this.request = request; }
  terminate() { this.stopped = true; }
  answer(move?: unknown) {
    this.onmessage?.({data: move === undefined ? computeNpcResponse(this.request)
      : {requestId: this.request.requestId, move}} as MessageEvent);
  }
}
const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
const hintButton = () => screen.getByRole('button', { name: '小兔子提示' });
const hinted = () => [...document.querySelectorAll('.hint-cell')].map((cell) => cell.getAttribute('aria-label') ?? '');

function openSaved(gameId: GameId, state: unknown) {
  const data = createDefaultAppData();
  data.savedGames[`${gameId}:local-two-player:free`] = {
    mode: 'local-two-player', lessonId: null, state, history: [],
  };
  render(<GameScreen gameId={gameId} mode="local-two-player" npcDifficulty="practice" data={data} storage={storage} />);
}
beforeEach(() => { DelayedWorker.instances = []; vi.stubGlobal('Worker', DelayedWorker); });
afterEach(() => { vi.unstubAllGlobals(); });

it('points at the piece and square of a good move instead of the first legal move', async () => {
  // The rook can take an undefended queen; the first legal move is a pawn step.
  openSaved('chess', chessRules.serialize(chessState('7k/8/8/3q4/8/8/P7/K2R4 w - - 0 1')));
  fireEvent.click(hintButton());
  expect(screen.getByText('小兔子正在幫你想一步好棋…')).toBeVisible();
  expect(hinted()).toEqual([]);
  await act(async () => { DelayedWorker.instances[0].answer(); });
  expect(hinted()).toHaveLength(2);
  expect(hinted().join()).toMatch(/d5/);
  expect(hinted().join()).toMatch(/d1/);
});

it('drops a hint that arrives after the child has already chosen a piece', async () => {
  openSaved('chess', chessRules.serialize(chessState('7k/8/8/3q4/8/8/P7/K2R4 w - - 0 1')));
  fireEvent.click(hintButton());
  const worker = DelayedWorker.instances[0];
  const queued = worker.onmessage!;
  fireEvent.click(screen.getByLabelText(/^a2，/));
  await act(async () => { queued({data: computeNpcResponse(worker.request)} as MessageEvent); });
  expect(worker.stopped).toBe(true);
  expect(hinted()).toEqual([]);
  expect(screen.queryByText('小兔子正在幫你想一步好棋…')).not.toBeInTheDocument();
});

it('still points at a legal move when the search fails', async () => {
  openSaved('chess', chessRules.serialize(chessState('7k/8/8/3q4/8/8/P7/K2R4 w - - 0 1')));
  fireEvent.click(hintButton());
  await act(async () => { DelayedWorker.instances[0].onerror?.({} as ErrorEvent); });
  expect(hinted().length).toBeGreaterThan(0);
});

it('leaves the opponent the last grape', async () => {
  openSaved('grape', { remaining: [0, 1, 3], turn: 'first' });
  fireEvent.click(hintButton());
  await act(async () => { DelayedWorker.instances[0].answer(); });
  expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(2);
});

it.each(['reversi', 'jungle', 'checkers', 'chess', 'xiangqi', 'morris'] as const)(
  'maps every legal %s move back to the same squares', (gameId) => {
    const adapter = gameAdapterFor(gameId);
    const state = adapter.rules.initialState();
    for (const move of adapter.rules.legalMoves(state)) {
      const { from, to } = adapter.movePositions!(move)!;
      const again = adapter.moveAt(state, from ?? null, to);
      expect(again && adapter.rules.isSameMove(again, move)).toBe(true);
    }
  },
);
