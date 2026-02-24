import type { Diagnostic, MeshData, ParseResult } from '../../mesh/types';
import { validateMesh } from '../../validator/validateMesh';
import { sortDiagnostics } from './diagnostics';

export function createEmptyImportedMesh(source: string, indexBase: 0 | 1 = 0): MeshData {
  return {
    attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
    vertexRows: [],
    vertexRowLines: [],
    indices: [],
    indexRowLines: [],
    primitive: 'points',
    primitiveLine: 1,
    indexBase,
    source
  };
}

export function finalizeImportedResult(mesh: MeshData, diagnostics: Diagnostic[]): ParseResult {
  validateMesh(
    mesh,
    diagnostics,
    { value: null, line: null },
    { value: null, line: null }
  );
  sortDiagnostics(diagnostics);
  return { mesh, diagnostics };
}

export function buildImportedErrorResult(mesh: MeshData, diagnostics: Diagnostic[]): ParseResult {
  sortDiagnostics(diagnostics);
  return { mesh, diagnostics };
}
