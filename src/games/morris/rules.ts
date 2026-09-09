import type { GameRules, Player } from '../../core/game/types';

export type MorrisState = { board: (Player | null)[]; turn: Player; trail: string[] };
export type MorrisMove = { from?: number; to: number };
export const MORRIS_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]] as const;
const other = (p: Player): Player => p === 'first' ? 'second' : 'first';
const key = (board: MorrisState['board'], turn: Player) => board.map(p => p === 'first' ? '1' : p === 'second' ? '2' : '.').join('') + (turn === 'first' ? '1' : '2');
export const isMorrisPlacement = (state: MorrisState) => state.board.filter(Boolean).length < 6;
const point = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 9;
export function isMorrisMove(value: unknown): value is MorrisMove {
  return !!value && typeof value === 'object' && 'to' in value && point(value.to)
    && (!('from' in value) || value.from === undefined || point(value.from));
}
export function createMorrisState(board: MorrisState['board'] = Array(9).fill(null), turn: Player = 'first'): MorrisState {
  return { board: [...board], turn, trail: [key(board, turn)] };
}
function connected(a: number, b: number) {
  return MORRIS_LINES.some(line => line.some((p, i) => p === a && (line[i - 1] === b || line[i + 1] === b)));
}
function winner(state: MorrisState): Player | undefined {
  return MORRIS_LINES.map(line => state.board[line[0]] && line.every(i => state.board[i] === state.board[line[0]]) ? state.board[line[0]] : null).find(Boolean) ?? undefined;
}
function moves(state: MorrisState): MorrisMove[] {
  const empty = state.board.flatMap((p, i) => p === null ? [i] : []);
  if (isMorrisPlacement(state)) return empty.map(to => ({to}));
  return state.board.flatMap((p, from) => p === state.turn
    ? empty.filter(to => connected(from, to)).map(to => ({from, to})) : []);
}

export const morrisRules: GameRules<MorrisState, MorrisMove> = {
  id: 'morris', initialState: () => createMorrisState(), currentPlayer: s => s.turn,
  legalMoves: s => morrisRules.result(s).status === 'playing' ? moves(s) : [],
  isSameMove: (a, b) => a.from === b.from && a.to === b.to,
  applyMove: (state, move) => {
    if (!isMorrisMove(move) || !morrisRules.legalMoves(state).some(m => morrisRules.isSameMove(m, move))) throw new Error('Illegal morris move');
    const board = [...state.board];
    if (move.from !== undefined) board[move.from] = null;
    board[move.to] = state.turn;
    const turn = other(state.turn);
    return { board, turn, trail: [...state.trail, key(board, turn)] };
  },
  result: state => {
    const won = winner(state);
    if (won) return {status: 'win', winner: won};
    if (state.trail.length >= 101 || state.trail.filter(k => k === key(state.board, state.turn)).length >= 3 || moves(state).length === 0) return {status: 'draw'};
    return {status: 'playing'};
  },
  serialize: state => ({board: [...state.board], turn: state.turn, trail: [...state.trail]}),
  deserialize: value => {
    if (!value || typeof value !== 'object' || !('board' in value) || !('turn' in value) || !('trail' in value)
      || !Array.isArray(value.board) || value.board.length !== 9 || !value.board.every(p => p === null || p === 'first' || p === 'second')
      || (value.turn !== 'first' && value.turn !== 'second') || !Array.isArray(value.trail) || value.trail.length < 1 || value.trail.length > 101
      || !value.trail.every(k => typeof k === 'string' && /^[.12]{9}[12]$/.test(k))) throw new Error('Invalid morris state');
    const state: MorrisState = {board: [...value.board], turn: value.turn, trail: [...value.trail]};
    const first = state.board.filter(p => p === 'first').length;
    const second = state.board.filter(p => p === 'second').length;
    if (first > 3 || second > 3 || first < second || first > second + 1
      || (first + second < 6 && (state.turn === 'first' ? first !== second : first !== second + 1))
      || state.trail[state.trail.length - 1] !== key(state.board, state.turn)
      || MORRIS_LINES.some(line => line.every(i => state.board[i] === state.turn))) throw new Error('Invalid morris state');
    return state;
  },
  playerAt: (state, p) => Number.isInteger(p.row) && Number.isInteger(p.col) && p.row >= 0 && p.row < 3 && p.col >= 0 && p.col < 3
    ? state.board[p.row * 3 + p.col] ?? undefined : undefined,
};

export function evaluateMorris(state: MorrisState, perspective: Player): number {
  return MORRIS_LINES.reduce((score, line) => {
    const own = line.filter(i => state.board[i] === perspective).length;
    const opponent = line.filter(i => state.board[i] === other(perspective)).length;
    return score + (opponent === 0 ? own * own * 5 : 0) - (own === 0 ? opponent * opponent * 5 : 0);
  }, state.board[4] === perspective ? 3 : state.board[4] === other(perspective) ? -3 : 0);
}
