import { simplifyMesh } from '../core/mesh/simplify';
import type {
  SimplifyMeshWorkerMessage,
  SimplifyMeshWorkerRequest
} from './simplifyMesh.workerProtocol';

const scope = self as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<SimplifyMeshWorkerRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'simplify') {
    return;
  }

  const startTime = performance.now();
  try {
    const mesh = simplifyMesh(request.mesh, request.targetVertexCount);
    const message: SimplifyMeshWorkerMessage = {
      type: 'result',
      requestId: request.requestId,
      mesh,
      durationMs: Math.max(0, performance.now() - startTime)
    };
    scope.postMessage(message);
  } catch (error) {
    const message: SimplifyMeshWorkerMessage = {
      type: 'error',
      requestId: request.requestId,
      message: error instanceof Error ? error.message : 'Simplification failed.'
    };
    scope.postMessage(message);
  }
};
