import type { ReversiState } from '../../games/reversi/rules';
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
  readonly nextLessonId?: ReversiLessonId;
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

export const LESSONS = {
  reversi: reversiLessons,
} as const;
