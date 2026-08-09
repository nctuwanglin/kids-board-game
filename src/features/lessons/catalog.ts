import type { ReversiMove, ReversiState } from '../../games/reversi/rules';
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

export type GameLessonId = ReversiLessonId | JungleLessonId;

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
    goal: '認識黑棋和白棋',
    voiceKey: 'lesson.reversi.pieces',
    successPredicate: (state) => {
      const counts = countReversiDiscs(state);
      return counts.first > 0 && counts.second > 0;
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

export const LESSONS = {
  reversi: reversiLessons,
  jungle: jungleLessons,
} as const;
