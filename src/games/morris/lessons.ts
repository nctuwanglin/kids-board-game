import { createMorrisState, morrisRules, type MorrisMove, type MorrisState } from './rules';

export type MorrisLessonId = 'morris-pieces' | 'morris-step' | 'morris-line' | 'morris-full';
interface MorrisLesson {
  id: MorrisLessonId; initialState: MorrisState; goal: string; voiceKey: string;
  activity: {title: string; detail: string; pictogram: string; cueLabel: string};
  successPredicate: (state: MorrisState) => boolean;
  successMovePredicate: (before: MorrisState, move: MorrisMove, after: MorrisState) => boolean;
  nextLessonId?: MorrisLessonId;
}
const movementState = () => createMorrisState(['first', 'first', null, 'second', null, 'first', 'second', 'second', null]);
const valid = (before: MorrisState, move: MorrisMove, after: MorrisState) => morrisRules.legalMoves(before).some(m => morrisRules.isSameMove(m, move))
  && JSON.stringify(morrisRules.applyMove(before, move)) === JSON.stringify(after);

export const morrisLessons: readonly MorrisLesson[] = [
  {id: 'morris-pieces', initialState: morrisRules.initialState(), goal: '點一個空點，放下一顆紅圈', voiceKey: 'lesson.morris.pieces',
    activity: {title: '三子落子小教室', detail: '每人三顆，先練習放一顆', pictogram: '○ ○ ○', cueLabel: '三顆紅圈圖'},
    successPredicate: () => false, successMovePredicate: (b, m, a) => b.turn === 'first' && m.from === undefined && valid(b, m, a), nextLessonId: 'morris-step'},
  {id: 'morris-step', initialState: movementState(), goal: '點紅圈，再點沿線相鄰的空點', voiceKey: 'lesson.morris.step',
    activity: {title: '沿線走一步', detail: '放完三顆後，移動自己的棋子', pictogram: '○ → ◌', cueLabel: '相鄰移動圖'},
    successPredicate: () => false, successMovePredicate: (b, m, a) => b.turn === 'first' && m.from !== undefined && valid(b, m, a), nextLessonId: 'morris-line'},
  {id: 'morris-line', initialState: movementState(), goal: '把右邊的紅圈往上移，連成三顆', voiceKey: 'lesson.morris.line',
    activity: {title: '三子連線挑戰', detail: '找一步就能連成線的位置', pictogram: '○—○—○', cueLabel: '三子連線圖'},
    successPredicate: () => false, successMovePredicate: (b, m, a) => b.turn === 'first' && valid(b, m, a) && morrisRules.result(a).winner === 'first', nextLessonId: 'morris-full'},
  {id: 'morris-full', initialState: morrisRules.initialState(), goal: '先放子，再移動，完成一局三子棋', voiceKey: 'lesson.morris.full',
    activity: {title: '三子棋完整對局課', detail: '先連成橫、直或斜線就獲勝', pictogram: '○ △ ○', cueLabel: '完整三子棋圖'},
    successPredicate: () => false, successMovePredicate: (b, m, a) => valid(b, m, a) && morrisRules.result(a).status !== 'playing'},
];
