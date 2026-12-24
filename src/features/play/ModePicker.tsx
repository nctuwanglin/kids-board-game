import { useState } from 'react';
import type { GameMode } from '../../core/game/types';
import { currentDifficulty } from '../../core/npc/difficulty';
import type { NpcDifficulty } from '../../core/npc/search';
import { createDefaultAppData, type AppDataV1 } from '../../core/storage/schema';
import { LESSONS, type GameLessonId } from '../lessons/catalog';
import { getCompletedLessons, getUnlockedLessons } from '../lessons/progress';

type PlayableGameId = 'reversi' | 'jungle' | 'checkers' | 'chess' | 'xiangqi' | 'grape' | 'morris';

interface ModePickerProps {
  gameId?: PlayableGameId;
  gameName: string;
  data?: AppDataV1;
  onBack: () => void;
  onStart: (
    mode: GameMode,
    difficulty: NpcDifficulty,
    lessonId?: GameLessonId,
  ) => void;
}

const NPC_LEVELS: Readonly<Record<NpcDifficulty, {
  label: string;
  detail: string;
  cue: string;
  cueLabel: string;
}>> = {
  practice: {
    label: '一起練習', detail: '小兔子會慢慢陪你想', cue: '🌱', cueLabel: '練習樹苗',
  },
  thinking: {
    label: '動動腦', detail: '森林夥伴會認真想一步', cue: '🌰', cueLabel: '思考松果',
  },
  expert: {
    label: '小小高手', detail: '來一場更有挑戰的棋局', cue: '⛰', cueLabel: '高手山峰',
  },
};

type PendingMode = { mode: GameMode; difficulty: NpcDifficulty };

interface ActivityChoice {
  id: GameLessonId;
  title: string;
  detail: string;
  pictogram: string;
  cueLabel: string;
}

const REVERSI_ACTIVITIES: readonly ActivityChoice[] = [
  {
    id: 'reversi-pieces', title: '黑白棋子認識站', detail: '看清黑白棋，走一步把棋子翻面',
    pictogram: '● ○', cueLabel: '黑白棋子圖',
  },
  {
    id: 'reversi-moves-4', title: '4×4 移動小教室', detail: '跟小兔子練習夾住白棋',
    pictogram: '● ○ ●', cueLabel: '4×4 教學棋盤圖',
  },
  {
    id: 'reversi-mini-6', title: '6×6 三子翻面迷你局', detail: '找一條長線，一次翻過三顆棋',
    pictogram: '● ○ ○ ○ ●', cueLabel: '6×6 迷你棋盤圖',
  },
  {
    id: 'reversi-full-8', title: '8×8 完整對局課程', detail: '完成一局標準黑白棋',
    pictogram: '8×8 ●○', cueLabel: '8×8 完整課程棋盤圖',
  },
];

const FREE_ACTIVITIES: Readonly<Record<PlayableGameId, {
  title: string;
  detail: string;
  pictogram: string;
  cueLabel: string;
}>> = {
  reversi: {
    title: '8×8 自由對局', detail: '在完整棋盤輪流下棋', pictogram: '8×8 ●○', cueLabel: '8×8 自由棋盤圖',
  },
  grape: {
    title: '15 顆葡萄自由對局', detail: '輪流摘 1～3 顆，最後一顆留給對方', pictogram: '🍇', cueLabel: '自由葡萄棋盤圖',
  },
  morris: {
    title: '三子棋自由對局', detail: '各放三顆，再沿線移動，先連成線就獲勝', pictogram: '○ △ ○', cueLabel: '自由三子棋盤圖',
  },
  jungle: {
    title: '7×9 自由對局', detail: '不帶任務，自由完成一局鬥獸棋', pictogram: '鼠 ≋ 獅', cueLabel: '自由鬥獸棋盤圖',
  },
  checkers: {
    title: '121 洞自由對局', detail: '不帶任務，自由完成一局跳棋', pictogram: '🔴 ★ 🔵', cueLabel: '自由跳棋盤圖',
  },
  chess: {
    title: '8×8 自由對局', detail: '不帶任務，自由完成一局標準西洋棋', pictogram: '♙ ◇ ♟', cueLabel: '自由西洋棋盤圖',
  },
  xiangqi: {
    title: '9×10 自由對局', detail: '不帶任務，自由完成一局正式象棋', pictogram: '帥 ○　楚河漢界　◆ 將', cueLabel: '自由象棋盤圖',
  },
};

function lessonChoices(gameId: PlayableGameId): readonly ActivityChoice[] {
  if (gameId === 'reversi') return REVERSI_ACTIVITIES;
  const lessons = gameId === 'morris' ? LESSONS.morris : gameId === 'grape' ? LESSONS.grape : gameId === 'jungle' ? LESSONS.jungle
    : gameId === 'checkers' ? LESSONS.checkers
      : gameId === 'chess' ? LESSONS.chess : LESSONS.xiangqi;
  return lessons.map((lesson) => ({
    id: lesson.id,
    title: lesson.activity.title,
    detail: lesson.activity.detail,
    pictogram: lesson.activity.pictogram,
    cueLabel: lesson.activity.cueLabel,
  }));
}

export function ModePicker({
  gameId = 'reversi',
  gameName,
  data = createDefaultAppData(),
  onBack,
  onStart,
}: ModePickerProps) {
  const [showLevels, setShowLevels] = useState(false);
  const [pendingMode, setPendingMode] = useState<PendingMode | null>(null);
  const difficulty = currentDifficulty(data, gameId);
  const level = NPC_LEVELS[difficulty];

  if (pendingMode) {
    const choices = lessonChoices(gameId);
    const unlocked = new Set(getUnlockedLessons(data, gameId));
    const completed = new Set(getCompletedLessons(data, gameId));
    const nextLesson = choices.find(({ id }) => !completed.has(id));
    const free = FREE_ACTIVITIES[gameId];
    return (
      <main className={`mode-picker activity-picker scene-${gameId}`}>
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
        <p className="next-lesson-hint">
          <span
            aria-label={nextLesson ? '下一堂課路標' : '課程完成花圈'}
            className="next-lesson-cue"
            role="img"
          >
            {nextLesson ? '🚩' : '🌼'}
          </span>
          {nextLesson
            ? `先完成「${nextLesson.title}」，下一堂課就會亮起來。`
            : '四堂課都完成了，想重玩哪一堂都可以。'}
        </p>
        <section className="activity-options" aria-label={`選擇${gameName}活動`}>
          {choices.map((choice) => (
            <button
              className={`activity-card ${gameId}-activity-card`}
              disabled={!unlocked.has(choice.id)}
              type="button"
              key={choice.id}
              onClick={() => onStart(pendingMode.mode, pendingMode.difficulty, choice.id)}
            >
              <span
                aria-label={choice.cueLabel}
                className={`activity-signature activity-signature--${choice.id}`}
                role="img"
              >
                {choice.pictogram}
              </span>
              <strong>{choice.title}</strong>
              <small>{choice.detail}</small>
            </button>
          ))}
          <button
            className={`activity-card ${gameId}-activity-card`}
            type="button"
            onClick={() => onStart(pendingMode.mode, pendingMode.difficulty)}
          >
            <span aria-label={free.cueLabel} className="activity-signature" role="img">
              {free.pictogram}
            </span>
            <strong>{free.title}</strong>
            <small>{free.detail}</small>
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className={`mode-picker scene-${gameId}`}>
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
          <span aria-hidden="true">{gameId === 'grape' || gameId === 'morris' ? '🐰' : gameId === 'jungle' ? '🦁'
            : gameId === 'checkers' ? '🐸' : gameId === 'chess' ? '🦉'
              : gameId === 'xiangqi' ? '🐘' : '🐼'}</span>
          <strong>單人對森林夥伴</strong>
          <small>和{gameId === 'grape' || gameId === 'morris' ? '小兔子' : gameId === 'jungle' ? '獅子'
            : gameId === 'checkers' ? '青蛙' : gameId === 'chess' ? '貓頭鷹'
              : gameId === 'xiangqi' ? '大象' : '熊貓'}輪流下棋</small>
        </button>
        <button
          className="mode-card"
          type="button"
          aria-label="兩個人輪流玩"
          onClick={() => setPendingMode({ mode: 'local-two-player', difficulty })}
        >
          <span aria-hidden="true">🐰🐰</span>
          <strong>兩個人輪流玩</strong>
          <small>在同一個棋盤一起玩</small>
        </button>
      </section>

      {showLevels && (
        <section className="npc-levels" aria-label="森林夥伴難度">
          <h2>{data.settings.npcDifficulty === 'auto' ? '小兔子幫你選好了' : '家長已選好難度'}</h2>
          <p>{data.settings.npcDifficulty === 'auto'
            ? '這是剛剛好的挑戰，下一局才會調整。'
            : `每一局都用${level.label}。`}</p>
          <button
            className="level-button"
            type="button"
            onClick={() => setPendingMode({ mode: 'single', difficulty })}
          >
            <span className="level-cue" role="img" aria-label={level.cueLabel}>{level.cue}</span>
            <strong>{level.label}</strong>
            <small>{level.detail}</small>
          </button>
        </section>
      )}
    </main>
  );
}
