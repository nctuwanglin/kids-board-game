import { PROMPT_COPY, playPrompt } from '../../src/core/audio/audio';

class FakeUtterance {
  lang = '';
  voice: SpeechSynthesisVoice | null = null;

  constructor(readonly text: string) {}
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

const ready = (synth = speech()) => ({
  enabled: true,
  userInteracted: true,
  speechSynthesis: synth,
  createUtterance: (copy: string) => new FakeUtterance(copy) as SpeechSynthesisUtterance,
});

it('speaks fixed visible copy in zh-TW and cancels an obsolete prompt first', async () => {
  const synth = speech();

  await expect(playPrompt('choose-move', ready(synth))).resolves.toEqual({ status: 'played' });

  const utterance = vi.mocked(synth.speak).mock.calls[0]?.[0] as unknown as FakeUtterance;
  expect(utterance.text).toBe(PROMPT_COPY['choose-move']);
  expect(utterance.lang).toBe('zh-TW');
  expect(utterance.voice).toBe(zhVoice);
  expect(vi.mocked(synth.cancel).mock.invocationCallOrder[0])
    .toBeLessThan(vi.mocked(synth.speak).mock.invocationCallOrder[0] ?? 0);
});

it('never speaks before the first pointer or key interaction', async () => {
  const synth = speech();

  await expect(playPrompt('choose-move', { ...ready(synth), userInteracted: false }))
    .resolves.toEqual({ status: 'blocked' });

  expect(synth.cancel).not.toHaveBeenCalled();
  expect(synth.speak).not.toHaveBeenCalled();
});

it('returns disabled without touching speech when parent voice is off', async () => {
  const synth = speech();

  await expect(playPrompt('choose-move', { ...ready(synth), enabled: false }))
    .resolves.toEqual({ status: 'disabled' });

  expect(synth.cancel).not.toHaveBeenCalled();
  expect(synth.speak).not.toHaveBeenCalled();
});

it.each([
  ['speech synthesis', { ...ready(), speechSynthesis: undefined }],
  ['utterance constructor', { ...ready(), createUtterance: undefined }],
  ['Traditional Chinese voice', { ...ready(speech({ getVoices: () => [] })) }],
] as const)('returns missing when %s is unavailable', async (_label, dependencies) => {
  await expect(playPrompt('choose-move', dependencies)).resolves.toEqual({ status: 'missing' });
});

it('returns missing for a prompt outside the fixed visible-copy map', async () => {
  await expect(playPrompt('not-a-prompt' as 'choose-move', ready()))
    .resolves.toEqual({ status: 'missing' });
});

it('returns blocked without throwing when browser playback is rejected', async () => {
  const synth = speech({
    speak: () => { throw new DOMException('blocked', 'NotAllowedError'); },
  });

  await expect(playPrompt('choose-move', ready(synth))).resolves.toEqual({ status: 'blocked' });
});

it('cancels rapid prompts so the second visible prompt is the latest speech', async () => {
  const synth = speech();
  const dependencies = ready(synth);

  await playPrompt('choose-move', dependencies);
  await playPrompt('try-highlight', dependencies);

  expect(synth.cancel).toHaveBeenCalledTimes(2);
  expect(synth.speak).toHaveBeenCalledTimes(2);
  const latest = vi.mocked(synth.speak).mock.calls[1]?.[0] as unknown as FakeUtterance;
  expect(latest.text).toBe(PROMPT_COPY['try-highlight']);
  expect(vi.mocked(synth.cancel).mock.invocationCallOrder[1])
    .toBeLessThan(vi.mocked(synth.speak).mock.invocationCallOrder[1] ?? 0);
});
