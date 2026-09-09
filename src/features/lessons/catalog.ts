import type { ReversiMove, ReversiState } from '../../games/reversi/rules';
import { morrisLessons, type MorrisLessonId } from '../../games/morris/lessons';
import { grapeRules, type GrapeState, type GrapeMove } from '../../games/grape/rules';
import {
  chessPieceAt,
  chessRules,
  chessState,
  squareToPosition,
  type ChessMove,
  type ChessState,
} from '../../games/chess/rules';
import { BOTTOM_CAMP, TOP_CAMP, axialDistance } from '../../games/checkers/geometry';
import {
  checkersRules,
  createCheckersState,
  type CheckersMove,
  type CheckersState,
} from '../../games/checkers/rules';
import {
  createJungleState,
  jungleRules,
  type JungleMove,
  type JungleState,
} from '../../games/jungle/rules';
import {
  countReversiDiscs,
  createReversiState,
  reversiRules,
  reversiStateFromRows,
} from '../../games/reversi/rules';
import {
  createXiangqiState,
  xiangqiPieceAt,
  xiangqiRules,
  type XiangqiMove,
  type XiangqiState,
} from '../../games/xiangqi/rules';

export type ReversiLessonId =
  | 'reversi-pieces'
  | 'reversi-moves-4'
  | 'reversi-mini-6'
  | 'reversi-full-8';

export interface ReversiLesson {
  readonly id: ReversiLessonId;
  readonly boardSize: 4 | 6 | 8;
  readonly initialState: ReversiState;
  readonly goal: string;
  readonly voiceKey: string;
  readonly successPredicate: (state: ReversiState) => boolean;
  readonly successMovePredicate?: (
    beforeState: ReversiState,
    move: ReversiMove,
    afterState: ReversiState,
  ) => boolean;
  readonly nextLessonId?: ReversiLessonId;
}

export type JungleLessonId =
  | 'jungle-pieces'
  | 'jungle-terrain'
  | 'jungle-mini'
  | 'jungle-full';

export type CheckersLessonId =
  | 'checkers-pieces'
  | 'checkers-step'
  | 'checkers-mini'
  | 'checkers-full';

export type ChessLessonId =
  | 'chess-pieces'
  | 'chess-moves'
  | 'chess-mini'
  | 'chess-full';

export type XiangqiLessonId =
  | 'xiangqi-pieces'
  | 'xiangqi-moves'
  | 'xiangqi-mini'
  | 'xiangqi-full';

export type GameLessonId = ReversiLessonId | JungleLessonId | CheckersLessonId | ChessLessonId
  | XiangqiLessonId | GrapeLessonId | MorrisLessonId;

export type GrapeLessonId = 'grape-pieces' | 'grape-line' | 'grape-mini' | 'grape-full';
interface GrapeLesson {
  id: GrapeLessonId; initialState: GrapeState; goal: string; voiceKey: string;
  activity: { title: string; detail: string; pictogram: string; cueLabel: string };
  successPredicate: (state: GrapeState) => boolean;
  successMovePredicate: (before: GrapeState, move: GrapeMove, after: GrapeState) => boolean;
  nextLessonId?: GrapeLessonId;
}

export interface XiangqiLesson {
  readonly id: XiangqiLessonId;
  readonly boardSize: '9×10';
  readonly initialState: XiangqiState;
  readonly goal: string;
  readonly voiceKey: string;
  readonly activity: {
    readonly title: string;
    readonly detail: string;
    readonly pictogram: string;
    readonly cueLabel: string;
  };
  readonly successPredicate: (state: XiangqiState) => boolean;
  readonly successMovePredicate: (
    beforeState: XiangqiState,
    move: XiangqiMove,
    afterState: XiangqiState,
  ) => boolean;
  readonly nextLessonId?: XiangqiLessonId;
}

export interface ChessLesson {
  readonly id: ChessLessonId;
  readonly boardSize: '8×8';
  readonly initialState: ChessState;
  readonly goal: string;
  readonly voiceKey: string;
  readonly activity: {
    readonly title: string;
    readonly detail: string;
    readonly pictogram: string;
    readonly cueLabel: string;
  };
  readonly successPredicate: (state: ChessState) => boolean;
  readonly successMovePredicate?: (
    beforeState: ChessState,
    move: ChessMove,
    afterState: ChessState,
  ) => boolean;
  readonly nextLessonId?: ChessLessonId;
}

export interface CheckersLesson {
  readonly id: CheckersLessonId;
  readonly boardSize: '121-hole star';
  readonly initialState: CheckersState;
  readonly goal: string;
  readonly voiceKey: string;
  readonly activity: {
    readonly title: string;
    readonly detail: string;
    readonly pictogram: string;
    readonly cueLabel: string;
  };
  readonly successPredicate: (state: CheckersState) => boolean;
  readonly successMovePredicate?: (
    beforeState: CheckersState,
    move: CheckersMove,
    afterState: CheckersState,
  ) => boolean;
  readonly nextLessonId?: CheckersLessonId;
}

export interface JungleLesson {
  readonly id: JungleLessonId;
  readonly boardSize: '7×9';
  readonly initialState: JungleState;
  readonly goal: string;
  readonly voiceKey: string;
  readonly activity: {
    readonly title: string;
    readonly detail: string;
    readonly pictogram: string;
    readonly cueLabel: string;
  };
  readonly successPredicate: (state: JungleState) => boolean;
  readonly successMovePredicate?: (
    beforeState: JungleState,
    move: JungleMove,
    afterState: JungleState,
  ) => boolean;
  readonly nextLessonId?: JungleLessonId;
}

const piecesInitialState = createReversiState(4);
const movesInitialState = createReversiState(4);
const miniInitialState = reversiStateFromRows([
  '......',
  '.B.B..',
  '..WW..',
  '.BW...',
  '......',
  '......',
], 'first');
const fullInitialState = createReversiState(8);
const movesInitialCount = countReversiDiscs(movesInitialState);
const miniInitialCount = countReversiDiscs(miniInitialState);

const reversiLessons: readonly ReversiLesson[] = [
  {
    id: 'reversi-pieces',
    boardSize: 4,
    initialState: piecesInitialState,
    goal: '走一步，把白棋翻成黑棋',
    voiceKey: 'lesson.reversi.pieces',
    successPredicate: () => false,
    successMovePredicate: (beforeState, move, afterState) => {
      if (!reversiRules.legalMoves(beforeState).some((legalMove) => (
        reversiRules.isSameMove(legalMove, move)
      ))) return false;
      const expected = reversiRules.applyMove(beforeState, move);
      return expected.turn === afterState.turn
        && expected.board.length === afterState.board.length
        && expected.board.every((row, index) => row === afterState.board[index]);
    },
    nextLessonId: 'reversi-moves-4',
  },
  {
    id: 'reversi-moves-4',
    boardSize: 4,
    initialState: movesInitialState,
    goal: '下一步棋，把夾住的白棋翻成黑棋',
    voiceKey: 'lesson.reversi.moves-4',
    successPredicate: (state) => {
      const counts = countReversiDiscs(state);
      return counts.first + counts.second > movesInitialCount.first + movesInitialCount.second;
    },
    nextLessonId: 'reversi-mini-6',
  },
  {
    id: 'reversi-mini-6',
    boardSize: 6,
    initialState: miniInitialState,
    goal: '一次翻過三顆棋子',
    voiceKey: 'lesson.reversi.mini-6',
    successPredicate: (state) => countReversiDiscs(state).second <= miniInitialCount.second - 3,
    nextLessonId: 'reversi-full-8',
  },
  {
    id: 'reversi-full-8',
    boardSize: 8,
    initialState: fullInitialState,
    goal: '完成一局標準黑白棋',
    voiceKey: 'lesson.reversi.full-8',
    successPredicate: (state) => reversiRules.result(state).status !== 'playing',
  },
] as const;

const junglePiecesState = createJungleState();
const jungleTerrainState = createJungleState([
  { animal: 'rat', player: 'first', row: 3, col: 0 },
  { animal: 'lion', player: 'first', row: 2, col: 1 },
  { animal: 'cat', player: 'first', row: 2, col: 3 },
  { animal: 'rat', player: 'second', row: 5, col: 6 },
  { animal: 'tiger', player: 'first', row: 6, col: 5 },
  { animal: 'cat', player: 'second', row: 6, col: 3 },
]);
const jungleMiniState = createJungleState([
  { animal: 'lion', player: 'first', row: 3, col: 0 },
  { animal: 'tiger', player: 'first', row: 6, col: 5 },
  { animal: 'elephant', player: 'first', row: 6, col: 0 },
  { animal: 'rat', player: 'first', row: 5, col: 5 },
  { animal: 'lion', player: 'second', row: 5, col: 0 },
  { animal: 'tiger', player: 'second', row: 2, col: 1 },
  { animal: 'elephant', player: 'second', row: 2, col: 6 },
  { animal: 'rat', player: 'second', row: 3, col: 4 },
]);
const jungleFullState = createJungleState();

function completedTerrainMove(
  beforeState: JungleState,
  move: JungleMove,
  afterState: JungleState,
): boolean {
  const piece = beforeState.pieces[move.from.row]?.[move.from.col];
  const movedPiece = afterState.pieces[move.to.row]?.[move.to.col];
  if (!piece || !movedPiece || movedPiece.animal !== piece.animal || movedPiece.player !== piece.player) {
    return false;
  }
  if (piece.animal === 'rat') {
    return beforeState.terrain[move.from.row][move.from.col].kind !== 'water'
      && afterState.terrain[move.to.row][move.to.col].kind === 'water';
  }
  const displacement = Math.abs(move.from.row - move.to.row) + Math.abs(move.from.col - move.to.col);
  return (piece.animal === 'lion' || piece.animal === 'tiger') && displacement > 1;
}

const jungleLessons: readonly JungleLesson[] = [
  {
    id: 'jungle-pieces',
    boardSize: '7×9',
    initialState: junglePiecesState,
    goal: '認識八種動物的強弱，選一隻動物走一步',
    voiceKey: 'lesson.jungle.pieces',
    activity: {
      title: '八獸認識站',
      detail: '從老鼠一路認識到大象',
      pictogram: '鼠貓狗狼豹虎獅象',
      cueLabel: '八獸階級圖',
    },
    successPredicate: (state) => state.turn !== junglePiecesState.turn,
    nextLessonId: 'jungle-terrain',
  },
  {
    id: 'jungle-terrain',
    boardSize: '7×9',
    initialState: jungleTerrainState,
    goal: '讓老鼠游水，或讓獅虎跳過河流',
    voiceKey: 'lesson.jungle.terrain',
    activity: {
      title: '地形與跳河小教室',
      detail: '練習游進河流和跳過河流',
      pictogram: '≋ △ ⌂',
      cueLabel: '河流陷阱獸穴圖',
    },
    successPredicate: () => false,
    successMovePredicate: completedTerrainMove,
    nextLessonId: 'jungle-mini',
  },
  {
    id: 'jungle-mini',
    boardSize: '7×9',
    initialState: jungleMiniState,
    goal: '用鼠、象、獅、虎完成一局迷你鬥獸棋',
    voiceKey: 'lesson.jungle.mini',
    activity: {
      title: '四獸迷你對局',
      detail: '只用鼠、象、獅、虎完成一局',
      pictogram: '鼠 象 獅 虎',
      cueLabel: '四獸圖',
    },
    successPredicate: (state) => jungleRules.result(state).status !== 'playing',
    nextLessonId: 'jungle-full',
  },
  {
    id: 'jungle-full',
    boardSize: '7×9',
    initialState: jungleFullState,
    goal: '進入對手獸穴，或吃完對手的動物',
    voiceKey: 'lesson.jungle.full',
    activity: {
      title: '7×9 完整對局',
      detail: '帶八種動物走進對面獸穴',
      pictogram: '八獸 7×9',
      cueLabel: '完整獸陣圖',
    },
    successPredicate: (state) => jungleRules.result(state).status !== 'playing',
  },
] as const;

const checkersPiecesState = createCheckersState();
const checkersStepState = createCheckersState([
  { coord: '0,0', player: 'first' },
  { coord: '4,-8', player: 'second' },
]);
const checkersMiniState = createCheckersState([
  ...BOTTOM_CAMP.slice(0, 6).map((coord) => ({ coord, player: 'first' as const })),
  ...TOP_CAMP.slice(-6).map((coord) => ({ coord, player: 'second' as const })),
]);
const checkersFullState = createCheckersState();

function movedPieceMatches(
  beforeState: CheckersState,
  move: CheckersMove,
  afterState: CheckersState,
): boolean {
  const piece = beforeState.pieces.find(({ coord }) => coord === move.from);
  return piece !== undefined
    && !afterState.pieces.some(({ coord }) => coord === move.from)
    && afterState.pieces.some(({ coord, player }) => coord === move.to && player === piece.player);
}

function miniTargetReached(state: CheckersState): boolean {
  return (['first', 'second'] as const).some((player) => {
    const pieces = state.pieces.filter((piece) => piece.player === player);
    const target = new Set(player === 'first' ? TOP_CAMP : BOTTOM_CAMP);
    return pieces.length === 6 && pieces.every(({ coord }) => target.has(coord));
  });
}

const checkersLessons: readonly CheckersLesson[] = [
  {
    id: 'checkers-pieces',
    boardSize: '121-hole star',
    initialState: checkersPiecesState,
    goal: '認識紅藍玻璃珠，選一顆紅珠走一步',
    voiceKey: 'lesson.checkers.pieces',
    activity: {
      title: '彩色玻璃珠認識站',
      detail: '找到紅方和藍方的十顆玻璃珠',
      pictogram: '🔴 🔵',
      cueLabel: '紅藍玻璃珠圖',
    },
    successPredicate: (state) => state.turn !== checkersPiecesState.turn,
    nextLessonId: 'checkers-step',
  },
  {
    id: 'checkers-step',
    boardSize: '121-hole star',
    initialState: checkersStepState,
    goal: '把紅珠移到旁邊的一個水波洞',
    voiceKey: 'lesson.checkers.step',
    activity: {
      title: '相鄰水波小教室',
      detail: '練習走到六個方向的隔壁水波',
      pictogram: '● → ◌',
      cueLabel: '相鄰水波圖',
    },
    successPredicate: () => false,
    successMovePredicate: (beforeState, move, afterState) => (
      movedPieceMatches(beforeState, move, afterState)
      && axialDistance(move.from, move.to) === 1
    ),
    nextLessonId: 'checkers-mini',
  },
  {
    id: 'checkers-mini',
    boardSize: '121-hole star',
    initialState: checkersMiniState,
    goal: '用六顆玻璃珠練習單跳和連續跳躍',
    voiceKey: 'lesson.checkers.mini',
    activity: {
      title: '六珠連跳池塘',
      detail: '用六顆棋練習跨過一顆或連續跨越',
      pictogram: '● ⇢ ● ⇢ ◌',
      cueLabel: '連跳水波圖',
    },
    successPredicate: miniTargetReached,
    nextLessonId: 'checkers-full',
  },
  {
    id: 'checkers-full',
    boardSize: '121-hole star',
    initialState: checkersFullState,
    goal: '讓十顆玻璃珠全部抵達對面的三角池',
    voiceKey: 'lesson.checkers.full',
    activity: {
      title: '121 洞完整對局',
      detail: '在完整星形池塘把十顆棋送到對面',
      pictogram: '🔴 ★ 🔵',
      cueLabel: '完整星形棋盤圖',
    },
    successPredicate: (state) => checkersRules.result(state).status !== 'playing',
  },
] as const;

const chessPiecesState = chessRules.initialState();
const chessMovesState = chessState('k7/8/8/8/8/5N2/1B1R4/7K w - - 0 1');
const chessMiniState = chessState('7k/6pp/8/8/8/8/PP1Q4/7K w - - 0 1');
const chessFullState = chessRules.initialState();

function completedChessMovementLesson(
  beforeState: ChessState,
  move: ChessMove,
  afterState: ChessState,
): boolean {
  const piece = chessPieceAt(beforeState, squareToPosition(move.from));
  if (!piece || (piece.type !== 'r' && piece.type !== 'b' && piece.type !== 'n')) return false;
  const legalMove = chessRules.legalMoves(beforeState).find((candidate) => (
    candidate.from === move.from && candidate.to === move.to
    && candidate.promotion === move.promotion
  ));
  if (!legalMove) return false;
  return JSON.stringify(chessRules.serialize(chessRules.applyMove(beforeState, legalMove)))
    === JSON.stringify(chessRules.serialize(afterState));
}

const chessLessons: readonly ChessLesson[] = [
  {
    id: 'chess-pieces',
    boardSize: '8×8',
    initialState: chessPiecesState,
    goal: '認識小兵、城堡、騎士、主教、皇后和國王',
    voiceKey: 'lesson.chess.pieces',
    activity: {
      title: '城堡棋子認識站',
      detail: '用圖形找到六種城堡角色',
      pictogram: '♙ ♖ ♘ ♗ ♕ ♔',
      cueLabel: '六種西洋棋子圖',
    },
    successPredicate: (state) => state.fen !== chessPiecesState.fen,
    nextLessonId: 'chess-moves',
  },
  {
    id: 'chess-moves',
    boardSize: '8×8',
    initialState: chessMovesState,
    goal: '讓城堡直走、主教斜走，或讓騎士跳一步',
    voiceKey: 'lesson.chess.moves',
    activity: {
      title: '三種走法小教室',
      detail: '選一位練習直走、斜走或騎士跳躍',
      pictogram: '↕ ↗ ⤴',
      cueLabel: '西洋棋走法圖',
    },
    successPredicate: () => false,
    successMovePredicate: completedChessMovementLesson,
    nextLessonId: 'chess-mini',
  },
  {
    id: 'chess-mini',
    boardSize: '8×8',
    initialState: chessMiniState,
    goal: '守護自己的國王，找機會將軍',
    voiceKey: 'lesson.chess.mini',
    activity: {
      title: '守護國王迷你局',
      detail: '用少量棋子練習保護與將軍',
      pictogram: '♔ 🛡 ♚',
      cueLabel: '守護國王圖',
    },
    successPredicate: (state) => chessRules.result(state).status !== 'playing',
    nextLessonId: 'chess-full',
  },
  {
    id: 'chess-full',
    boardSize: '8×8',
    initialState: chessFullState,
    goal: '完成一局完整西洋棋',
    voiceKey: 'lesson.chess.full',
    activity: {
      title: '8×8 完整對局',
      detail: '帶領完整城堡隊伍守護國王',
      pictogram: '♜♞♝♛♚♟',
      cueLabel: '完整西洋棋盤圖',
    },
    successPredicate: (state) => chessRules.result(state).status !== 'playing',
  },
] as const;

const xiangqiPiecesState = xiangqiRules.initialState();
const xiangqiMovesState = createXiangqiState([
  { type: 'general', player: 'second', row: 0, col: 4 },
  { type: 'cannon', player: 'first', row: 5, col: 4 },
  { type: 'rook', player: 'first', row: 7, col: 0 },
  { type: 'horse', player: 'first', row: 7, col: 2 },
  { type: 'general', player: 'first', row: 9, col: 4 },
]);
const xiangqiMiniState = createXiangqiState([
  { type: 'general', player: 'second', row: 0, col: 4 },
  { type: 'rook', player: 'second', row: 2, col: 0 },
  { type: 'cannon', player: 'second', row: 2, col: 7 },
  { type: 'soldier', player: 'second', row: 3, col: 4 },
  { type: 'soldier', player: 'first', row: 5, col: 4 },
  { type: 'rook', player: 'first', row: 7, col: 0 },
  { type: 'cannon', player: 'first', row: 7, col: 7 },
  { type: 'general', player: 'first', row: 9, col: 4 },
]);
const xiangqiFullState = xiangqiRules.initialState();

function completedXiangqiMove(
  beforeState: XiangqiState,
  move: XiangqiMove,
  afterState: XiangqiState,
  allowedTypes?: readonly ('rook' | 'horse' | 'cannon')[],
): boolean {
  const piece = xiangqiPieceAt(beforeState, move.from);
  if (!piece || (allowedTypes && !allowedTypes.includes(piece.type as 'rook' | 'horse' | 'cannon'))) {
    return false;
  }
  const legal = xiangqiRules.legalMoves(beforeState).find((candidate) => (
    xiangqiRules.isSameMove(candidate, move)
  ));
  if (!legal) return false;
  return JSON.stringify(xiangqiRules.serialize(xiangqiRules.applyMove(beforeState, legal)))
    === JSON.stringify(xiangqiRules.serialize(afterState));
}

const xiangqiLessons: readonly XiangqiLesson[] = [
  {
    id: 'xiangqi-pieces',
    boardSize: '9×10',
    initialState: xiangqiPiecesState,
    goal: '認識紅方與黑方的七種象棋棋子',
    voiceKey: 'lesson.xiangqi.pieces',
    activity: {
      title: '七子竹林認識站',
      detail: '看看將、士、象、車、馬、砲和卒',
      pictogram: '帥 仕 相 俥 傌 炮 兵',
      cueLabel: '七種象棋棋子圖',
    },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => completedXiangqiMove(before, move, after),
    nextLessonId: 'xiangqi-moves',
  },
  {
    id: 'xiangqi-moves',
    boardSize: '9×10',
    initialState: xiangqiMovesState,
    goal: '練習車直走、馬跳日，或讓炮越過一子吃棋',
    voiceKey: 'lesson.xiangqi.moves',
    activity: {
      title: '車馬炮走法小教室',
      detail: '在九宮與楚河漢界旁找合法落點',
      pictogram: '車 ↕　馬 日　炮 ◎',
      cueLabel: '車馬炮走法圖',
    },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => (
      completedXiangqiMove(before, move, after, ['rook', 'horse', 'cannon'])
    ),
    nextLessonId: 'xiangqi-mini',
  },
  {
    id: 'xiangqi-mini',
    boardSize: '9×10',
    initialState: xiangqiMiniState,
    goal: '用少量棋子保護帥，找出將軍或將死',
    voiceKey: 'lesson.xiangqi.mini',
    activity: {
      title: '護帥迷你棋局',
      detail: '保留將帥與正式安全規則的短棋局',
      pictogram: '帥 🛡 將',
      cueLabel: '象棋護帥圖',
    },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => (
      completedXiangqiMove(before, move, after) && xiangqiRules.result(after).status !== 'playing'
    ),
    nextLessonId: 'xiangqi-full',
  },
  {
    id: 'xiangqi-full',
    boardSize: '9×10',
    initialState: xiangqiFullState,
    goal: '完成一局正式象棋，守住自己的將帥',
    voiceKey: 'lesson.xiangqi.full',
    activity: {
      title: '9×10 完整對局',
      detail: '帶領紅黑兩軍跨過楚河漢界',
      pictogram: '紅 ○　楚河漢界　◆ 黑',
      cueLabel: '完整象棋盤圖',
    },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => (
      completedXiangqiMove(before, move, after) && xiangqiRules.result(after).status !== 'playing'
    ),
  },
] as const;

const grapeLessons: readonly GrapeLesson[] = [
  { id: 'grape-pieces', initialState: grapeRules.initialState(), goal: '自己摘下 1 顆葡萄',
    voiceKey: 'lesson.grape.pieces',
    activity: { title: '葡萄數數站', detail: '認識葡萄，練習摘一顆', pictogram: '🍇 1', cueLabel: '一顆葡萄圖' },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => before.turn === 'first' && move.take.length === 1 && after.remaining.length === before.remaining.length - 1,
    nextLessonId: 'grape-line' },
  { id: 'grape-line', initialState: grapeRules.initialState(), goal: '一次摘下相連成直線的 3 顆葡萄',
    voiceKey: 'lesson.grape.line',
    activity: { title: '直線葡萄小教室', detail: '找出相連的三顆葡萄', pictogram: '● ● ●', cueLabel: '三顆直線葡萄圖' },
    successPredicate: () => false,
    successMovePredicate: (before, move, after) => before.turn === 'first' && move.take.length === 3 && after.remaining.length === before.remaining.length - 3,
    nextLessonId: 'grape-mini' },
  { id: 'grape-mini', initialState: { remaining: [0, 1, 2, 5, 6, 9], turn: 'first' }, goal: '完成 6 顆葡萄迷你局',
    voiceKey: 'lesson.grape.mini',
    activity: { title: '六顆葡萄迷你局', detail: '練習把最後一顆留給對方', pictogram: '🍇 6', cueLabel: '六顆葡萄圖' },
    successPredicate: () => false, successMovePredicate: (_before, _move, after) => after.remaining.length === 0,
    nextLessonId: 'grape-full' },
  { id: 'grape-full', initialState: grapeRules.initialState(), goal: '完成 15 顆葡萄完整對局',
    voiceKey: 'lesson.grape.full',
    activity: { title: '葡萄棋完整對局課', detail: '和夥伴輪流摘完一串葡萄', pictogram: '🍇 15', cueLabel: '十五顆葡萄圖' },
    successPredicate: () => false, successMovePredicate: (_before, _move, after) => after.remaining.length === 0 },
];

export const LESSONS = {
  morris: morrisLessons,
  grape: grapeLessons,
  xiangqi: xiangqiLessons,
  chess: chessLessons,
  reversi: reversiLessons,
  jungle: jungleLessons,
  checkers: checkersLessons,
} as const;
