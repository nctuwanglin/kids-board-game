import { useState } from 'react';
import type { GameMode } from '../../core/game/types';
import type { NpcDifficulty } from '../../core/npc/search';
import type { GameLessonId } from '../lessons/catalog';

interface ModePickerProps {
  gameId?: 'reversi' | 'jungle';
  gameName: string;
  onBack: () => void;
  onStart: (
    mode: GameMode,
    difficulty: NpcDifficulty,
    lessonId?: GameLessonId,
  ) => void;
}

const NPC_LEVELS: readonly {
  difficulty: NpcDifficulty;
  label: string;
  detail: string;
  cue: string;
  cueLabel: string;
}[] = [
  { difficulty: 'practice', label: '一起練習', detail: '小兔子會慢慢陪你想', cue: '🌱', cueLabel: '練習樹苗' },
  { difficulty: 'thinking', label: '動動腦', detail: '森林夥伴會認真想一步', cue: '🌰', cueLabel: '思考松果' },
  { difficulty: 'expert', label: '小小高手', detail: '來一場更有挑戰的棋局', cue: '⛰', cueLabel: '高手山峰' },
];

type PendingMode = { mode: GameMode; difficulty: NpcDifficulty };

function BoardPicture({ size, label }: { size: 4 | 7 | 8; label: string }) {
  return (
    <span
      aria-label={label}
      className={`activity-board-picture activity-board-picture--${size}`}
      role="img"
    >
      {Array.from({ length: size === 4 ? 16 : size === 7 ? 63 : 64 }, (_, index) => (
        <span key={index} />
      ))}
    </span>
  );
}

export function ModePicker({ gameId = 'reversi', gameName, onBack, onStart }: ModePickerProps) {
  const [showLevels, setShowLevels] = useState(false);
  const [pendingMode, setPendingMode] = useState<PendingMode | null>(null);

  if (pendingMode) {
    return (
      <main className="mode-picker activity-picker">
        <button className="quiet-button" type="button" onClick={() => setPendingMode(null)}>
          ← 重選玩法
        </button>
        <header className="mode-heading">
          <span aria-hidden="true" className="mode-rabbit">🐰</span>
          <div>
            <p>小兔子準備好了</p>
            <h1>今天想去哪一條棋路？</h1>
          </div>
        </header>
        <section className="activity-options" aria-label={`選擇${gameName}活動`}>
          <button
            className="activity-card"
            type="button"
            onClick={() => onStart(
              pendingMode.mode,
              pendingMode.difficulty,
              gameId === 'jungle' ? 'jungle-terrain' : 'reversi-moves-4',
            )}
          >
            <BoardPicture size={gameId === 'jungle' ? 7 : 4} label={gameId === 'jungle' ? '7×9 地形教學棋盤圖' : '4×4 教學棋盤圖'} />
            <strong>{gameId === 'jungle' ? '地形與跳河小教室' : '4×4 移動小教室'}</strong>
            <small>{gameId === 'jungle' ? '認識河流、陷阱和獸穴' : '跟小兔子練習夾住白棋'}</small>
          </button>
          <button
            className="activity-card"
            type="button"
            onClick={() => onStart(pendingMode.mode, pendingMode.difficulty)}
          >
            <BoardPicture size={gameId === 'jungle' ? 7 : 8} label={gameId === 'jungle' ? '7×9 完整棋盤圖' : '8×8 自由棋盤圖'} />
            <strong>{gameId === 'jungle' ? '7×9 完整對局' : '8×8 自由對局'}</strong>
            <small>{gameId === 'jungle' ? '帶八種動物走進對面獸穴' : '在完整棋盤輪流下棋'}</small>
          </button>
        </section>
      </main>
    );
  }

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
          <span aria-hidden="true">{gameId === 'jungle' ? '🦁' : '🐼'}</span>
          <strong>單人對森林夥伴</strong>
          <small>和{gameId === 'jungle' ? '獅子' : '熊貓'}輪流下棋</small>
        </button>
        <button
          className="mode-card"
          type="button"
          aria-label="兩個人輪流玩"
          onClick={() => setPendingMode({ mode: 'local-two-player', difficulty: 'practice' })}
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
              onClick={() => setPendingMode({ mode: 'single', difficulty: level.difficulty })}
            >
              <span className="level-cue" role="img" aria-label={level.cueLabel}>{level.cue}</span>
              <strong>{level.label}</strong>
              <small>{level.detail}</small>
            </button>
          ))}
        </section>
      )}
    </main>
  );
}
