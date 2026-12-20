import type { GameId } from '../core/game/types';

export const GAME_CATALOG: readonly {
  id: GameId;
  name: string;
  gameName: string;
  guide: string;
  icon: string;
}[] = [
  { id: 'morris', name: '三子花園', gameName: '三子棋', guide: '小兔子', icon: '🌷' },
  { id: 'grape', name: '葡萄小園', gameName: '葡萄棋', guide: '小兔子', icon: '🍇' },
  { id: 'reversi', name: '黑白竹谷', gameName: '黑白棋', guide: '熊貓', icon: '🐼' },
  { id: 'jungle', name: '勇者草原', gameName: '鬥獸棋', guide: '獅子', icon: '🦁' },
  { id: 'checkers', name: '彩虹池塘', gameName: '跳棋', guide: '青蛙', icon: '🐸' },
  { id: 'xiangqi', name: '將軍竹林', gameName: '象棋', guide: '大象', icon: '🐘' },
  { id: 'chess', name: '城堡山谷', gameName: '西洋棋', guide: '貓頭鷹', icon: '🦉' },
] as const;
