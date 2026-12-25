import { PROMPT_COPY, playPrompt } from '../../src/core/audio/audio';

class FakeUtterance extends EventTarget {
  lang = '';
  voice: SpeechSynthesisVoice | null = null;

  constructor(readonly text: string) {
    super();
  }

  start() { this.dispatchEvent(new Event('start')); }
  fail() { this.dispatchEvent(new Event('error')); }
}

const zhVoice = { lang: 'zh-TW', name: 'Taiwan voice' } as SpeechSynthesisVoice;

function speech(overrides: Partial<{
  cancel: () => void;
  getVoices: () => SpeechSynthesisVoice[];
  speak: (utterance: SpeechSynthesisUtterance) => void;
}> = {}) {
  return {
    cancel: vi.fn(),
    getVoices: vi.fn(() => [zhVoice]),
    speak: vi.fn(),
    ...overrides,
  };
}

function ready(synth = speech()) {
  const utterances: FakeUtterance[] = [];
  return {
    dependencies: {
      enabled: true,
      userInteracted: true,
      speechSynthesis: synth,
      createUtterance: (copy: string) => {
        const utterance = new FakeUtterance(copy);
        utterances.push(utterance);
        return utterance as unknown as SpeechSynthesisUtterance;
      },
    },
    utterances,
  };
}

it('reports played only after the latest utterance emits start', async () => {
  const synth = speech();
  const { dependencies, utterances } = ready(synth);
  let settled = false;

  const result = playPrompt('choose-move', dependencies);
  void result.then(() => { settled = true; });
  await Promise.resolve();

  expect(settled).toBe(false);
  const utterance = utterances[0]!;
  expect(utterance.text).toBe(PROMPT_COPY['choose-move']);
  expect(utterance.lang).toBe('zh-TW');
  expect(utterance.voice).toBe(zhVoice);
  expect(vi.mocked(synth.cancel).mock.invocationCallOrder[0])
    .toBeLessThan(vi.mocked(synth.speak).mock.invocationCallOrder[0] ?? 0);

  utterance.start();
  await expect(result).resolves.toEqual({ status: 'played' });
});

it('returns blocked and never speaks before the first pointer or key interaction', async () => {
  const synth = speech();
  const { dependencies } = ready(synth);

  await expect(playPrompt('choose-move', { ...dependencies, userInteracted: false }))
    .resolves.toEqual({ status: 'blocked' });

  expect(synth.cancel).not.toHaveBeenCalled();
  expect(synth.speak).not.toHaveBeenCalled();
});

it('returns disabled without touching speech when parent voice is off', async () => {
  const synth = speech();
  const { dependencies } = ready(synth);

  await expect(playPrompt('choose-move', { ...dependencies, enabled: false }))
    .resolves.toEqual({ status: 'disabled' });

  expect(synth.cancel).not.toHaveBeenCalled();
  expect(synth.speak).not.toHaveBeenCalled();
});

it.each([
  ['speech synthesis', () => ({ ...ready().dependencies, speechSynthesis: undefined })],
  ['utterance constructor', () => ({ ...ready().dependencies, createUtterance: undefined })],
] as const)('returns missing when %s is unavailable', async (_label, makeDependencies) => {
  await expect(playPrompt('choose-move', makeDependencies()))
    .resolves.toEqual({ status: 'missing' });
});

it('returns missing for a prompt outside the fixed visible-copy map', async () => {
  await expect(playPrompt('not-a-prompt' as 'choose-move', ready().dependencies))
    .resolves.toEqual({ status: 'missing' });
});

it('returns blocked without throwing when speak throws synchronously', async () => {
  const synth = speech({
    speak: () => { throw new DOMException('blocked', 'NotAllowedError'); },
  });

  await expect(playPrompt('choose-move', ready(synth).dependencies))
    .resolves.toEqual({ status: 'blocked' });
});

it('returns blocked when the utterance emits an asynchronous playback error', async () => {
  const { dependencies, utterances } = ready();
  const result = playPrompt('choose-move', dependencies);

  utterances[0]!.fail();

  await expect(result).resolves.toEqual({ status: 'blocked' });
});

it('settles a superseded prompt, ignores stale events, and only plays the latest start', async () => {
  const synth = speech();
  const { dependencies, utterances } = ready(synth);

  const first = playPrompt('choose-move', dependencies);
  const second = playPrompt('try-highlight', dependencies);

  await expect(first).resolves.toEqual({ status: 'blocked' });
  utterances[0]!.start();
  let secondSettled = false;
  void second.then(() => { secondSettled = true; });
  await Promise.resolve();
  expect(secondSettled).toBe(false);

  utterances[1]!.start();
  await expect(second).resolves.toEqual({ status: 'played' });
  expect(synth.cancel).toHaveBeenCalledTimes(2);
});

it('settles and cancels a pending utterance through the disposal API', async () => {
  const synth = speech();
  const { dependencies, utterances } = ready(synth);
  const pending = playPrompt('choose-move', dependencies);
  const audioModule = await import('../../src/core/audio/audio');
  const cancelPrompt = (audioModule as unknown as {
    cancelPrompt?: (speechSynthesis: typeof synth) => void;
  }).cancelPrompt;

  expect(cancelPrompt).toBeTypeOf('function');
  cancelPrompt?.(synth);
  await expect(pending).resolves.toEqual({ status: 'blocked' });
  utterances[0]!.start();
  expect(synth.cancel).toHaveBeenCalledTimes(2);
});

it('uses a bounded fallback when a browser never emits start or error', async () => {
  vi.useFakeTimers();
  const pending = playPrompt('choose-move', ready().dependencies);

  await vi.advanceTimersByTimeAsync(7_999);
  let settled = false;
  void pending.then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);

  await vi.advanceTimersByTimeAsync(1);
  await expect(pending).resolves.toEqual({ status: 'blocked' });
  vi.useRealTimers();
});

it('waits for voiceschanged and speaks once with the loaded voice', async () => {
  const voices: SpeechSynthesisVoice[] = [];
  const engine = Object.assign(new EventTarget(), speech({ getVoices: () => voices }));
  const { dependencies, utterances } = ready(engine);
  const result = playPrompt('choose-move', dependencies);
  expect(engine.speak).not.toHaveBeenCalled();
  voices.push(zhVoice);
  engine.dispatchEvent(new Event('voiceschanged'));
  expect(engine.speak).toHaveBeenCalledTimes(1);
  expect(utterances[0]?.voice).toBe(zhVoice);
  utterances[0]!.start();
  await expect(result).resolves.toEqual({ status: 'played' });
});

it('uses zh-TW when the voice list stays empty', async () => {
  vi.useFakeTimers();
  try {
    const engine = Object.assign(new EventTarget(), speech({ getVoices: () => [] }));
    const { dependencies, utterances } = ready(engine);
    const result = playPrompt('choose-move', dependencies);
    vi.advanceTimersByTime(350);
    expect(engine.speak).toHaveBeenCalledWith(expect.objectContaining({ lang: 'zh-TW' }));
    utterances[0]!.start();
    await expect(result).resolves.toEqual({ status: 'played' });
  } finally { vi.useRealTimers(); }
});
