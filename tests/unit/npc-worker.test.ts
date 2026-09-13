import { computeNpcResponse } from '../../src/core/npc/engine';
import { startNpcRequest, type NpcWorkerPort } from '../../src/core/npc/client';
import { gameAdapterFor } from '../../src/features/play/gameAdapters';
import type { GameId } from '../../src/core/game/types';
import * as search from '../../src/core/npc/search';

for (const gameId of ['xiangqi', 'chess', 'checkers', 'jungle', 'reversi', 'grape', 'morris'] as GameId[]) {
  it.each(['practice', 'thinking', 'expert'] as const)(`${gameId} worker restores state and forwards %s to the unchanged search`, difficulty => {
    const {rules} = gameAdapterFor(gameId);
    const state = rules.initialState();
    const searched = vi.spyOn(search, 'findNpcMove');
    const response = computeNpcResponse({requestId: 1, gameId, state: rules.serialize(state), difficulty});
    expect(searched).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.objectContaining({difficulty}));
    searched.mockRestore();
    expect(response.requestId).toBe(1);
    expect('error' in response).toBe(false);
    if ('move' in response) {
      expect(rules.legalMoves(state).some(move => rules.isSameMove(move, response.move))).toBe(true);
    }
  });
}

it.each([null, {}, {requestId: 1, gameId: 'invalid', state: {}, difficulty: 'practice'},
  {requestId: 1, gameId: 'morris', state: {}, difficulty: 'practice'}])('returns an error for malformed worker input %j', input => {
  expect(computeNpcResponse(input)).toHaveProperty('error');
});

class ControlledWorker implements NpcWorkerPort {
  onmessage: NpcWorkerPort['onmessage'] = null;
  onerror: NpcWorkerPort['onerror'] = null;
  onmessageerror: NpcWorkerPort['onmessageerror'] = null;
  request: unknown;
  stopped = false;
  postMessage(input: unknown) { this.request = input; }
  terminate() { this.stopped = true; }
  reply(extra: object) { this.onmessage?.({data: {...this.request as object, ...extra}} as MessageEvent); }
}
const input = {gameId: 'morris' as const, state: {}, difficulty: 'practice' as const};

describe('worker transport ownership', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('resolves a matching reply once and terminates its worker', async () => {
    const worker = new ControlledWorker();
    const task = startNpcRequest(input, () => worker);
    const callback = worker.onmessage!;
    worker.reply({move: {to: 4}});
    callback({data: {...worker.request as object, move: {to: 8}}} as MessageEvent);
    await expect(task.result).resolves.toEqual({to: 4});
    expect(worker.stopped).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('ignores another request ID, then rejects a timeout and frees its worker', async () => {
    const worker = new ControlledWorker();
    const task = startNpcRequest(input, () => worker);
    const rejected = expect(task.result).rejects.toThrow(/逾時/);
    worker.reply({requestId: -100, move: {to: 4}});
    vi.advanceTimersByTime(5_000);
    await rejected;
    expect(worker.stopped).toBe(true);
  });
  it('cancels without accepting an already queued response', async () => {
    const worker = new ControlledWorker();
    const task = startNpcRequest(input, () => worker);
    const callback = worker.onmessage!;
    const rejected = expect(task.result).rejects.toMatchObject({name: 'AbortError'});
    task.cancel();
    callback({data: {...worker.request as object, move: {to: 4}}} as MessageEvent);
    await rejected;
    expect(worker.stopped).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each(['onerror', 'onmessageerror'] as const)('rejects %s and frees resources', async event => {
    const worker = new ControlledWorker();
    const task = startNpcRequest(input, () => worker);
    worker[event]?.({} as never);
    await expect(task.result).rejects.toThrow();
    expect(worker.stopped).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('rejects malformed matching messages instead of applying an empty move', async () => {
    const worker = new ControlledWorker();
    const task = startNpcRequest(input, () => worker);
    worker.reply({});
    await expect(task.result).rejects.toThrow();
    expect(worker.stopped).toBe(true);
  });
  it('handles synchronous construction and clone errors', async () => {
    await expect(startNpcRequest(input, () => { throw new Error('unsupported'); }).result).rejects.toThrow('unsupported');
    const worker = new ControlledWorker();
    worker.postMessage = () => { throw new Error('clone'); };
    await expect(startNpcRequest(input, () => worker).result).rejects.toThrow('clone');
    expect(worker.stopped).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
