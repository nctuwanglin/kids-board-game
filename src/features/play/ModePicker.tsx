import { useState } from 'react';
import type { GameMode } from '../../core/game/types';
import type { NpcDifficulty } from '../../core/npc/search';

interface ModePickerProps {
  gameName: string;
  onBack: () => void;
  onStart: (mode: GameMode, difficulty: NpcDifficulty) => void;
}

const NPC_LEVELS: readonly { difficulty: NpcDifficulty; label: string; detail: string }[] = [
  { difficulty: 'practice', label: '一起練習', detail: '小兔子會慢慢陪你想' },
  { difficulty: 'thinking', label: '動動腦', detail: '森林夥伴會認真想一步' },
  { difficulty: 'expert', label: '小小高手', detail: '來一場更有挑戰的棋局' },
];

export function ModePicker({ gameName, onBack, onStart }: ModePickerProps) {
  const [showLevels, setShowLevels] = useState(false);

  return (
    <main className="mode-picker">
      <button className="quiet-button" type="button" onClick={onBack}>← 回森林地圖</button>
      <header className="mode-heading">
        <span aria-hidden="true" className="mode-rabbit">🐰</span>
        <div>
          <p>小兔子陪你選</p>
          <h1>{gameName}要怎麼玩？</h1>
        </div>
      </header>

      <section className="mode-options" aria-label="選擇遊玩方式">
        <button
          className="mode-card"
          type="button"
          aria-label="單人對森林夥伴"
          aria-expanded={showLevels}
          onClick={() => setShowLevels(true)}
        >
          <span aria-hidden="true">🐼</span>
          <strong>單人對森林夥伴</strong>
          <small>和熊貓輪流下棋</small>
        </button>
        <button
          className="mode-card"
          type="button"
          aria-label="兩個人輪流玩"
          onClick={() => onStart('local-two-player', 'practice')}
        >
          <span aria-hidden="true">🐰🐰</span>
          <strong>兩個人輪流玩</strong>
          <small>在同一個棋盤一起玩</small>
        </button>
      </section>

      {showLevels && (
        <section className="npc-levels" aria-label="選擇森林夥伴難度">
          <h2>想和哪一位森林夥伴玩？</h2>
          {NPC_LEVELS.map((level) => (
            <button
              className="level-button"
              key={level.difficulty}
              type="button"
              onClick={() => onStart('single', level.difficulty)}
            >
              <strong>{level.label}</strong>
              <small>{level.detail}</small>
            </button>
          ))}
        </section>
      )}
    </main>
  );
}
