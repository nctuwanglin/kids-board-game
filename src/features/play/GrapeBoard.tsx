import { useEffect, useRef, useState } from 'react';
import { GRAPES, grapeRules, type GrapeMove, type GrapeState } from '../../games/grape/rules';

export function GrapeBoard({ state, disabled, rotated, hintCount, hintTake, onSelect, onIllegal, onMove }: {
  state: GrapeState; disabled: boolean; rotated: boolean; hintCount: number; hintTake?: readonly number[];
  onSelect?: () => void; onIllegal?: () => void;
  onMove: (move: GrapeMove) => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState({ id: -1, count: 0 });
  const previousHint = useRef(hintCount);
  const [notice, setNotice] = useState('點選葡萄，再按「摘下葡萄」。');
  const legal = grapeRules.legalMoves(state);
  const valid = legal.some(move => grapeRules.isSameMove(move, { take: selected }));
  useEffect(() => {
    if (previousHint.current === hintCount) return;
    previousHint.current = hintCount;
    if (disabled) return;
    setError({ id: -1, count: 0 });
    const take = hintTake ?? (legal.find(move => move.take.length < state.remaining.length) ?? legal[0])?.take;
    if (take) { setSelected([...take]); setNotice('亮起來的葡萄可以一起摘，最後一顆要留心喔！'); }
  }, [hintCount]);
  const toggle = (id: number) => {
    if (disabled) return;
    const next = selected.includes(id) ? selected.filter(i => i !== id) : [...selected, id];
    if (next.length && !legal.some(move => grapeRules.isSameMove(move, { take: next }))) {
      setError({ id, count: error.count + 1 });
      onIllegal?.();
    } else {
      setError({ id: -1, count: 0 });
      onSelect?.();
    }
    if (next.length > 3) { setNotice('一次最多摘 3 顆，點選亮葡萄可以取消。'); return; }
    setSelected(next);
    setNotice(next.length && !legal.some(move => grapeRules.isSameMove(move, { take: next }))
      ? '要排成一直線，中間不能隔著空位。' : '選好了，就按「摘下葡萄」。');
  };
  const feedback = (id: number) => {
    if (!error.count) return '';
    const parity = error.count % 2 ? 'odd' : 'even';
    if (error.id === id) return `shake-${parity}`;
    const previous = selected.filter(point => point !== error.id);
    return legal.some(move => move.take.includes(id) && previous.every(point => move.take.includes(point)))
      ? `flash-${parity}` : '';
  };
  return <div className="grape-play">
    <p className="grape-rules">每次摘 1～3 顆相連的直線葡萄。<strong>摘到最後一顆的人輸。</strong></p>
    <p aria-live="polite">還有 <strong>{state.remaining.length}</strong> 顆葡萄</p>
    <div className={`grape-board${rotated ? ' grape-board--rotated' : ''}`} role="group" aria-label="葡萄棋棋盤">
      {Array.from({ length: 5 }, (_, row) => <div className="grape-row" key={row}>
        {GRAPES.map((p, id) => p.row !== row ? null :
          <button key={id} type="button" className={`grape-point ${feedback(id)}${state.remaining.includes(id) ? '' : ' grape-point--empty'}`}
            aria-label={`第 ${row + 1} 排第 ${p.col + 1} 顆${state.remaining.includes(id) ? '葡萄' : '，已摘下'}`}
            aria-pressed={selected.includes(id)} disabled={disabled || !state.remaining.includes(id)} onClick={() => toggle(id)}>
            {state.remaining.includes(id) ? selected.includes(id) ? '✓' : '●' : '·'}
          </button>)}
      </div>)}
    </div>
    <p className="grape-notice" aria-live="polite">{notice}</p>
    <div className="grape-actions">
      <button type="button" disabled={disabled || selected.length === 0} onClick={() => setSelected([])}>重選</button>
      <button type="button" disabled={disabled || !valid} onClick={() => { if (!disabled && valid) onMove({ take: selected }); }}>摘下葡萄{selected.length ? `（${selected.length} 顆）` : ''}</button>
    </div>
  </div>;
}
