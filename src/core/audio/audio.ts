export const PROMPT_COPY = {
  'grape-legal': '每次摘一到三顆，相連成一直線，中間不能有空位。摘到最後一顆的人輸。',
  'morris-legal': '先放三顆；放完後，點自己的棋，再點沿線相鄰的空點。橫、直、斜連成三顆就贏！',
  'morris-illegal': '放子時要點空點；移動時要先選自己的棋，再走到沿線相鄰的空點。',
  'grape-illegal': '一次摘一到三顆，要相連成一直線喔。',
  'choose-move': '選一顆棋子，再看看亮亮的格子。',
  'choose-destination': '把棋子放到亮亮的格子。',
  'try-highlight': '試著把這顆棋放到亮亮的格子',
  'illegal-move': '這裡還不能放，看看珊瑚色的小果子。',
  'jungle-legal': '亮亮的格子都可以走，河流、陷阱和獸穴都有記號。',
  'jungle-illegal': '這一步走不到，換一隻動物或看看亮亮的格子。',
  'checkers-red-legal': '紅方玻璃珠可以走到亮起來的水波洞。',
  'checkers-blue-legal': '藍方玻璃珠可以走到亮起來的水波洞。',
  'checkers-illegal': '這個水波洞還到不了，換一顆玻璃珠試試看。',
  'chess-white-legal': '白方△可以走到亮石板，帶劍外框代表可以吃棋。',
  'chess-black-legal': '黑方●可以走到亮石板，帶劍外框代表可以吃棋。',
  'chess-illegal': '這一步會讓國王遇到危險，請看看亮起來的石板。',
  'xiangqi-red-legal': '紅方○可以走到竹葉亮點，帶劍外框代表可以吃棋。',
  'xiangqi-black-legal': '黑方◆可以走到竹葉亮點，帶劍外框代表可以吃棋。',
  'xiangqi-illegal': '這一步會讓將帥遇到危險，請看看竹葉亮點。',
  'npc-done': '森林夥伴下好囉，換你試試看。',
  'other-turn': '換另一位小棋手囉。',
  'rest-time': '玩得很專心，我們讓眼睛休息一下吧。',
} as const;

export type PromptKey = keyof typeof PROMPT_COPY;
export type AudioStatus = 'played' | 'disabled' | 'missing' | 'blocked';

type SpeechEngine = Pick<SpeechSynthesis, 'cancel' | 'getVoices' | 'speak'>;

interface PendingPrompt {
  readonly settle: (status: AudioStatus) => void;
}

const pendingPrompts = new WeakMap<SpeechEngine, PendingPrompt>();
// Some engines neither start nor error after accepting an utterance. Bound the fallback so callers
// never retain a promise forever while the visible coach copy remains available.
const PROMPT_EVENT_TIMEOUT_MS = 8_000;

export interface AudioDependencies {
  readonly enabled?: boolean;
  readonly userInteracted?: boolean;
  readonly speechSynthesis?: SpeechEngine;
  readonly createUtterance?: (copy: string) => SpeechSynthesisUtterance;
}

function browserSpeech(): SpeechEngine | undefined {
  return typeof globalThis.speechSynthesis === 'undefined'
    ? undefined
    : globalThis.speechSynthesis;
}

function browserUtterance(copy: string): SpeechSynthesisUtterance {
  return new SpeechSynthesisUtterance(copy);
}

function traditionalChineseVoice(voices: readonly SpeechSynthesisVoice[]) {
  return voices.find(({ lang }) => lang.toLowerCase().replace('_', '-') === 'zh-tw')
    ?? voices.find(({ lang }) => lang.toLowerCase().startsWith('zh'));
}

export async function playPrompt(
  key: PromptKey,
  dependencies: AudioDependencies = {},
): Promise<{ status: AudioStatus }> {
  if (dependencies.enabled === false) return { status: 'disabled' };
  if (!(key in PROMPT_COPY)) return { status: 'missing' };
  if (!dependencies.userInteracted) return { status: 'blocked' };

  const speech = dependencies.speechSynthesis ?? browserSpeech();
  const createUtterance = dependencies.createUtterance
    ?? (typeof globalThis.SpeechSynthesisUtterance === 'undefined' ? undefined : browserUtterance);
  if (!speech || !createUtterance) return { status: 'missing' };

  let utterance: SpeechSynthesisUtterance;
  try {
    const voice = traditionalChineseVoice(speech.getVoices());
    if (!voice) return { status: 'missing' };
    utterance = createUtterance(PROMPT_COPY[key]);
    utterance.lang = 'zh-TW';
    utterance.voice = voice;
  } catch {
    return { status: 'blocked' };
  }

  pendingPrompts.get(speech)?.settle('blocked');
  try {
    speech.cancel();
  } catch {
    return { status: 'blocked' };
  }

  return new Promise((resolve) => {
    let settled = false;
    const onStart = () => settle('played');
    const onError = () => settle('blocked');
    const timeout = window.setTimeout(() => settle('blocked'), PROMPT_EVENT_TIMEOUT_MS);
    const pending: PendingPrompt = {
      settle: (status) => settle(status),
    };
    const cleanup = () => {
      window.clearTimeout(timeout);
      utterance.removeEventListener('start', onStart);
      utterance.removeEventListener('error', onError);
      if (pendingPrompts.get(speech) === pending) pendingPrompts.delete(speech);
    };
    function settle(status: AudioStatus) {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ status });
    }

    try {
      utterance.addEventListener('start', onStart);
      utterance.addEventListener('error', onError);
      pendingPrompts.set(speech, pending);
      speech.speak(utterance);
    } catch {
      settle('blocked');
    }
  });
}

export function cancelPrompt(speech: SpeechEngine | undefined = browserSpeech()): void {
  if (!speech) return;
  pendingPrompts.get(speech)?.settle('blocked');
  try {
    speech.cancel();
  } catch {
    // Cancellation is best-effort; pending callers have already been settled safely.
  }
}
