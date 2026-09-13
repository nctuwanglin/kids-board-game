import { computeNpcResponse } from './engine';

self.onmessage = (event: MessageEvent<unknown>) => {
  self.postMessage(computeNpcResponse(event.data));
};
