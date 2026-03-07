import type { AttributeDefinition, Diagnostic, MeshData, ParseResult } from '../mesh/types';
import { addImporterDiagnostic as addDiagnostic } from './shared/diagnostics';
import { finalizeImportedResult } from './shared/result';
import { forEachTriangleFan } from './shared/topology';

type ObjFaceVertex = {
  v: number;
  vn: number | null;
  line: number;
};

type ObjFace = {
  vertices: ObjFaceVertex[];
  line: number;
};

function parseNumberToken(value: string, line: number, diagnostics: Diagnostic[]): number | null {
  const normalized = value.replace(',', '.');
  if (/nan|inf/i.test(normalized) || /e/i.test(normalized)) {
    addDiagnostic(diagnostics, line, 'error', `Invalid numeric literal: ${value}`, 'PARSE_DISALLOWED_NUMERIC_LITERAL');
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    addDiagnostic(diagnostics, line, 'error', `Invalid numeric token: ${value}`, 'PARSE_INVALID_NUMBER');
    return null;
  }
  return parsed;
}

function resolveObjIndex(raw: number, count: number): number | null {
  if (!Number.isInteger(raw) || raw === 0) {
    return null;
  }
  if (raw > 0) {
    return raw;
  }
  const resolved = count + 1 + raw;
  return resolved > 0 ? resolved : null;
}

function parseFaceVertexToken(
  token: string,
  line: number,
  positionsCount: number,
  normalsCount: number,
  diagnostics: Diagnostic[]
): ObjFaceVertex | null {
  const [vToken, , vnToken] = token.split('/');
  if (!vToken) {
    addDiagnostic(diagnostics, line, 'error', `Invalid face token: ${token}`, 'PARSE_INVALID_NUMBER');
    return null;
  }

  const rawV = Number(vToken);
  const resolvedV = resolveObjIndex(rawV, positionsCount);
  if (!resolvedV) {
    addDiagnostic(diagnostics, line, 'error', `Invalid OBJ vertex index: ${vToken}`, 'GEO_INDEX_OUT_OF_RANGE');
    return null;
  }

  let resolvedVn: number | null = null;
  if (vnToken && vnToken.length > 0) {
    const rawVn = Number(vnToken);
    const candidate = resolveObjIndex(rawVn, normalsCount);
    if (!candidate) {
      addDiagnostic(diagnostics, line, 'error', `Invalid OBJ normal index: ${vnToken}`, 'GEO_INDEX_OUT_OF_RANGE');
      return null;
    }
    resolvedVn = candidate;
  }

  return {
    v: resolvedV,
    vn: resolvedVn,
    line
  };
}

export function parseObj(source: string): ParseResult {
  const diagnostics: Diagnostic[] = [];
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  const positions: number[][] = [];
  const normals: number[][] = [];
  const positionLines: number[] = [];
  const normalLines: number[] = [];
  const faces: ObjFace[] = [];
  const ignoredKeywords = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const lineNumber = index + 1;
    const raw = lines[index];
    const stripped = raw.includes('#') ? raw.slice(0, raw.indexOf('#')) : raw;
    const trimmed = stripped.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const tokens = trimmed.split(/\s+/);
    const keyword = tokens[0]?.toLowerCase() ?? '';

    if (keyword === 'v') {
      if (tokens.length < 4) {
        addDiagnostic(diagnostics, lineNumber, 'error', 'OBJ vertex row must provide 3 coordinates', 'PARSE_INVALID_TOKEN_COUNT');
        continue;
      }
      const x = parseNumberToken(tokens[1], lineNumber, diagnostics);
      const y = parseNumberToken(tokens[2], lineNumber, diagnostics);
      const z = parseNumberToken(tokens[3], lineNumber, diagnostics);
      if (x === null || y === null || z === null) {
        continue;
      }
      if (tokens.length > 4 && !ignoredKeywords.has('v-extra')) {
        ignoredKeywords.add('v-extra');
        addDiagnostic(diagnostics, lineNumber, 'warning', 'OBJ vertex extras are ignored (w/color data).');
      }
      positions.push([x, y, z]);
      positionLines.push(lineNumber);
      continue;
    }

    if (keyword === 'vn') {
      if (tokens.length < 4) {
        addDiagnostic(diagnostics, lineNumber, 'error', 'OBJ normal row must provide 3 values', 'PARSE_INVALID_TOKEN_COUNT');
        continue;
      }
      const nx = parseNumberToken(tokens[1], lineNumber, diagnostics);
      const ny = parseNumberToken(tokens[2], lineNumber, diagnostics);
      const nz = parseNumberToken(tokens[3], lineNumber, diagnostics);
      if (nx === null || ny === null || nz === null) {
        continue;
      }
      normals.push([nx, ny, nz]);
      normalLines.push(lineNumber);
      continue;
    }

    if (keyword === 'f') {
      if (tokens.length < 4) {
        addDiagnostic(diagnostics, lineNumber, 'error', 'OBJ face row must provide at least 3 vertices', 'PARSE_INVALID_TOKEN_COUNT');
        continue;
      }
      const parsedVertices: ObjFaceVertex[] = [];
      for (let i = 1; i < tokens.length; i += 1) {
        const parsed = parseFaceVertexToken(tokens[i], lineNumber, positions.length, normals.length, diagnostics);
        if (parsed) {
          parsedVertices.push(parsed);
        }
      }
      if (parsedVertices.length >= 3) {
        faces.push({ vertices: parsedVertices, line: lineNumber });
      }
      continue;
    }

    if (!ignoredKeywords.has(keyword)) {
      ignoredKeywords.add(keyword);
      addDiagnostic(
        diagnostics,
        lineNumber,
        'warning',
        `OBJ statement "${keyword}" is ignored in mesh-only mode.`
      );
    }
  }

  const hasFaces = faces.length > 0;
  const hasAnyNormals = faces.some((face) => face.vertices.some((vertex) => vertex.vn !== null));
  const hasMissingNormals = hasAnyNormals && faces.some((face) => face.vertices.some((vertex) => vertex.vn === null));
  if (hasMissingNormals) {
    const firstMissingLine = faces.find((face) => face.vertices.some((vertex) => vertex.vn === null))?.line ?? 1;
    addDiagnostic(
      diagnostics,
      firstMissingLine,
      'warning',
      'Some OBJ face vertices do not provide normals; missing normals were filled with 0 0 0.'
    );
  }

  const attributes: AttributeDefinition[] = [{ name: 'vertex3', components: 3, kind: 'float', known: true }];
  if (hasAnyNormals) {
    attributes.push({ name: 'normal3', components: 3, kind: 'float', known: true });
  }

  const vertexRows: number[][] = [];
  const vertexRowLines: number[] = [];
  const indices: number[][] = [];
  const indexRowLines: number[] = [];

  if (hasFaces) {
    const vertexMap = new Map<string, number>();

    function getRowIndex(faceVertex: ObjFaceVertex): number {
      const key = `${faceVertex.v}/${faceVertex.vn ?? 0}`;
      const existing = vertexMap.get(key);
      if (existing) {
        return existing;
      }

      const position = positions[faceVertex.v - 1];
      if (!position) {
        addDiagnostic(diagnostics, faceVertex.line, 'error', `OBJ vertex index out of range: ${faceVertex.v}`, 'GEO_INDEX_OUT_OF_RANGE');
        return 0;
      }

      const row: number[] = [position[0], position[1], position[2]];
      if (hasAnyNormals) {
        const normal = faceVertex.vn ? normals[faceVertex.vn - 1] : null;
        if (normal) {
          row.push(normal[0], normal[1], normal[2]);
        } else {
          row.push(0, 0, 0);
        }
      }

      const nextIndex = vertexRows.length + 1;
      vertexRows.push(row);
      vertexRowLines.push(positionLines[faceVertex.v - 1] ?? faceVertex.line);
      vertexMap.set(key, nextIndex);
      return nextIndex;
    }

    for (const face of faces) {
      forEachTriangleFan(face.vertices, (vertexA, vertexB, vertexC) => {
        const a = getRowIndex(vertexA);
        const b = getRowIndex(vertexB);
        const c = getRowIndex(vertexC);
        if (a > 0 && b > 0 && c > 0) {
          indices.push([a, b, c]);
          indexRowLines.push(face.line);
        }
      });
    }
  } else {
    for (let i = 0; i < positions.length; i += 1) {
      vertexRows.push([positions[i][0], positions[i][1], positions[i][2]]);
      vertexRowLines.push(positionLines[i] ?? 1);
    }
  }

  if (vertexRows.length === 0) {
    addDiagnostic(diagnostics, 1, 'error', 'OBJ source does not contain renderable vertex data.', 'HDR_MISSING_REQUIRED');
  }

  const mesh: MeshData = {
    attributes,
    vertexRows,
    vertexRowLines,
    indices,
    indexRowLines,
    primitive: hasFaces ? 'triangles' : 'points',
    primitiveLine: hasFaces ? indexRowLines[0] ?? 1 : vertexRowLines[0] ?? 1,
    indexBase: 1,
    source
  };

  return finalizeImportedResult(mesh, diagnostics);
}
