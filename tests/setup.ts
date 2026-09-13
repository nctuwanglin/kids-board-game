import '@testing-library/jest-dom/vitest';
import { InProcessNpcWorker } from './helpers/npcWorker';

beforeEach(() => { vi.stubGlobal('Worker', InProcessNpcWorker); });
afterEach(() => { vi.unstubAllGlobals(); });
