import { parseObj } from '../importers/obj';
import { parseGltf } from '../importers/gltf';
import type { ParseResult } from '../mesh/types';
import { parseMesh, type ParseMeshOptions } from './parseMesh';
import type { MeshSourceFormat } from './sourceFormat';

export function parseByFormat(
  source: string,
  format: MeshSourceFormat,
  options?: ParseMeshOptions
): ParseResult {
  if (format === 'vtx') {
    return parseMesh(source, options);
  }
  if (format === 'obj') {
    return parseObj(source);
  }
  if (format === 'gltf') {
    return parseGltf(source);
  }
  return {
    mesh: {
      attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
      vertexRows: [],
      vertexRowLines: [],
      indices: [],
      indexRowLines: [],
      primitive: 'points',
      primitiveLine: 1,
      indexBase: 0,
      source
    },
    diagnostics: [
      {
        code: 'VTX-HDR-004',
        severity: 'error',
        line: 1,
        message: 'Unable to detect input format. Select VTX, OBJ, or glTF.'
      }
    ]
  };
}

