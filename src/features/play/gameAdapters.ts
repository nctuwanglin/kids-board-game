import type { GameSession } from '../../core/game/session';
import { morrisRules, isMorrisMove, isMorrisPlacement, evaluateMorris, type MorrisState, type MorrisMove } from '../../games/morris/rules';
import { grapeRules, isGrapeMove, evaluateGrape, type GrapeState, type GrapeMove } from '../../games/grape/rules';
import type { GameId, GameRules, Player, Position } from '../../core/game/types';
import type {
  ChessLesson, CheckersLesson, JungleLesson, ReversiLesson, XiangqiLesson,
} from '../lessons/catalog';
import { LESSONS } from '../lessons/catalog';
import { evaluateCheckers } from '../../games/checkers/evaluate';
import { CHECKERS_COORDS, toScreenPosition } from '../../games/checkers/geometry';
import {
  checkersRules,
  type CheckersMove,
  type CheckersState,
} from '../../games/checkers/rules';
import { evaluateJungle } from '../../games/jungle/evaluate';
import {
  JUNGLE_COLS,
  JUNGLE_ROWS,
  jungleRules,
  type Animal,
  type JungleMove,
  type JungleState,
} from '../../games/jungle/rules';
import { evaluateReversi } from '../../games/reversi/evaluate';
import { reversiRules, type ReversiMove, type ReversiState } from '../../games/reversi/rules';
import { evaluateChess } from '../../games/chess/evaluate';
import {
  chessBoardPieces,
  chessRules,
  chessStatus,
  positionToSquare,
  squareToPosition,
  type ChessMove,
  type ChessPromotion,
  type ChessState,
} from '../../games/chess/rules';
import { evaluateXiangqi } from '../../games/xiangqi/evaluate';
import {
  XIANGQI_COLS,
  XIANGQI_ROWS,
  xiangqiInCheck,
  xiangqiPieceAt,
  xiangqiRules,
  type XiangqiMove,
  type XiangqiPieceType,
  type XiangqiState,
} from '../../games/xiangqi/rules';
import type { BoardCellViewModel } from './BoardView';

export interface PlayLesson {
  readonly id: string;
  readonly initialState: unknown;
  readonly goal: string;
  readonly voiceKey: string;
  readonly successPredicate: (state: unknown) => boolean;
  readonly successMovePredicate?: (
    beforeState: unknown,
    move: unknown,
    afterState: unknown,
  ) => boolean;
}

export interface GameAdapter {
  readonly id: GameId;
  readonly rules: GameRules<unknown, unknown>;
  readonly lessons: readonly PlayLesson[];
  readonly evaluate: (state: unknown, perspective: Player) => number;
  readonly title: string;
  readonly boardLabel: string;
  readonly boardClassName: string;
  readonly rows: (state: unknown) => number;
  readonly cols: (state: unknown) => number;
  readonly requiresSelection: boolean;
  readonly canSelect?: (state: unknown) => boolean;
  readonly freeMessage: string;
  readonly legalMessage: string;
  readonly freeMessageForPlayer?: (player: Player) => string;
  readonly legalMessageForPlayer?: (player: Player) => string;
  readonly illegalMessage: string;
  readonly lessonControlLabel: string;
  readonly lessonControlGlyph: string;
  readonly lessonVoice: Readonly<Record<string, string>>;
  readonly turnLabel: (player: Player) => string;
  readonly statusMessage?: (state: unknown) => string | undefined;
  /** Board squares of a move, so a suggested move can be pointed out. */
  readonly movePositions?: (move: unknown) => { readonly from?: Position; readonly to: Position } | undefined;
  readonly hintDestination?: (state: unknown) => Position | undefined;
  readonly hintPosition?: (state: unknown) => Position | undefined;
  readonly stateFitsLesson: (state: unknown, lesson?: PlayLesson) => boolean;
  readonly cells: (
    session: GameSession<unknown, unknown>,
    showLegalMoves: boolean,
  ) => readonly BoardCellViewModel[];
  readonly moveAt: (state: unknown, selected: Position | null, position: Position) => unknown | undefined;
  readonly moveCandidatesAt?: (
    state: unknown,
    selected: Position | null,
    position: Position,
  ) => readonly unknown[];
  readonly promotionForMove?: (move: unknown) => ChessPromotion | undefined;
}

const CHESS_VIEW = {
  p: { white: '♙', black: '♟', name: '小兵' },
  r: { white: '♖', black: '♜', name: '城堡' },
  n: { white: '♘', black: '♞', name: '騎士' },
  b: { white: '♗', black: '♝', name: '主教' },
  q: { white: '♕', black: '♛', name: '皇后' },
  k: { white: '♔', black: '♚', name: '國王' },
} as const;

const XIANGQI_VIEW: Readonly<Record<XiangqiPieceType, {
  readonly first: string;
  readonly second: string;
  readonly name: string;
}>> = {
  general: { first: '帥', second: '將', name: '將帥' },
  advisor: { first: '仕', second: '士', name: '士' },
  elephant: { first: '相', second: '象', name: '象' },
  horse: { first: '傌', second: '馬', name: '馬' },
  rook: { first: '俥', second: '車', name: '車' },
  cannon: { first: '炮', second: '砲', name: '炮' },
  soldier: { first: '兵', second: '卒', name: '兵卒' },
};

const ANIMAL_VIEW: Readonly<Record<Animal, { glyph: string; name: string }>> = {
  rat: { glyph: '🐭鼠', name: '老鼠' },
  cat: { glyph: '🐱貓', name: '貓咪' },
  dog: { glyph: '🐶狗', name: '小狗' },
  wolf: { glyph: '🐺狼', name: '野狼' },
  leopard: { glyph: '🐆豹', name: '花豹' },
  tiger: { glyph: '🐯虎', name: '老虎' },
  lion: { glyph: '🦁獅', name: '獅子' },
  elephant: { glyph: '🐘象', name: '大象' },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPosition(value: unknown): value is Position {
  return isRecord(value) && Number.isInteger(value.row) && Number.isInteger(value.col);
}

function stateGuard<S, M>(rules: GameRules<S, M>, value: unknown): value is S {
  try {
    rules.deserialize(value);
    return true;
  } catch {
    return false;
  }
}

function makeStateRequirement<S, M>(
  id: GameId,
  rules: GameRules<S, M>,
): (state: unknown) => S {
  return (state) => {
    if (!stateGuard(rules, state)) throw new Error(`Invalid ${id} adapter state`);
    return state;
  };
}

function eraseRules<S, M>(
  id: GameId,
  rules: GameRules<S, M>,
  requireState: (state: unknown) => S,
  isMove: (value: unknown) => value is M,
): GameRules<unknown, unknown> {
  const requireMove = (move: unknown): M => {
    if (!isMove(move)) throw new Error(`Invalid ${id} adapter move`);
    return move;
  };
  return {
    id: rules.id,
    initialState: rules.initialState,
    currentPlayer: (state) => rules.currentPlayer(requireState(state)),
    legalMoves: (state) => rules.legalMoves(requireState(state)),
    isSameMove: (a, b) => rules.isSameMove(requireMove(a), requireMove(b)),
    applyMove: (state, move) => rules.applyMove(requireState(state), requireMove(move)),
    result: (state) => rules.result(requireState(state)),
    serialize: (state) => rules.serialize(requireState(state)),
    deserialize: (value) => rules.deserialize(value),
    playerAt: (state, position) => rules.playerAt(requireState(state), position),
  };
}

function asLessons<S>(lessons: readonly { id: string; initialState: S; goal: string; voiceKey: string; successPredicate: (state: S) => boolean }[]): readonly PlayLesson[] {
  return lessons as unknown as readonly PlayLesson[];
}

const requireReversiState = makeStateRequirement('reversi', reversiRules);
const requireGrapeState = makeStateRequirement('grape', grapeRules);
const requireMorrisState = makeStateRequirement('morris', morrisRules);
const requireJungleState = makeStateRequirement('jungle', jungleRules);
const requireCheckersState = makeStateRequirement('checkers', checkersRules);
const requireChessState = makeStateRequirement('chess', chessRules);
const requireXiangqiState = makeStateRequirement('xiangqi', xiangqiRules);

function samePosition(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col;
}

function checkersCoordAt(position: Position): string | undefined {
  return CHECKERS_COORDS.find((coord) => samePosition(toScreenPosition(coord), position));
}

function reversiCells(
  session: GameSession<unknown, unknown>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const state = requireReversiState(session.state);
  const legalMoves = showLegalMoves ? reversiRules.legalMoves(state) : [];
  return state.board.flatMap((row, rowIndex) => [...row].map((cell, colIndex) => ({
    position: { row: rowIndex, col: colIndex },
    piece: cell === 'B' ? 'black' as const : cell === 'W' ? 'white' as const : null,
    selected: session.selected?.row === rowIndex && session.selected.col === colIndex,
    legalDestination: legalMoves.some((move) => move.row === rowIndex && move.col === colIndex),
  })));
}

function jungleCells(
  session: GameSession<unknown, unknown>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const state = requireJungleState(session.state);
  const legal = showLegalMoves && session.selected
    ? jungleRules.legalMoves(state).filter((move) => (
      move.from.row === session.selected?.row && move.from.col === session.selected.col
    ))
    : [];
  return state.pieces.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
    const position = { row: rowIndex, col: colIndex };
    const terrain = state.terrain[rowIndex][colIndex];
    const ownerName = 'owner' in terrain ? (terrain.owner === 'first' ? '綠方' : '金方') : '';
    const terrainName = terrain.kind === 'water' ? '河流'
      : terrain.kind === 'trap' ? `${ownerName}陷阱`
        : terrain.kind === 'den' ? `${ownerName}獸穴` : '草地';
    const ownerMark = 'owner' in terrain ? (terrain.owner === 'first' ? '▲' : '▼') : '';
    const pieceView = piece ? ANIMAL_VIEW[piece.animal] : undefined;
    return {
      position,
      piece: null,
      pieceGlyph: pieceView?.glyph,
      pieceClassName: piece ? `animal-piece animal-${piece.player} toy-${piece.animal}` : undefined,
      label: piece
        ? `第 ${rowIndex + 1} 列第 ${colIndex + 1} 格，${piece.player === 'first' ? '綠方' : '金方'}${pieceView?.name}，${terrainName}`
        : `第 ${rowIndex + 1} 列第 ${colIndex + 1} 格，${terrainName}`,
      terrain: terrain.kind,
      terrainOwner: 'owner' in terrain ? terrain.owner : undefined,
      terrainCue: terrain.kind === 'water' ? '≋'
        : terrain.kind === 'trap' ? (terrain.owner === 'first' ? '△' : '▽')
          : terrain.kind === 'den' ? `⌂${ownerMark}` : undefined,
      selected: session.selected?.row === rowIndex && session.selected.col === colIndex,
      legalDestination: legal.some((move) => move.to.row === rowIndex && move.to.col === colIndex),
    };
  }));
}

function checkersCells(
  session: GameSession<unknown, unknown>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const state = requireCheckersState(session.state);
  const selectedCoord = session.selected ? checkersCoordAt(session.selected) : undefined;
  const legal = showLegalMoves && selectedCoord
    ? checkersRules.legalMoves(state).filter(({ from }) => from === selectedCoord)
    : [];
  return CHECKERS_COORDS.map((coord) => {
    const position = toScreenPosition(coord);
    const piece = state.pieces.find((candidate) => candidate.coord === coord);
    const playerName = piece?.player === 'first' ? '紅方' : '藍方';
    return {
      position,
      piece: null,
      pieceGlyph: piece?.player === 'first' ? '🔴' : piece?.player === 'second' ? '🔵' : undefined,
      pieceClassName: piece ? `checkers-marble checkers-marble-${piece.player}` : undefined,
      label: piece ? `${coord} 水波洞，${playerName}彩色玻璃珠` : `${coord} 水波洞，空位`,
      terrainCue: '◌',
      columnSpan: 2,
      selected: selectedCoord === coord,
      legalDestination: legal.some((move) => move.to === coord),
    };
  });
}

function chessCells(
  session: GameSession<unknown, unknown>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const state = requireChessState(session.state);
  const pieces = chessBoardPieces(state);
  const selectedSquare = session.selected ? positionToSquare(session.selected) : undefined;
  const legal = showLegalMoves && selectedSquare
    ? chessRules.legalMoves(state).filter((move) => move.from === selectedSquare)
    : [];
  const status = chessStatus(state);
  return Array.from({ length: 64 }, (_, index) => {
    const position = { row: Math.floor(index / 8), col: index % 8 };
    const square = positionToSquare(position)!;
    const piece = pieces.find((candidate) => candidate.square === square);
    const view = piece ? CHESS_VIEW[piece.type] : undefined;
    const player = piece?.color === 'w' ? 'first' : 'second';
    const sideName = player === 'first' ? '白方' : '黑方';
    const legalMoves = legal.filter((move) => move.to === square);
    const isCapture = legalMoves.length > 0 && piece !== undefined;
    return {
      position,
      piece: null,
      pieceGlyph: view ? (piece?.color === 'w' ? view.white : view.black) : undefined,
      pieceClassName: piece ? `chess-piece chess-piece-${player} toy-${piece.type}` : undefined,
      pieceSideCue: piece ? (player === 'first' ? '△' : '●') : undefined,
      label: piece ? `${square}，${sideName}${view?.name}棋` : `${square}，空格`,
      legalLabel: `可以走到這裡，${square}${piece ? `，吃掉${sideName}${view?.name}棋` : ' 空格'}`,
      selected: selectedSquare === square,
      legalDestination: legalMoves.length > 0,
      captureDestination: isCapture,
      checkedKing: (status === 'check' || status === 'checkmate')
        && piece?.type === 'k' && player === chessRules.currentPlayer(state),
      squareShade: (position.row + position.col) % 2 === 0 ? 'light' : 'dark',
    };
  });
}

function xiangqiPalaceLine(row: number, col: number): BoardCellViewModel['palaceLine'] {
  const palaceRow = row <= 2 ? row : row >= 7 ? row - 7 : -1;
  if (palaceRow < 0 || col < 3 || col > 5) return undefined;
  const palaceCol = col - 3;
  if (palaceRow === 1 && palaceCol === 1) return 'cross';
  if (palaceRow === palaceCol) return 'back';
  if (palaceRow + palaceCol === 2) return 'forward';
  return undefined;
}

function xiangqiCells(
  session: GameSession<unknown, unknown>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const state = requireXiangqiState(session.state);
  const legal = showLegalMoves && session.selected
    ? xiangqiRules.legalMoves(state).filter(({ from }) => samePosition(from, session.selected!))
    : [];
  const checked = xiangqiInCheck(state, state.turn);
  return Array.from({ length: XIANGQI_ROWS * XIANGQI_COLS }, (_, index) => {
    const position = { row: Math.floor(index / XIANGQI_COLS), col: index % XIANGQI_COLS };
    const piece = xiangqiPieceAt(state, position);
    const view = piece ? XIANGQI_VIEW[piece.type] : undefined;
    const sideName = piece?.player === 'first' ? '紅方' : '黑方';
    const legalMoves = legal.filter(({ to }) => samePosition(to, position));
    return {
      position,
      piece: null,
      pieceGlyph: piece && view ? view[piece.player] : undefined,
      pieceClassName: piece ? `xiangqi-piece xiangqi-piece-${piece.player}` : undefined,
      pieceSideCue: piece ? (piece.player === 'first' ? '○' : '◆') : undefined,
      label: piece
        ? `第 ${position.row + 1} 列第 ${position.col + 1} 路，${sideName}${piece.player === 'first' ? view?.first : view?.second}棋`
        : `第 ${position.row + 1} 列第 ${position.col + 1} 路，空位`,
      legalLabel: `可以走到這裡，第 ${position.row + 1} 列第 ${position.col + 1} 路${piece ? `，吃掉${sideName}${piece.player === 'first' ? view?.first : view?.second}棋` : ''}`,
      selected: session.selected ? samePosition(session.selected, position) : false,
      legalDestination: legalMoves.length > 0,
      captureDestination: legalMoves.length > 0 && piece !== undefined,
      checkedKing: checked && piece?.type === 'general' && piece.player === state.turn,
      palaceLine: xiangqiPalaceLine(position.row, position.col),
      riverBoundary: position.row === 4,
    };
  });
}

function boardMovePositions(move: unknown) {
  return isRecord(move) && isPosition(move.from) && isPosition(move.to)
    ? { from: move.from, to: move.to } : undefined;
}

const reversiAdapter: GameAdapter = {
  id: 'reversi',
  rules: eraseRules<ReversiState, ReversiMove>(
    'reversi', reversiRules, requireReversiState, isPosition,
  ),
  lessons: asLessons<ReversiState>(LESSONS.reversi as readonly ReversiLesson[]),
  evaluate: (state, perspective) => evaluateReversi(requireReversiState(state), perspective),
  title: '黑白竹谷棋局',
  boardLabel: '黑白棋棋盤',
  boardClassName: 'reversi-board',
  rows: (state) => requireReversiState(state).board.length,
  cols: (state) => requireReversiState(state).board.length,
  requiresSelection: false,
  freeMessage: '把棋放到珊瑚色的小果子上。',
  legalMessage: '試著把這顆棋放到亮亮的格子',
  illegalMessage: '這裡還不能放，看看珊瑚色的小果子。',
  lessonControlLabel: '拿起白棋找位置',
  lessonControlGlyph: '○',
  lessonVoice: {
    'lesson.reversi.pieces': '找到珊瑚色亮格，走一步把白棋翻成黑棋。',
    'lesson.reversi.moves-4': '拿起一顆白棋，找找看哪裡能把它夾住。',
    'lesson.reversi.mini-6': '找一條長長的線，一次翻過三顆棋。',
    'lesson.reversi.full-8': '輪流夾住棋子，讓棋盤長滿你的顏色。',
  },
  turnLabel: (player) => player === 'first' ? '黑棋輪到你' : '白棋輪到你',
  stateFitsLesson: (state, lesson) => {
    const size = requireReversiState(state).board.length;
    return !lesson || size === requireReversiState(lesson.initialState).board.length;
  },
  cells: reversiCells,
  movePositions: (move) => isPosition(move) ? { to: move } : undefined,
  moveAt: (_state, _selected, position) => position,
};

const jungleAdapter: GameAdapter = {
  id: 'jungle',
  rules: eraseRules<JungleState, JungleMove>(
    'jungle',
    jungleRules,
    requireJungleState,
    (move): move is JungleMove => isRecord(move) && isPosition(move.from) && isPosition(move.to),
  ),
  lessons: asLessons<JungleState>(LESSONS.jungle as readonly JungleLesson[]),
  evaluate: (state, perspective) => evaluateJungle(requireJungleState(state), perspective),
  title: '勇者草原棋局',
  boardLabel: '鬥獸棋棋盤',
  boardClassName: 'jungle-board',
  rows: (state) => { requireJungleState(state); return JUNGLE_ROWS; },
  cols: (state) => { requireJungleState(state); return JUNGLE_COLS; },
  requiresSelection: true,
  freeMessage: '先選一隻綠方動物，再走到亮亮的格子。',
  legalMessage: '亮亮的格子都可以走，河流、陷阱和獸穴都有記號。',
  illegalMessage: '這一步走不到，換一隻動物或看看亮亮的格子。',
  lessonControlLabel: '看看可以走的地方',
  lessonControlGlyph: '🐾',
  lessonVoice: {
    'lesson.jungle.pieces': '看看每隻動物的名字，再選一隻走走看。',
    'lesson.jungle.terrain': '波浪是河流，叉叉是陷阱，小屋是獸穴。',
    'lesson.jungle.mini': '老鼠、大象、獅子和老虎都有自己的本領。',
    'lesson.jungle.full': '走進對面的獸穴，或吃完對手的動物。',
  },
  turnLabel: (player) => player === 'first' ? '綠方輪到你' : '金方輪到你',
  movePositions: boardMovePositions,
  hintPosition: state => jungleRules.legalMoves(requireJungleState(state))[0]?.from,
  stateFitsLesson: (state) => {
    const candidate = requireJungleState(state);
    return candidate.pieces.length === JUNGLE_ROWS
      && candidate.pieces.every((row) => row.length === JUNGLE_COLS);
  },
  cells: jungleCells,
  moveAt: (_state, selected, position) => selected ? { from: selected, to: position } : undefined,
};

const checkersAdapter: GameAdapter = {
  id: 'checkers',
  rules: eraseRules<CheckersState, CheckersMove>(
    'checkers',
    checkersRules,
    requireCheckersState,
    (move): move is CheckersMove => isRecord(move)
      && typeof move.from === 'string' && typeof move.to === 'string',
  ),
  lessons: asLessons<CheckersState>(LESSONS.checkers as readonly CheckersLesson[]),
  evaluate: (state, perspective) => evaluateCheckers(requireCheckersState(state), perspective),
  title: '彩虹池塘棋局',
  boardLabel: '跳棋星形棋盤',
  boardClassName: 'checkers-board',
  rows: (state) => { requireCheckersState(state); return 17; },
  cols: (state) => { requireCheckersState(state); return 13; },
  requiresSelection: true,
  freeMessage: '先選一顆紅色玻璃珠，再跳進亮亮的水波洞。',
  legalMessage: '亮起來的水波洞都能到達，可以一步走，也可以連續跳。',
  freeMessageForPlayer: (player) => (
    `先選一顆${player === 'first' ? '紅色' : '藍色'}玻璃珠，再跳進亮亮的水波洞。`
  ),
  legalMessageForPlayer: (player) => (
    `${player === 'first' ? '紅方' : '藍方'}玻璃珠可以走到亮起來的水波洞。`
  ),
  illegalMessage: '這個水波洞還到不了，換一顆玻璃珠試試看。',
  lessonControlLabel: '看看可以到的水波洞',
  lessonControlGlyph: '🐸',
  lessonVoice: {
    'lesson.checkers.pieces': '紅珠和藍珠各有十顆，目標是對面的三角池。',
    'lesson.checkers.step': '選紅珠，再走到旁邊的一個水波洞。',
    'lesson.checkers.mini': '跨過旁邊的棋子，還能接著跳到更遠的水波洞。',
    'lesson.checkers.full': '把十顆玻璃珠都送進對面的三角池。',
  },
  turnLabel: (player) => player === 'first' ? '紅方輪到你' : '藍方輪到你',
  movePositions: (move) => {
    const { from, to } = move as CheckersMove;
    return { from: toScreenPosition(from), to: toScreenPosition(to) };
  },
  hintPosition: state => {
    const move = checkersRules.legalMoves(requireCheckersState(state))[0];
    return move && toScreenPosition(move.from);
  },
  stateFitsLesson: (state, lesson) => {
    const candidate = requireCheckersState(state);
    if (!candidate.pieces.every(({ coord }) => CHECKERS_COORDS.includes(coord))) return false;
    if (!lesson) return true;
    const expected = requireCheckersState(lesson.initialState);
    return (['first', 'second'] as const).every((player) => (
      candidate.pieces.filter((piece) => piece.player === player).length
      === expected.pieces.filter((piece) => piece.player === player).length
    ));
  },
  cells: checkersCells,
  moveAt: (_state, selected, position) => {
    const from = selected ? checkersCoordAt(selected) : undefined;
    const to = checkersCoordAt(position);
    return from && to ? { from, to } : undefined;
  },
};

const chessAdapter: GameAdapter = {
  id: 'chess',
  rules: eraseRules<ChessState, ChessMove>(
    'chess',
    chessRules,
    requireChessState,
    (move): move is ChessMove => isRecord(move)
      && typeof move.from === 'string' && typeof move.to === 'string'
      && (move.promotion === undefined
        || move.promotion === 'q' || move.promotion === 'r'
        || move.promotion === 'b' || move.promotion === 'n'),
  ),
  lessons: asLessons<ChessState>(LESSONS.chess as readonly ChessLesson[]),
  evaluate: (state, perspective) => evaluateChess(requireChessState(state), perspective),
  title: '城堡山谷棋局',
  boardLabel: '西洋棋城堡棋盤',
  boardClassName: 'chess-board',
  rows: (state) => { requireChessState(state); return 8; },
  cols: (state) => { requireChessState(state); return 8; },
  requiresSelection: true,
  freeMessage: '先選一位白方城堡夥伴，再走到亮起來的石板。',
  legalMessage: '亮石板是合法落點，帶劍外框代表可以吃棋。',
  freeMessageForPlayer: (player) => (
    `先選一位${player === 'first' ? '白方△' : '黑方●'}城堡夥伴，再走到亮起來的石板。`
  ),
  legalMessageForPlayer: (player) => (
    `${player === 'first' ? '白方△' : '黑方●'}可以走到亮石板，帶劍外框代表可以吃棋。`
  ),
  illegalMessage: '這一步會讓國王遇到危險，請看看亮起來的石板。',
  lessonControlLabel: '看看合法的城堡石板',
  lessonControlGlyph: '🦉',
  lessonVoice: {
    'lesson.chess.pieces': '看看六種不同形狀，每一位城堡夥伴都有自己的走法。',
    'lesson.chess.moves': '選一位夥伴，再找亮起來的石板。',
    'lesson.chess.mini': '先守護國王，再找機會向對方國王將軍。',
    'lesson.chess.full': '帶領完整城堡隊伍，讓對方國王無路可走。',
  },
  turnLabel: (player) => player === 'first' ? '白方輪到你' : '黑方輪到你',
  statusMessage: (state) => {
    const status = chessStatus(requireChessState(state));
    return status === 'check' ? '國王被將軍了！只走能保護國王的亮石板。' : undefined;
  },
  movePositions: (move) => {
    const { from, to } = move as ChessMove;
    return { from: squareToPosition(from), to: squareToPosition(to) };
  },
  hintPosition: (state) => {
    const move = chessRules.legalMoves(requireChessState(state))[0];
    return move ? squareToPosition(move.from) : undefined;
  },
  stateFitsLesson: (state) => {
    requireChessState(state);
    return true;
  },
  cells: chessCells,
  moveAt: (state, selected, position) => {
    if (!selected) return undefined;
    const from = positionToSquare(selected);
    const to = positionToSquare(position);
    if (!from || !to) return undefined;
    const moves = chessRules.legalMoves(requireChessState(state)).filter((move) => (
      move.from === from && move.to === to
    ));
    return moves.length === 1 ? moves[0] : undefined;
  },
  moveCandidatesAt: (state, selected, position) => {
    if (!selected) return [];
    const from = positionToSquare(selected);
    const to = positionToSquare(position);
    if (!from || !to) return [];
    return chessRules.legalMoves(requireChessState(state)).filter((move) => (
      move.from === from && move.to === to
    ));
  },
  promotionForMove: (move) => isRecord(move) && (
    move.promotion === 'q' || move.promotion === 'r'
    || move.promotion === 'b' || move.promotion === 'n'
  ) ? move.promotion : undefined,
};

const xiangqiAdapter: GameAdapter = {
  id: 'xiangqi',
  rules: eraseRules<XiangqiState, XiangqiMove>(
    'xiangqi',
    xiangqiRules,
    requireXiangqiState,
    (move): move is XiangqiMove => isRecord(move) && isPosition(move.from) && isPosition(move.to),
  ),
  lessons: asLessons<XiangqiState>(LESSONS.xiangqi as readonly XiangqiLesson[]),
  evaluate: (state, perspective) => evaluateXiangqi(requireXiangqiState(state), perspective),
  title: '將軍竹林象棋局',
  boardLabel: '象棋楚河漢界棋盤',
  boardClassName: 'xiangqi-board',
  rows: (state) => { requireXiangqiState(state); return XIANGQI_ROWS; },
  cols: (state) => { requireXiangqiState(state); return XIANGQI_COLS; },
  requiresSelection: true,
  freeMessage: '先選一枚紅方○棋子，再走到亮起來的棋點。',
  legalMessage: '竹葉亮點是合法落點，帶劍外框代表可以吃棋。',
  freeMessageForPlayer: (player) => (
    `先選一枚${player === 'first' ? '紅方○' : '黑方◆'}棋子，再走到亮起來的棋點。`
  ),
  legalMessageForPlayer: (player) => (
    `${player === 'first' ? '紅方○' : '黑方◆'}可以走到竹葉亮點，帶劍外框代表可以吃棋。`
  ),
  illegalMessage: '這一步會讓將帥遇到危險，請看看竹葉亮點。',
  lessonControlLabel: '看看合法的象棋落點',
  lessonControlGlyph: '🐘',
  lessonVoice: {
    'lesson.xiangqi.pieces': '看看紅方圓記號和黑方菱形記號，再選一枚棋走走看。',
    'lesson.xiangqi.moves': '車走直線，馬走日字，炮要隔一枚棋才能吃。',
    'lesson.xiangqi.mini': '守住自己的帥，再找一步能讓對方無路可走。',
    'lesson.xiangqi.full': '跨過楚河漢界，記得將和帥不能面對面。',
  },
  turnLabel: (player) => player === 'first' ? '紅方輪到你' : '黑方輪到你',
  statusMessage: (state) => xiangqiInCheck(
    requireXiangqiState(state), xiangqiRules.currentPlayer(requireXiangqiState(state)),
  ) ? `${xiangqiRules.currentPlayer(requireXiangqiState(state)) === 'first' ? '帥' : '將'}被將軍了！只能走解將的竹葉亮點。` : undefined,
  movePositions: boardMovePositions,
  hintPosition: (state) => xiangqiRules.legalMoves(requireXiangqiState(state))[0]?.from,
  stateFitsLesson: (state, lesson) => {
    const candidate = requireXiangqiState(state);
    if (!lesson) return true;
    const expected = requireXiangqiState(lesson.initialState);
    return (['first', 'second'] as const).every((player) => PIECE_TYPES.every((type) => (
      candidate.pieces.filter((piece) => piece.player === player && piece.type === type).length
      <= expected.pieces.filter((piece) => piece.player === player && piece.type === type).length
    )));
  },
  cells: xiangqiCells,
  moveAt: (_state, selected, position) => selected ? { from: selected, to: position } : undefined,
};

const PIECE_TYPES: readonly XiangqiPieceType[] = [
  'general', 'advisor', 'elephant', 'horse', 'rook', 'cannon', 'soldier',
];

export function gameAdapterFor(
  gameId: GameId,
): GameAdapter {
  if (gameId === 'grape') return grapeAdapter;
  if (gameId === 'morris') return morrisAdapter;
  if (gameId === 'xiangqi') return xiangqiAdapter;
  if (gameId === 'chess') return chessAdapter;
  if (gameId === 'jungle') return jungleAdapter;
  if (gameId === 'checkers') return checkersAdapter;
  return reversiAdapter;
}

const grapeAdapter: GameAdapter = {
  id: 'grape',
  rules: eraseRules<GrapeState, GrapeMove>('grape', grapeRules, requireGrapeState, isGrapeMove),
  lessons: asLessons(LESSONS.grape),
  evaluate: (state, player) => evaluateGrape(requireGrapeState(state), player),
  title: '葡萄小園棋局', boardLabel: '葡萄棋棋盤', boardClassName: 'grape-board',
  rows: () => 5, cols: () => 5, requiresSelection: false,
  freeMessage: '點選 1～3 顆相連成直線的葡萄，再摘下來。最後一顆要留心喔！',
  legalMessage: '橫線、直線、斜線都可以，中間不能有空位。',
  illegalMessage: '一次摘 1～3 顆，要相連成一直線喔。',
  lessonControlLabel: '聽聽摘葡萄的規則', lessonControlGlyph: '🍇',
  lessonVoice: {
    'lesson.grape.pieces': '點選一顆葡萄，再按摘下葡萄。',
    'lesson.grape.line': '找三顆相連成一直線的葡萄，一起摘下來。',
    'lesson.grape.mini': '輪流摘葡萄，記得摘到最後一顆的人輸。',
    'lesson.grape.full': '從十五顆葡萄開始，和夥伴完成一局。',
  },
  turnLabel: player => player === 'first' ? '一號小棋手輪到你' : '二號小棋手輪到你',
  stateFitsLesson: (state, lesson) => {
    const candidate = requireGrapeState(state);
    return !lesson || candidate.remaining.every(i => requireGrapeState(lesson.initialState).remaining.includes(i));
  },
  cells: () => [], moveAt: () => undefined,
};

function morrisHint(s: unknown) {
  const state = requireMorrisState(s);
  const legal = morrisRules.legalMoves(state);
  return legal.find(m => morrisRules.result(morrisRules.applyMove(state, m)).winner === state.turn) ?? legal[0];
}

const morrisAdapter: GameAdapter = {
  id: 'morris', rules: eraseRules<MorrisState, MorrisMove>('morris', morrisRules, requireMorrisState, isMorrisMove),
  lessons: asLessons(LESSONS.morris), evaluate: (s, p) => evaluateMorris(requireMorrisState(s), p),
  title: '三子花園棋局', boardLabel: '三子棋棋盤', boardClassName: 'morris-board',
  rows: () => 3, cols: () => 3, requiresSelection: true,
  canSelect: s => !isMorrisPlacement(requireMorrisState(s)),
  freeMessage: '點空點放棋。每人三顆放完後，再沿線走一步。先連成三顆就贏！',
  legalMessage: '先放三顆；放完後，點自己的棋，再點沿線相鄰的空點。',
  illegalMessage: '放子時要點空點；移動時要先選自己的棋，再走到沿線相鄰的空點。',
  lessonControlLabel: '聽聽三子棋規則', lessonControlGlyph: '○ △',
  lessonVoice: Object.fromEntries(LESSONS.morris.map(l => [l.voiceKey, l.goal])),
  turnLabel: p => p === 'first' ? '紅圈輪到你' : '藍三角輪到你',
  statusMessage: s => isMorrisPlacement(requireMorrisState(s)) ? '輪流放子，每人三顆。點一個空點。' : '棋子放好了！先點自己的棋，再沿線移到相鄰空點。',
  movePositions: (move) => {
    const { from, to } = move as MorrisMove;
    const at = (point: number) => ({ row: Math.floor(point / 3), col: point % 3 });
    return { from: from === undefined ? undefined : at(from), to: at(to) };
  },
  hintPosition: s => {
    const from = morrisHint(s)?.from;
    return from === undefined ? undefined : { row: Math.floor(from / 3), col: from % 3 };
  },
  hintDestination: s => {
    const to = morrisHint(s)?.to;
    return to === undefined ? undefined : { row: Math.floor(to / 3), col: to % 3 };
  },
  stateFitsLesson: (s, lesson) => {
    const state = requireMorrisState(s);
    return !lesson || state.trail[0] === requireMorrisState(lesson.initialState).trail[0];
  },
  cells: (session, showLegalMoves) => {
    const state = requireMorrisState(session.state);
    const selected = session.selected ? session.selected.row * 3 + session.selected.col : undefined;
    const legal = morrisRules.legalMoves(state).filter(m => m.from === selected || isMorrisPlacement(state));
    return state.board.map((piece, i) => {
      const place = `第 ${Math.floor(i / 3) + 1} 列第 ${i % 3 + 1} 點`;
      return {position: {row: Math.floor(i / 3), col: i % 3}, piece: null,
        pieceGlyph: piece === 'first' ? '○' : piece === 'second' ? '△' : undefined,
        pieceClassName: `morris-piece morris-piece--${piece}`,
        label: `${place}，${piece === 'first' ? '紅圈' : piece === 'second' ? '藍三角' : '空點'}`,
        legalLabel: `${place}，可以${isMorrisPlacement(state) ? '放棋' : '走到這裡'}`,
        selected: selected === i, legalDestination: showLegalMoves && legal.some(m => m.to === i)};
    });
  },
  moveAt: (s, selected, p) => {
    const state = requireMorrisState(s);
    const from = selected ? selected.row * 3 + selected.col : undefined;
    return morrisRules.legalMoves(state).find(m => m.to === p.row * 3 + p.col && (isMorrisPlacement(state) || m.from === from));
  },
};
