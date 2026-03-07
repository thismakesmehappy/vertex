import type { MeshData } from '../core/mesh/types';

export type SimplifyMeshWorkerRequest = {
  type: 'simplify';
  requestId: number;
  mesh: MeshData;
  targetVertexCount: number;
};

export type SimplifyMeshWorkerResultMessage = {
  type: 'result';
  requestId: number;
  mesh: MeshData;
  durationMs: number;
};

export type SimplifyMeshWorkerErrorMessage = {
  type: 'error';
  requestId: number;
  message: string;
};

export type SimplifyMeshWorkerMessage = SimplifyMeshWorkerResultMessage | SimplifyMeshWorkerErrorMessage;
