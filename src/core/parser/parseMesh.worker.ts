/// <reference lib="webworker" />

import { parseMesh } from './parseMesh';
import type { ParseWorkerMessage, ParseWorkerRequest } from './workerProtocol';

self.onmessage = (event: MessageEvent<ParseWorkerRequest>) => {
  const message = event.data;
  if (!message || message.type !== 'parse') {
    return;
  }

  const { requestId, source, action } = message;

  try {
    const result = parseMesh(source, {
      onProgress: (progress) => {
        const progressMessage: ParseWorkerMessage = {
          type: 'progress',
          requestId,
          action,
          progress
        };
        self.postMessage(progressMessage);
      }
    });

    const doneMessage: ParseWorkerMessage = {
      type: 'result',
      requestId,
      action,
      source,
      result
    };
    self.postMessage(doneMessage);
  } catch (error) {
    const messageText = error instanceof Error ? error.message : 'Unknown parser worker error';
    const errorMessage: ParseWorkerMessage = {
      type: 'error',
      requestId,
      action,
      message: messageText
    };
    self.postMessage(errorMessage);
  }
};

export {};
