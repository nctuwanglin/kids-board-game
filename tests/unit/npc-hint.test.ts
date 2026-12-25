import { chessRules, chessState, type ChessMove } from '../../src/games/chess/rules';
import { createXiangqiState, xiangqiRules, type XiangqiMove } from '../../src/games/xiangqi/rules';
import { checkersRules } from '../../src/games/checkers/rules';
import { checkersHint, chessHint, xiangqiHint } from '../../src/core/npc/hint';
import { computeNpcResponse } from '../../src/core/npc/engine';

const chess = (fen: string) => { const { from, to } = chessHint(chessState(fen)); return `${from}${to}`; };

describe('hint search', () => {
  it('never suggests giving the queen for a guarded piece', () => {
    expect(chess('rnbqkbnr/ppp1pppp/8/3p4/8/3Q4/PPP1PPPP/RNB1KBNR w KQkq - 0 3')).not.toBe('d3d5');
    expect(chess('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3')).not.toBe('f3f7');
  });

  it('takes a free queen, saves an attacked one and sees mate in one', () => {
    expect(chess('7k/8/8/3q4/8/8/P7/K2R4 w - - 0 1')).toBe('d1d5');
    expect(chess('6k1/8/8/8/3r4/8/3Q4/6K1 b - - 0 1')).toBe('d4d2');
    expect(chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1')).toBe('d1d8');
  });

  it('develops in xiangqi instead of trading a cannon for a guarded horse', () => {
    const move = xiangqiHint(xiangqiRules.initialState());
    expect([move.to.row, move.to.col]).not.toEqual([0, 1]);
    expect([move.to.row, move.to.col]).not.toEqual([0, 7]);
  });

  it('takes an unguarded xiangqi rook', () => {
    const state = createXiangqiState([
      { type: 'general', player: 'second', row: 0, col: 3 },
      { type: 'rook', player: 'second', row: 5, col: 0 },
      { type: 'rook', player: 'first', row: 8, col: 0 },
      { type: 'general', player: 'first', row: 9, col: 4 },
    ], 'first');
    expect(xiangqiHint(state)).toMatchObject({ from: { row: 8, col: 0 }, to: { row: 5, col: 0 } });
  });

  it('brings all ten checkers home without going round in circles', () => {
    let state = checkersRules.initialState();
    let moves = 0;
    while (checkersRules.result(state).status === 'playing' && moves < 60) {
      // The other side stands aside so only the race itself is measured.
      state = { ...checkersRules.applyMove(state, checkersHint(state)), turn: 'first' };
      state = { ...state, pieces: state.pieces.filter(({ player }) => player === 'first') };
      moves += 1;
    }
    expect(checkersRules.result(state)).toEqual({ status: 'win', winner: 'first' });
  }, 20_000);

  it('returns a legal move as soon as time runs out', () => {
    const start = chessState();
    expect(chessRules.legalMoves(start).some((move) => chessRules.isSameMove(move, chessHint(start, 0)))).toBe(true);
    const xiangqi = xiangqiRules.initialState();
    expect(xiangqiRules.legalMoves(xiangqi).some((move) => xiangqiRules.isSameMove(move, xiangqiHint(xiangqi, 0)))).toBe(true);
  });

  it('answers hint requests through the worker entry', () => {
    const response = computeNpcResponse({
      requestId: 1, gameId: 'chess', difficulty: 'thinking', hint: true,
      state: chessRules.serialize(chessState('7k/8/8/3q4/8/8/P7/K2R4 w - - 0 1')),
    });
    expect((response as { move: ChessMove | XiangqiMove }).move).toMatchObject({ from: 'd1', to: 'd5' });
  });
});
