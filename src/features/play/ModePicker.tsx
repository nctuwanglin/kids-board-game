import { useState } from 'react';
import type { GameMode } from '../../core/game/types';
import type { NpcDifficulty } from '../../core/npc/search';
import { LESSONS, type GameLessonId } from '../lessons/catalog';

interface ModePickerProps {
  gameId?: 'reversi' | 'jungle' | 'checkers' | 'chess' | 'xiangqi';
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
    const catalogActivities = gameId === 'jungle'
      ? LESSONS.jungle
      : gameId === 'checkers' ? LESSONS.checkers
        : gameId === 'chess' ? LESSONS.chess
          : gameId === 'xiangqi' ? LESSONS.xiangqi : [];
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
          {gameId !== 'reversi' ? (
            <>
              {catalogActivities.map((lesson) => (
                <button
                  className={`activity-card ${gameId}-activity-card`}
                  type="button"
                  key={lesson.id}
                  onClick={() => onStart(pendingMode.mode, pendingMode.difficulty, lesson.id)}
                >
                  <span
                    aria-label={lesson.activity.cueLabel}
                    className={`activity-signature activity-signature--${lesson.id}`}
                    role="img"
                  >
                    {lesson.activity.pictogram}
                  </span>
                  <strong>{lesson.activity.title}</strong>
                  <small>{lesson.activity.detail}</small>
                </button>
              ))}
              {gameId === 'chess' && (
                <button
                  className="activity-card chess-activity-card"
                  type="button"
                  onClick={() => onStart(pendingMode.mode, pendingMode.difficulty)}
                >
                  <span aria-label="自由西洋棋盤圖" className="activity-signature" role="img">
                    ♙ ◇ ♟
                  </span>
                  <strong>8×8 自由對局</strong>
                  <small>不帶任務，自由完成一局標準西洋棋</small>
                </button>
              )}
              {gameId === 'xiangqi' && (
                <button
                  className="activity-card xiangqi-activity-card"
                  type="button"
                  onClick={() => onStart(pendingMode.mode, pendingMode.difficulty)}
                >
                  <span aria-label="自由象棋盤圖" className="activity-signature" role="img">
                    帥 ○　楚河漢界　◆ 將
                  </span>
                  <strong>9×10 自由對局</strong>
                  <small>不帶任務，自由完成一局正式象棋</small>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="activity-card"
                type="button"
                onClick={() => onStart(pendingMode.mode, pendingMode.difficulty, 'reversi-moves-4')}
              >
                <BoardPicture size={4} label="4×4 教學棋盤圖" />
                <strong>4×4 移動小教室</strong>
                <small>跟小兔子練習夾住白棋</small>
              </button>
              <button
                className="activity-card"
                type="button"
                onClick={() => onStart(pendingMode.mode, pendingMode.difficulty)}
              >
                <BoardPicture size={8} label="8×8 自由棋盤圖" />
                <strong>8×8 自由對局</strong>
                <small>在完整棋盤輪流下棋</small>
              </button>
            </>
          )}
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
          <span aria-hidden="true">{gameId === 'jungle' ? '🦁'
            : gameId === 'checkers' ? '🐸' : gameId === 'chess' ? '🦉'
              : gameId === 'xiangqi' ? '🐘' : '🐼'}</span>
          <strong>單人對森林夥伴</strong>
          <small>和{gameId === 'jungle' ? '獅子'
            : gameId === 'checkers' ? '青蛙' : gameId === 'chess' ? '貓頭鷹'
              : gameId === 'xiangqi' ? '大象' : '熊貓'}輪流下棋</small>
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
