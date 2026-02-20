import type { DiagnosticCode } from '../diagnostics/codes';

export type PrimitiveMode = 'triangles' | 'triangle_strip' | 'triangle_fan' | 'points';

export interface AttributeDefinition {
  name: string;
  components: number;
  kind: 'float' | 'int';
  known: boolean;
}

export interface Diagnostic {
  code: DiagnosticCode;
  severity: 'error' | 'warning';
  line: number;
  column?: number;
  message: string;
  context?: string;
}

export interface MeshData {
  attributes: AttributeDefinition[];
  vertexRows: number[][];
  vertexRowLines: number[];
  indices: number[][];
  indexRowLines: number[];
  primitive: PrimitiveMode;
  primitiveLine: number;
  indexBase: 0 | 1;
  source: string;
}

export interface ParseResult {
  mesh: MeshData;
  diagnostics: Diagnostic[];
}
