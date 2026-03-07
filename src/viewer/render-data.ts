import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { MeshData } from '../core/mesh/types';

type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';
type ColorMode = 'solid' | 'per-vertex' | 'normals';

export type RenderData = {
  geometry: BufferGeometry;
  primitive: 'mesh' | 'points';
  hasIndexedFaces: boolean;
  useVertexColor: boolean;
  positions: Float32Array;
  triangles: number[];
  vertexSourceLines: number[];
  faceSourceLines: number[];
  orphanVertexIndices: number[];
  degenerateFaceIndices: Array<[number, number, number]>;
  center: Vector3;
  radius: number;
};

type TriangleBuildResult = {
  triangles: number[];
  faceSourceLines: number[];
};

type BuildRenderDataOptions = {
  includeSourceLineData?: boolean;
  includeDebugAnalysis?: boolean;
};

function getAttributeOffset(mesh: MeshData, name: string): number {
  let cursor = 0;
  for (const attribute of mesh.attributes) {
    if (attribute.name === name) {
      return cursor;
    }
    cursor += attribute.components;
  }
  return -1;
}

function getColorOffset(mesh: MeshData): { offset: number; kind: 'int' | 'float' } | null {
  const candidates: Array<{ name: string; kind: 'int' | 'float' }> = [
    { name: 'color3f', kind: 'float' },
    { name: 'color4f', kind: 'float' },
    { name: 'color3i', kind: 'int' },
    { name: 'color4i', kind: 'int' }
  ];

  for (const candidate of candidates) {
    const offset = getAttributeOffset(mesh, candidate.name);
    if (offset !== -1) {
      return { offset, kind: candidate.kind };
    }
  }
  return null;
}

function getTriangles(mesh: MeshData, includeSourceLineData: boolean): TriangleBuildResult {
  const triangles: number[] = [];
  const faceSourceLines: number[] = [];
  const vertexCount = mesh.vertexRows.length;

  if (mesh.indices.length > 0) {
    for (let faceIndex = 0; faceIndex < mesh.indices.length; faceIndex += 1) {
      const triangle = mesh.indices[faceIndex];
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
        continue;
      }
      triangles.push(a, b, c);
      if (includeSourceLineData) {
        faceSourceLines.push(mesh.indexRowLines[faceIndex] ?? -1);
      }
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangles') {
    for (let i = 0; i + 2 < vertexCount; i += 3) {
      triangles.push(i, i + 1, i + 2);
      if (includeSourceLineData) {
        faceSourceLines.push(mesh.vertexRowLines[i] ?? -1);
      }
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangle_strip') {
    for (let i = 0; i + 2 < vertexCount; i += 1) {
      if (i % 2 === 0) {
        triangles.push(i, i + 1, i + 2);
      } else {
        triangles.push(i + 1, i, i + 2);
      }
      if (includeSourceLineData) {
        faceSourceLines.push(mesh.vertexRowLines[i] ?? -1);
      }
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangle_fan') {
    for (let i = 1; i + 1 < vertexCount; i += 1) {
      triangles.push(0, i, i + 1);
      if (includeSourceLineData) {
        faceSourceLines.push(mesh.vertexRowLines[0] ?? -1);
      }
    }
  }

  return { triangles, faceSourceLines };
}

export function buildRenderData(
  mesh: MeshData,
  handedness: HandednessMode,
  winding: WindingMode,
  shading: ShadingMode,
  colorMode: ColorMode,
  options?: BuildRenderDataOptions
): RenderData | null {
  const includeSourceLineData = options?.includeSourceLineData ?? true;
  const includeDebugAnalysis = options?.includeDebugAnalysis ?? true;
  const positionOffset = getAttributeOffset(mesh, 'vertex3');
  if (positionOffset === -1 || mesh.vertexRows.length === 0) {
    return null;
  }

  const normalOffset = getAttributeOffset(mesh, 'normal3');
  const colorDef = getColorOffset(mesh);
  const handednessScale = handedness === 'left-handed' ? -1 : 1;
  const colorModeResolved: ColorMode =
    colorMode === 'per-vertex' && colorDef
      ? 'per-vertex'
      : colorMode === 'normals' && normalOffset !== -1
        ? 'normals'
        : 'solid';

  const positions = new Float32Array(mesh.vertexRows.length * 3);
  const normals = normalOffset === -1 ? null : new Float32Array(mesh.vertexRows.length * 3);
  const colors = colorModeResolved === 'solid' ? null : new Float32Array(mesh.vertexRows.length * 3);

  for (let i = 0; i < mesh.vertexRows.length; i += 1) {
    const row = mesh.vertexRows[i];
    positions[i * 3] = row[positionOffset];
    positions[i * 3 + 1] = row[positionOffset + 1];
    positions[i * 3 + 2] = row[positionOffset + 2] * handednessScale;

    if (normals && normalOffset !== -1) {
      const nx = row[normalOffset];
      const ny = row[normalOffset + 1];
      const nz = row[normalOffset + 2] * handednessScale;
      const magnitude = Math.hypot(nx, ny, nz);
      const safeMagnitude = magnitude > 0 ? magnitude : 1;
      normals[i * 3] = nx / safeMagnitude;
      normals[i * 3 + 1] = ny / safeMagnitude;
      normals[i * 3 + 2] = nz / safeMagnitude;
    }

    if (colors) {
      if (colorModeResolved === 'per-vertex' && colorDef) {
        const scale = colorDef.kind === 'int' ? 255 : 1;
        colors[i * 3] = row[colorDef.offset] / scale;
        colors[i * 3 + 1] = row[colorDef.offset + 1] / scale;
        colors[i * 3 + 2] = row[colorDef.offset + 2] / scale;
      } else if (colorModeResolved === 'normals' && normalOffset !== -1) {
        const nx = row[normalOffset];
        const ny = row[normalOffset + 1];
        const nz = row[normalOffset + 2] * handednessScale;
        const magnitude = Math.hypot(nx, ny, nz);
        const safeMagnitude = magnitude > 0 ? magnitude : 1;
        colors[i * 3] = nx / safeMagnitude * 0.5 + 0.5;
        colors[i * 3 + 1] = ny / safeMagnitude * 0.5 + 0.5;
        colors[i * 3 + 2] = nz / safeMagnitude * 0.5 + 0.5;
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  if (colors) {
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }

  const orphanVertexIndices: number[] = [];
  const degenerateFaceIndices: Array<[number, number, number]> = [];
  const vertexSourceLines = includeSourceLineData
    ? mesh.vertexRows.map((_, index) => mesh.vertexRowLines[index] ?? -1)
    : [];
  if (includeDebugAnalysis && mesh.indices.length > 0) {
    const usedVertexIndices = new Set<number>();
    for (const triangle of mesh.indices) {
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      const isInRange =
        a >= 0 &&
        b >= 0 &&
        c >= 0 &&
        a < mesh.vertexRows.length &&
        b < mesh.vertexRows.length &&
        c < mesh.vertexRows.length;
      if (!isInRange) {
        continue;
      }
      usedVertexIndices.add(a);
      usedVertexIndices.add(b);
      usedVertexIndices.add(c);
      if (new Set([a, b, c]).size !== 3) {
        degenerateFaceIndices.push([a, b, c]);
      }
    }

    for (let vertexIndex = 0; vertexIndex < mesh.vertexRows.length; vertexIndex += 1) {
      if (!usedVertexIndices.has(vertexIndex)) {
        orphanVertexIndices.push(vertexIndex);
      }
    }
  }

  if (mesh.primitive === 'points' && mesh.indices.length === 0) {
    geometry.computeBoundingSphere();
    const fallbackSphere = geometry.boundingSphere;
    return {
      geometry,
      primitive: 'points',
      hasIndexedFaces: mesh.indices.length > 0,
      useVertexColor: Boolean(colors),
      positions,
      triangles: [],
      vertexSourceLines,
      faceSourceLines: [],
      orphanVertexIndices,
      degenerateFaceIndices,
      center: fallbackSphere ? fallbackSphere.center.clone() : new Vector3(0, 0, 0),
      radius: Math.max(fallbackSphere?.radius ?? 1, 0.001)
    };
  }

  const { triangles, faceSourceLines } = getTriangles(mesh, includeSourceLineData);
  const flipForHandedness = handedness === 'left-handed';
  const flipForWinding = winding === 'CW';
  const shouldFlip = flipForHandedness !== flipForWinding;

  if (shouldFlip) {
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      const tmp = triangles[i + 1];
      triangles[i + 1] = triangles[i + 2];
      triangles[i + 2] = tmp;
    }
  }

  geometry.setIndex(triangles);

  if (shading === 'smooth' && normals) {
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  } else if (shading !== 'unlit') {
    geometry.computeVertexNormals();
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const box = geometry.boundingBox ?? new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const center = box.getCenter(new Vector3());
  const radius = Math.max(geometry.boundingSphere?.radius ?? box.getSize(new Vector3()).length() * 0.5, 0.001);

  return {
    geometry,
    primitive: 'mesh',
    hasIndexedFaces: mesh.indices.length > 0,
    useVertexColor: Boolean(colors),
    positions,
    triangles,
    vertexSourceLines,
    faceSourceLines,
    orphanVertexIndices,
    degenerateFaceIndices,
    center,
    radius
  };
}

export function readPosition(positions: Float32Array, vertexIndex: number): [number, number, number] {
  const cursor = vertexIndex * 3;
  return [positions[cursor], positions[cursor + 1], positions[cursor + 2]];
}
