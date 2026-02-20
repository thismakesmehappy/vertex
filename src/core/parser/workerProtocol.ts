import type { ParseResult } from '../mesh/types';
import type { ParseProgress } from './parseMesh';

export type ParseAction = 'load' | 'reload' | 'parse';

export interface ParseWorkerRequest {
  type: 'parse';
  requestId: number;
  source: string;
  action: ParseAction;
}

export interface ParseWorkerProgressMessage {
  type: 'progress';
  requestId: number;
  action: ParseAction;
  progress: ParseProgress;
}

export interface ParseWorkerResultMessage {
  type: 'result';
  requestId: number;
  action: ParseAction;
  source: string;
  result: ParseResult;
}

export interface ParseWorkerErrorMessage {
  type: 'error';
  requestId: number;
  action: ParseAction;
  message: string;
}

export type ParseWorkerMessage = ParseWorkerProgressMessage | ParseWorkerResultMessage | ParseWorkerErrorMessage;
