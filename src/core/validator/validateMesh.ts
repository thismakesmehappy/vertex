import { DIAGNOSTIC_CODES } from '../diagnostics/codes';
import type { Diagnostic, MeshData } from '../mesh/types';

function addDiagnostic(
  diagnostics: Diagnostic[],
  line: number,
  code: keyof typeof DIAGNOSTIC_CODES,
  severity: 'error' | 'warning',
  message: string
): void {
  diagnostics.push({ code: DIAGNOSTIC_CODES[code], severity, line, message });
}

export function validateMesh(
  mesh: MeshData,
  diagnostics: Diagnostic[],
  vertexCountHint: number | null,
  faceCountHint: number | null
): void {
  if (vertexCountHint !== null && vertexCountHint !== mesh.vertexRows.length) {
    addDiagnostic(
      diagnostics,
      1,
      'HDR_INVALID_VALUE',
      'warning',
      `!vertex_count mismatch: expected ${vertexCountHint}, got ${mesh.vertexRows.length}`
    );
  }

  if (mesh.indices.length > 0) {
    const used = new Set<number>();
    for (const triangle of mesh.indices) {
      const zeroBased = triangle.map((v) => v - mesh.indexBase);

      if (new Set(zeroBased).size !== 3) {
        addDiagnostic(diagnostics, 1, 'GEO_DEGENERATE_FACE', 'error', `Degenerate face detected: ${triangle.join(' ')}`);
      }

      for (const index of zeroBased) {
        if (index < 0 || index >= mesh.vertexRows.length) {
          addDiagnostic(diagnostics, 1, 'GEO_INDEX_OUT_OF_RANGE', 'error', `Index out of range: ${index + mesh.indexBase}`);
        } else {
          used.add(index);
        }
      }
    }

    for (let i = 0; i < mesh.vertexRows.length; i += 1) {
      if (!used.has(i)) {
        addDiagnostic(diagnostics, 1, 'GEO_ORPHAN_VERTEX', 'warning', `Orphan vertex at index ${i}`);
      }
    }
  } else {
    if (mesh.primitive === 'triangles' && mesh.vertexRows.length % 3 !== 0) {
      addDiagnostic(
        diagnostics,
        1,
        'GEO_PRIMITIVE_MISMATCH',
        'error',
        `Non-indexed triangles require row count divisible by 3, got ${mesh.vertexRows.length}`
      );
    }

    if ((mesh.primitive === 'triangle_strip' || mesh.primitive === 'triangle_fan') && mesh.vertexRows.length < 3) {
      addDiagnostic(
        diagnostics,
        1,
        'GEO_PRIMITIVE_MISMATCH',
        'error',
        `Non-indexed ${mesh.primitive} requires at least 3 vertices, got ${mesh.vertexRows.length}`
      );
    }
  }

  if (faceCountHint !== null && faceCountHint !== mesh.indices.length) {
    addDiagnostic(
      diagnostics,
      1,
      'HDR_INVALID_VALUE',
      'warning',
      `!face_count mismatch: expected ${faceCountHint}, got ${mesh.indices.length}`
    );
  }

  const normalOffset = findAttributeOffset(mesh, 'normal3');
  if (normalOffset === -1) {
    return;
  }

  for (const row of mesh.vertexRows) {
    const nx = row[normalOffset];
    const ny = row[normalOffset + 1];
    const nz = row[normalOffset + 2];
    const magnitude = Math.sqrt(nx * nx + ny * ny + nz * nz);

    if (magnitude === 0) {
      addDiagnostic(diagnostics, 1, 'NRM_ZERO_VECTOR', 'error', 'Zero-length normal encountered');
      continue;
    }

    if (Math.abs(magnitude - 1) > 1e-3) {
      addDiagnostic(diagnostics, 1, 'NRM_NON_UNIT_NORMALIZED', 'warning', 'Non-unit normal will be normalized at runtime');
    }
  }
}

function findAttributeOffset(mesh: MeshData, name: string): number {
  let cursor = 0;
  for (const attr of mesh.attributes) {
    if (attr.name === name) {
      return cursor;
    }
    cursor += attr.components;
  }
  return -1;
}
