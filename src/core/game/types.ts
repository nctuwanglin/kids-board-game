export type Player = 'first' | 'second';
export type GameId = 'xiangqi' | 'chess' | 'checkers' | 'jungle' | 'reversi' | 'grape' | 'morris';
export type Position = { row: number; col: number };
export type GameResult = { status: 'playing' | 'win' | 'draw'; winner?: Player };
export type GameMode = 'single' | 'local-two-player';

export interface GameRules<S, M> {
  id: string;
  initialState(): S;
  currentPlayer(state: S): Player;
  legalMoves(state: S): readonly M[];
  isSameMove(a: M, b: M): boolean;
  applyMove(state: S, move: M): S;
  result(state: S): GameResult;
  serialize(state: S): unknown;
  deserialize(value: unknown): S;
  playerAt(state: S, position: Position): Player | undefined;
}
