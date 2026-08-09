import { findNpcMove } from '../../src/core/npc/search';
import { getGameRules } from '../../src/core/game/registry';
import { LESSONS } from '../../src/features/lessons/catalog';
import { evaluateXiangqi } from '../../src/games/xiangqi/evaluate';
import {
  createXiangqiState,
  xiangqiInCheck,
  xiangqiPieceAt,
  xiangqiRules,
  type XiangqiMove,
  type XiangqiPieceType,
  type XiangqiPlacement,
  type XiangqiState,
} from '../../src/games/xiangqi/rules';

const generals: readonly XiangqiPlacement[] = [
  { type: 'general', player: 'second', row: 0, col: 3 },
  { type: 'general', player: 'first', row: 9, col: 4 },
];
const centeredGenerals: readonly XiangqiPlacement[] = [
  { type: 'general', player: 'second', row: 0, col: 4 },
  { type: 'general', player: 'first', row: 9, col: 4 },
];

function state(
  placements: readonly XiangqiPlacement[],
  turn: 'first' | 'second' = 'first',
): XiangqiState {
  return createXiangqiState([...generals, ...placements], turn);
}

function movesFrom(positionState: XiangqiState, row: number, col: number): readonly XiangqiMove[] {
  return xiangqiRules.legalMoves(positionState).filter((move) => (
    move.from.row === row && move.from.col === col
  ));
}

function destinations(positionState: XiangqiState, row: number, col: number): readonly string[] {
  return movesFrom(positionState, row, col).map(({ to }) => `${to.row},${to.col}`);
}

function move(positionState: XiangqiState, from: string, to: string): XiangqiState {
  const candidate = xiangqiRules.legalMoves(positionState).find((item) => (
    `${item.from.row},${item.from.col}` === from && `${item.to.row},${item.to.col}` === to
  ));
  if (!candidate) throw new Error(`Missing Xiangqi move ${from}-${to}`);
  return xiangqiRules.applyMove(positionState, candidate);
}

it('starts a full 9×10 red-first position with official material', () => {
  const initial = xiangqiRules.initialState();

  expect(initial.turn).toBe('first');
  expect(initial.pieces).toHaveLength(32);
  expect(xiangqiPieceAt(initial, { row: 9, col: 4 })).toMatchObject({ type: 'general', player: 'first' });
  expect(xiangqiPieceAt(initial, { row: 0, col: 4 })).toMatchObject({ type: 'general', player: 'second' });
  expect(xiangqiRules.legalMoves(initial).length).toBeGreaterThan(0);
});

it('lets the rook travel orthogonally until the first occupied point', () => {
  const position = state([
    { type: 'rook', player: 'first', row: 4, col: 4 },
    { type: 'soldier', player: 'first', row: 4, col: 6 },
    { type: 'soldier', player: 'second', row: 4, col: 2 },
    { type: 'soldier', player: 'first', row: 5, col: 4 },
  ]);
  const moves = destinations(position, 4, 4);

  expect(moves).toEqual(expect.arrayContaining(['4,2', '4,3', '4,5', '3,4', '2,4', '1,4']));
  expect(moves).not.toEqual(expect.arrayContaining(['4,1', '4,6', '6,4']));
});

it('blocks both horse destinations that share an occupied horse leg', () => {
  const open = state([{ type: 'horse', player: 'first', row: 4, col: 4 }]);
  const blocked = state([
    { type: 'horse', player: 'first', row: 4, col: 4 },
    { type: 'soldier', player: 'first', row: 3, col: 4 },
  ]);

  expect(destinations(open, 4, 4)).toEqual(expect.arrayContaining(['2,3', '2,5']));
  expect(destinations(blocked, 4, 4)).not.toEqual(expect.arrayContaining(['2,3', '2,5']));
  expect(destinations(blocked, 4, 4)).toEqual(expect.arrayContaining(['3,2', '3,6', '5,2', '5,6']));
});

it('blocks an elephant at its eye and never lets it cross the river', () => {
  const open = state([{ type: 'elephant', player: 'first', row: 7, col: 4 }]);
  const eyeBlocked = state([
    { type: 'elephant', player: 'first', row: 7, col: 4 },
    { type: 'rook', player: 'first', row: 6, col: 3 },
  ]);
  const riverBank = state([{ type: 'elephant', player: 'first', row: 5, col: 2 }]);

  expect(destinations(open, 7, 4)).toContain('5,2');
  expect(destinations(eyeBlocked, 7, 4)).not.toContain('5,2');
  expect(destinations(riverBank, 5, 2)).not.toEqual(expect.arrayContaining(['3,0', '3,4']));
});

it('keeps advisors and the general inside their own nine-point palace', () => {
  const advisor = state([{ type: 'advisor', player: 'first', row: 8, col: 4 }]);
  const general = state([{ type: 'soldier', player: 'first', row: 5, col: 4 }]);

  expect(destinations(advisor, 8, 4)).toEqual(expect.arrayContaining(['7,3', '7,5', '9,3', '9,5']));
  expect(destinations(advisor, 8, 4)).not.toContain('6,2');
  expect(destinations(general, 9, 4)).toEqual(expect.arrayContaining(['8,4', '9,5']));
  expect(destinations(general, 9, 4)).not.toContain('9,3');
  expect(destinations(general, 9, 4)).not.toContain('9,6');
});

it('gives a general the flying-general capture when the file is clear', () => {
  const faceToFace = createXiangqiState(centeredGenerals, 'first');

  expect(destinations(faceToFace, 9, 4)).toContain('0,4');
  const captured = move(faceToFace, '9,4', '0,4');
  expect(xiangqiRules.result(captured)).toEqual({ status: 'win', winner: 'first' });
  expect(xiangqiRules.legalMoves(captured)).toEqual([]);
  expect(xiangqiRules.deserialize(xiangqiRules.serialize(captured))).toEqual(captured);
});

it('lets a cannon capture only the first enemy after exactly one screen', () => {
  const position = state([
    { type: 'cannon', player: 'first', row: 4, col: 4 },
    { type: 'soldier', player: 'first', row: 4, col: 5 },
    { type: 'horse', player: 'second', row: 4, col: 7 },
    { type: 'rook', player: 'second', row: 4, col: 8 },
  ]);
  const moves = destinations(position, 4, 4);

  expect(moves).toContain('4,7');
  expect(moves).not.toEqual(expect.arrayContaining(['4,5', '4,6', '4,8']));
  expect(moves).toContain('4,3');
});

it.each([
  ['red before river', state([{ type: 'soldier', player: 'first', row: 6, col: 2 }]), 6, 2, ['5,2'], ['6,1', '6,3', '7,2']],
  ['red after river', state([{ type: 'soldier', player: 'first', row: 4, col: 2 }]), 4, 2, ['3,2', '4,1', '4,3'], ['5,2']],
  ['black before river', state([{ type: 'soldier', player: 'second', row: 3, col: 2 }], 'second'), 3, 2, ['4,2'], ['3,1', '3,3', '2,2']],
  ['black after river', state([{ type: 'soldier', player: 'second', row: 5, col: 2 }], 'second'), 5, 2, ['6,2', '5,1', '5,3'], ['4,2']],
] as const)('moves a %s only forward until it crosses the river', (_name, position, row, col, allowed, denied) => {
  expect(destinations(position, row, col)).toEqual(expect.arrayContaining([...allowed]));
  expect(destinations(position, row, col)).not.toEqual(expect.arrayContaining([...denied]));
});

it('rejects exposing the two generals and filters every non-evasion while in check', () => {
  const screened = createXiangqiState([
    ...centeredGenerals,
    { type: 'rook', player: 'first', row: 5, col: 4 },
  ]);
  expect(destinations(screened, 5, 4)).not.toContain('5,3');

  const checked = state([
    { type: 'rook', player: 'second', row: 5, col: 4 },
    { type: 'rook', player: 'first', row: 8, col: 0 },
    { type: 'soldier', player: 'first', row: 6, col: 8 },
  ]);
  expect(xiangqiInCheck(checked, 'first')).toBe(true);
  expect(destinations(checked, 6, 8)).toEqual([]);
  for (const candidate of xiangqiRules.legalMoves(checked)) {
    expect(xiangqiInCheck(xiangqiRules.applyMove(checked, candidate), 'first')).toBe(false);
  }
});

it('allows a move that preserves a horse pin but rejects a move that releases the checking horse', () => {
  const pinnedHorse = createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'horse', player: 'second', row: 5, col: 4 },
    { type: 'general', player: 'first', row: 7, col: 3 },
    { type: 'rook', player: 'first', row: 9, col: 4 },
  ], 'first');

  expect(xiangqiInCheck(pinnedHorse, 'first')).toBe(false);
  expect(destinations(pinnedHorse, 9, 4)).toContain('8,4');
  expect(destinations(pinnedHorse, 9, 4)).not.toContain('9,5');
});

it('still reports the same horse geometry as check when the horse is not pinned', () => {
  const freeHorse = createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'horse', player: 'second', row: 5, col: 4 },
    { type: 'general', player: 'first', row: 7, col: 3 },
  ], 'first');

  expect(xiangqiInCheck(freeHorse, 'first')).toBe(true);
  expect(xiangqiRules.legalMoves(freeHorse).every((candidate) => (
    !xiangqiInCheck(xiangqiRules.applyMove(freeHorse, candidate), 'first')
  ))).toBe(true);
});

it.each([
  ['rook', createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'rook', player: 'second', row: 4, col: 3 },
    { type: 'general', player: 'first', row: 7, col: 3 },
  ], 'first')],
  ['cannon', createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'cannon', player: 'second', row: 4, col: 3 },
    { type: 'rook', player: 'first', row: 6, col: 3 },
    { type: 'general', player: 'first', row: 7, col: 3 },
  ], 'first')],
] as const)('keeps an unpinned %s check active through legal attack filtering', (_name, checked) => {
  expect(xiangqiInCheck(checked, 'first')).toBe(true);
});

it.each([
  ['checkmate', createXiangqiState([...centeredGenerals,
    { type: 'rook', player: 'first', row: 1, col: 4 },
    { type: 'soldier', player: 'first', row: 1, col: 3 },
    { type: 'soldier', player: 'first', row: 1, col: 5 },
  ], 'second')],
  ['no-legal-move loss', createXiangqiState([...centeredGenerals,
    { type: 'rook', player: 'first', row: 2, col: 3 },
    { type: 'rook', player: 'first', row: 2, col: 5 },
    { type: 'soldier', player: 'first', row: 2, col: 4 },
  ], 'second')],
] as const)('awards the opponent a win on %s', (_name, position) => {
  expect(xiangqiRules.legalMoves(position)).toEqual([]);
  expect(xiangqiRules.result(position)).toEqual({ status: 'win', winner: 'first' });
});

it('applies ordinary captures immutably and round-trips a valid state', () => {
  const original = state([
    { type: 'rook', player: 'first', row: 5, col: 0 },
    { type: 'horse', player: 'second', row: 5, col: 3 },
    { type: 'soldier', player: 'first', row: 5, col: 4 },
  ]);
  const before = xiangqiRules.serialize(original);
  const next = move(original, '5,0', '5,3');

  expect(xiangqiRules.serialize(original)).toEqual(before);
  expect(next).not.toBe(original);
  expect(xiangqiPieceAt(original, { row: 5, col: 0 })?.type).toBe('rook');
  expect(xiangqiPieceAt(next, { row: 5, col: 3 })).toMatchObject({ type: 'rook', player: 'first' });
  expect(xiangqiRules.deserialize(xiangqiRules.serialize(next))).toEqual(next);
});

it.each([
  null,
  { version: 1, pieces: [], turn: 'first' },
  { version: 1, pieces: generals, turn: 'third' },
  { version: 1, pieces: [...generals, { type: 'dragon', player: 'first', row: 5, col: 5 }], turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'rook', player: 'first', row: 10, col: 0 }], turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'rook', player: 'first', row: 9, col: 4 }], turn: 'first' },
  { version: 1, pieces: generals.filter(({ player }) => player === 'first'), turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'general', player: 'first', row: 8, col: 4 }], turn: 'first' },
  {
    version: 1,
    pieces: [...generals, ...Array.from({ length: 6 }, (_, col) => (
      { type: 'soldier' as XiangqiPieceType, player: 'first' as const, row: 5, col }
    ))],
    turn: 'first',
  },
  { version: 1, pieces: [generals[1]], turn: 'second', winner: 'second' },
  { version: 1, pieces: [generals[1]], turn: 'first', winner: 'first' },
  {
    version: 1,
    pieces: [generals[1], { type: 'advisor', player: 'first', row: 4, col: 4 }],
    turn: 'second',
    winner: 'first',
  },
  { version: 1, pieces: [...generals, { type: 'advisor', player: 'first', row: 7, col: 4 }], turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'elephant', player: 'first', row: 6, col: 2 }], turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'soldier', player: 'first', row: 7, col: 0 }], turn: 'first' },
  { version: 1, pieces: [...generals, { type: 'soldier', player: 'first', row: 5, col: 1 }], turn: 'first' },
])('rejects malformed, out-of-bounds, duplicate, impossible, or inconsistent saved state %#', (value) => {
  expect(() => xiangqiRules.deserialize(value)).toThrow('Invalid Xiangqi state');
});

it('uses move-event predicates for all four lessons and isolates formal mini positions', () => {
  const ids = LESSONS.xiangqi.map(({ id }) => id);
  expect(ids).toEqual(['xiangqi-pieces', 'xiangqi-moves', 'xiangqi-mini', 'xiangqi-full']);

  for (const lesson of LESSONS.xiangqi) {
    expect(lesson.successPredicate(lesson.initialState)).toBe(false);
    expect(lesson.successMovePredicate).toEqual(expect.any(Function));
    expect(lesson.initialState.pieces.filter(({ type }) => type === 'general')).toHaveLength(2);
  }
  const movement = LESSONS.xiangqi.find(({ id }) => id === 'xiangqi-moves')!;
  expect(new Set(movement.initialState.pieces.map(({ type }) => type)))
    .toEqual(new Set(['general', 'rook', 'horse', 'cannon']));
  const legal = xiangqiRules.legalMoves(movement.initialState).find(({ from }) => (
    xiangqiPieceAt(movement.initialState, from)?.type === 'rook'
  ))!;
  expect(movement.successMovePredicate?.(
    movement.initialState,
    legal,
    xiangqiRules.applyMove(movement.initialState, legal),
  )).toBe(true);
  expect(movement.successMovePredicate?.(
    movement.initialState,
    legal,
    movement.initialState,
  )).toBe(false);
});

it('registers Xiangqi and keeps evaluation and the deadline fallback legal', () => {
  const position = xiangqiRules.initialState();
  const legal = xiangqiRules.legalMoves(position);
  let tick = 0;
  const chosen = findNpcMove(xiangqiRules, position, {
    difficulty: 'expert',
    evaluate: evaluateXiangqi,
    now: () => tick++ === 0 ? 0 : 1_501,
    deadlineMs: 1_500,
  });

  expect(getGameRules('xiangqi')).toBe(xiangqiRules);
  expect(legal.some((candidate) => xiangqiRules.isSameMove(candidate, chosen))).toBe(true);

  const capture = state([
    { type: 'rook', player: 'first', row: 5, col: 0 },
    { type: 'horse', player: 'second', row: 5, col: 3 },
    { type: 'soldier', player: 'first', row: 5, col: 4 },
  ]);
  expect(evaluateXiangqi(move(capture, '5,0', '5,3'), 'first'))
    .toBeGreaterThan(evaluateXiangqi(capture, 'first'));
  expect(evaluateXiangqi(capture, 'first')).toBe(-evaluateXiangqi(capture, 'second'));
});
