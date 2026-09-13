import { computeNpcResponse } from '../../src/core/npc/engine';

// jsdom has no Worker. Only substitute the transport; run the real request handler.
// Real browser acceptance tests exercise Vite's actual Worker entry and isolation.
export class InProcessNpcWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  private stopped = false;
  postMessage(input: unknown) {
    void Promise.resolve().then(() => {
      if (!this.stopped) this.onmessage?.({data: computeNpcResponse(input)} as MessageEvent);
    });
  }
  terminate() { this.stopped = true; }
}
