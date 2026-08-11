const pwaMocks = vi.hoisted(() => ({
  registerSW: vi.fn(),
}));

vi.mock('virtual:pwa-register', () => ({ registerSW: pwaMocks.registerSW }));

import { registerPwa } from '../../src/core/pwa/registration';

beforeEach(() => {
  pwaMocks.registerSW.mockReset();
});

it('intercepts controller changes without reload and settles a requested update exactly once', async () => {
  const reload = vi.fn();
  const update = vi.fn(async () => undefined);
  let registrationOptions: Record<string, (() => void) | boolean> = {};
  pwaMocks.registerSW.mockImplementation((options) => {
    registrationOptions = options;
    return async () => {
      await update();
      const onNeedReload = registrationOptions.onNeedReload;
      if (typeof onNeedReload === 'function') onNeedReload();
      else reload();
    };
  });
  const onUpdateReady = vi.fn();
  const onUpdatePrepared = vi.fn();

  registerPwa({
    onUpdateReady,
    onOfflineReady: vi.fn(),
    onError: vi.fn(),
    onUpdatePrepared,
  } as never);
  await vi.waitFor(() => expect(pwaMocks.registerSW).toHaveBeenCalledTimes(1));

  expect(registrationOptions.onNeedReload).toBeTypeOf('function');
  (registrationOptions.onNeedRefresh as () => void)();
  const applyUpdate = onUpdateReady.mock.calls[0]?.[0] as () => Promise<void>;
  await applyUpdate();

  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith();
  expect(onUpdatePrepared).toHaveBeenCalledTimes(1);
  expect(reload).not.toHaveBeenCalled();
});
