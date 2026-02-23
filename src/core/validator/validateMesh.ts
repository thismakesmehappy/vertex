import { DIAGNOSTIC_CODES } from '../diagnostics/codes';
import type { Diagnostic, MeshData } from '../mesh/types';

type CountHint = {
  value: number | null;
  line: number | null;
};

function addDiagnostic(
  diagnostics: Diagnostic[],
  line: number,
  code: keyof typeof DIAGNOSTIC_CODES,
  severity: 'error' | 'warning',
  message: string
): void {
  diagnostics.push({ code: DIAGNOSTIC_CODES[code], severity, line, message });
}

function getFaceCount(mesh: MeshData): number {
  if (mesh.indices.length > 0) {
    return mesh.indices.length;
  }

  switch (mesh.primitive) {
    case 'points':
      return mesh.vertexRows.length;
    case 'triangles':
      return Math.floor(mesh.vertexRows.length / 3);
    case 'triangle_strip':
    case 'triangle_fan':
      return Math.max(0, mesh.vertexRows.length - 2);
    default:
      return 0;
  }
}

export function validateMesh(
  mesh: MeshData,
  diagnostics: Diagnostic[],
  vertexCountHint: CountHint,
  faceCountHint: CountHint
): void {
  if (vertexCountHint.value !== null && vertexCountHint.value !== mesh.vertexRows.length) {
    addDiagnostic(
      diagnostics,
      vertexCountHint.line ?? mesh.primitiveLine ?? 1,
      'HDR_INVALID_VALUE',
      'warning',
      `!vertex_count mismatch: expected ${vertexCountHint.value}, got ${mesh.vertexRows.length}`
    );
  }

  if (mesh.indices.length > 0) {
    const used = new Set<number>();
    for (let faceIndex = 0; faceIndex < mesh.indices.length; faceIndex += 1) {
      const triangle = mesh.indices[faceIndex];
      const faceLine = mesh.indexRowLines[faceIndex] ?? mesh.primitiveLine ?? 1;
      const zeroBased = triangle.map((v) => v - mesh.indexBase);

      if (new Set(zeroBased).size !== 3) {
        addDiagnostic(diagnostics, faceLine, 'GEO_DEGENERATE_FACE', 'error', `Degenerate face detected: ${triangle.join(' ')}`);
      }

      for (const index of zeroBased) {
        if (index < 0 || index >= mesh.vertexRows.length) {
          addDiagnostic(diagnostics, faceLine, 'GEO_INDEX_OUT_OF_RANGE', 'error', `Index out of range: ${index + mesh.indexBase}`);
        } else {
          used.add(index);
        }
      }
    }

    for (let vertexIndex = 0; vertexIndex < mesh.vertexRows.length; vertexIndex += 1) {
      if (!used.has(vertexIndex)) {
        const vertexLine = mesh.vertexRowLines[vertexIndex] ?? mesh.primitiveLine ?? 1;
        addDiagnostic(diagnostics, vertexLine, 'GEO_ORPHAN_VERTEX', 'warning', `Orphan vertex at index ${vertexIndex}`);
      }
    }
  } else {
    if (mesh.primitive === 'triangles' && mesh.vertexRows.length % 3 !== 0) {
      addDiagnostic(
        diagnostics,
        mesh.vertexRowLines[mesh.vertexRowLines.length - 1] ?? mesh.primitiveLine ?? 1,
        'GEO_PRIMITIVE_MISMATCH',
        'error',
        `Non-indexed triangles require row count divisible by 3, got ${mesh.vertexRows.length}`
      );
    }

    if ((mesh.primitive === 'triangle_strip' || mesh.primitive === 'triangle_fan') && mesh.vertexRows.length < 3) {
      addDiagnostic(
        diagnostics,
        mesh.primitiveLine ?? 1,
        'GEO_PRIMITIVE_MISMATCH',
        'error',
        `Non-indexed ${mesh.primitive} requires at least 3 vertices, got ${mesh.vertexRows.length}`
      );
    }
  }

  const actualFaceCount = getFaceCount(mesh);
  if (faceCountHint.value !== null && faceCountHint.value !== actualFaceCount) {
    addDiagnostic(
      diagnostics,
      faceCountHint.line ?? mesh.indexRowLines[mesh.indexRowLines.length - 1] ?? mesh.primitiveLine ?? 1,
      'HDR_INVALID_VALUE',
      'warning',
      `!face_count mismatch: expected ${faceCountHint.value}, got ${actualFaceCount}`
    );
  }

  const normalOffset = findAttributeOffset(mesh, 'normal3');
  if (normalOffset === -1) {
    return;
  }

  for (let rowIndex = 0; rowIndex < mesh.vertexRows.length; rowIndex += 1) {
    const row = mesh.vertexRows[rowIndex];
    const rowLine = mesh.vertexRowLines[rowIndex] ?? mesh.primitiveLine ?? 1;
    const nx = row[normalOffset];
    const ny = row[normalOffset + 1];
    const nz = row[normalOffset + 2];
    const magnitude = Math.sqrt(nx * nx + ny * ny + nz * nz);

    if (magnitude === 0) {
      addDiagnostic(diagnostics, rowLine, 'NRM_ZERO_VECTOR', 'error', 'Zero-length normal encountered');
      continue;
    }

    if (Math.abs(magnitude - 1) > 1e-3) {
      addDiagnostic(diagnostics, rowLine, 'NRM_NON_UNIT_NORMALIZED', 'warning', 'Non-unit normal will be normalized at runtime');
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
