import { isMorrisPlacement, morrisRules } from '../../games/morris/rules';

export function MorrisStatus({state: value}: {state: unknown}) {
  const state = morrisRules.deserialize(value);
  const placing = isMorrisPlacement(state);
  return <div className="morris-status">
    <strong aria-live="polite">{morrisRules.result(state).status !== 'playing' ? '棋局結束' : placing ? '先放子' : '沿線移動'}</strong>
    <p>{placing ? '每人放三顆，輪流點一個空點。' : '點自己的棋，再點沿線相鄰的空點。不能跳過棋子。'}</p>
    <p className="morris-reserve" aria-live="polite">○ 紅圈待放 {3 - state.board.filter(p => p === 'first').length} 顆　△ 藍三角待放 {3 - state.board.filter(p => p === 'second').length} 顆</p>
    <small>橫、直、斜連成三顆就贏。相同局面三次或 100 手未分勝負，算平手。</small>
  </div>;
}
