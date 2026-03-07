import type { MeshData } from './types';

type ClusterAccumulator = {
  sums: number[];
  count: number;
  minLine: number;
};

function getVertex3Offset(mesh: MeshData): number {
  let offset = 0;
  for (const attribute of mesh.attributes) {
    if (attribute.name === 'vertex3') {
      return offset;
    }
    offset += attribute.components;
  }
  return -1;
}

function resolveValidTarget(vertexCount: number, targetVertexCount: number): number {
  if (vertexCount <= 0) {
    return 0;
  }
  if (!Number.isFinite(targetVertexCount)) {
    return vertexCount;
  }
  return Math.max(3, Math.min(vertexCount, Math.floor(targetVertexCount)));
}

export function simplifyMesh(mesh: MeshData, targetVertexCount: number): MeshData {
  const vertexCount = mesh.vertexRows.length;
  const validTarget = resolveValidTarget(vertexCount, targetVertexCount);
  if (vertexCount === 0 || validTarget >= vertexCount) {
    return mesh;
  }

  const vertex3Offset = getVertex3Offset(mesh);
  if (vertex3Offset < 0) {
    return mesh;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < vertexCount; i += 1) {
    const row = mesh.vertexRows[i];
    const x = row[vertex3Offset];
    const y = row[vertex3Offset + 1];
    const z = row[vertex3Offset + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const extentX = Math.max(maxX - minX, 1e-9);
  const extentY = Math.max(maxY - minY, 1e-9);
  const extentZ = Math.max(maxZ - minZ, 1e-9);
  const divisions = Math.max(2, Math.ceil(Math.cbrt(validTarget)));
  const cellSizeX = extentX / divisions;
  const cellSizeY = extentY / divisions;
  const cellSizeZ = extentZ / divisions;

  const clusterMap = new Map<string, number>();
  const clusters: ClusterAccumulator[] = [];
  const vertexToCluster: number[] = new Array(vertexCount);

  for (let vertexIndex = 0; vertexIndex < vertexCount; vertexIndex += 1) {
    const row = mesh.vertexRows[vertexIndex];
    const x = row[vertex3Offset];
    const y = row[vertex3Offset + 1];
    const z = row[vertex3Offset + 2];

    const gx = Math.max(0, Math.min(divisions - 1, Math.floor((x - minX) / cellSizeX)));
    const gy = Math.max(0, Math.min(divisions - 1, Math.floor((y - minY) / cellSizeY)));
    const gz = Math.max(0, Math.min(divisions - 1, Math.floor((z - minZ) / cellSizeZ)));
    const key = `${gx}|${gy}|${gz}`;

    let clusterIndex = clusterMap.get(key);
    if (clusterIndex === undefined) {
      clusterIndex = clusters.length;
      clusterMap.set(key, clusterIndex);
      clusters.push({
        sums: new Array(row.length).fill(0),
        count: 0,
        minLine: mesh.vertexRowLines[vertexIndex] ?? 1
      });
    }

    vertexToCluster[vertexIndex] = clusterIndex;
    const cluster = clusters[clusterIndex];
    cluster.count += 1;
    if ((mesh.vertexRowLines[vertexIndex] ?? 1) < cluster.minLine) {
      cluster.minLine = mesh.vertexRowLines[vertexIndex] ?? 1;
    }
    for (let componentIndex = 0; componentIndex < row.length; componentIndex += 1) {
      cluster.sums[componentIndex] += row[componentIndex];
    }
  }

  const reducedVertexRows: number[][] = clusters.map((cluster) => cluster.sums.map((sum) => sum / cluster.count));
  const reducedVertexRowLines: number[] = clusters.map((cluster) => cluster.minLine);
  const reducedIndices: number[][] = [];
  const reducedIndexRowLines: number[] = [];

  if (mesh.indices.length > 0) {
    const seen = new Set<string>();
    for (let faceIndex = 0; faceIndex < mesh.indices.length; faceIndex += 1) {
      const triangle = mesh.indices[faceIndex];
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
        continue;
      }
      const ra = vertexToCluster[a];
      const rb = vertexToCluster[b];
      const rc = vertexToCluster[c];
      if (new Set([ra, rb, rc]).size !== 3) {
        continue;
      }
      const key = `${ra}|${rb}|${rc}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      reducedIndices.push([ra, rb, rc]);
      reducedIndexRowLines.push(mesh.indexRowLines[faceIndex] ?? 1);
    }
  } else if (mesh.primitive === 'triangles' || mesh.primitive === 'triangle_strip' || mesh.primitive === 'triangle_fan') {
    const sourceTriangles: Array<{ a: number; b: number; c: number; line: number }> = [];
    if (mesh.primitive === 'triangles') {
      for (let i = 0; i + 2 < vertexCount; i += 3) {
        sourceTriangles.push({
          a: i,
          b: i + 1,
          c: i + 2,
          line: mesh.vertexRowLines[i] ?? 1
        });
      }
    } else if (mesh.primitive === 'triangle_strip') {
      for (let i = 0; i + 2 < vertexCount; i += 1) {
        sourceTriangles.push({
          a: i % 2 === 0 ? i : i + 1,
          b: i % 2 === 0 ? i + 1 : i,
          c: i + 2,
          line: mesh.vertexRowLines[i] ?? 1
        });
      }
    } else {
      for (let i = 1; i + 1 < vertexCount; i += 1) {
        sourceTriangles.push({
          a: 0,
          b: i,
          c: i + 1,
          line: mesh.vertexRowLines[0] ?? 1
        });
      }
    }

    const seen = new Set<string>();
    for (const triangle of sourceTriangles) {
      const ra = vertexToCluster[triangle.a];
      const rb = vertexToCluster[triangle.b];
      const rc = vertexToCluster[triangle.c];
      if (new Set([ra, rb, rc]).size !== 3) {
        continue;
      }
      const key = `${ra}|${rb}|${rc}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      reducedIndices.push([ra, rb, rc]);
      reducedIndexRowLines.push(triangle.line);
    }
  }

  return {
    attributes: mesh.attributes,
    vertexRows: reducedVertexRows,
    vertexRowLines: reducedVertexRowLines,
    indices: reducedIndices,
    indexRowLines: reducedIndexRowLines,
    primitive: reducedIndices.length > 0 ? 'triangles' : 'points',
    primitiveLine:
      reducedIndices.length > 0
        ? reducedIndexRowLines[0] ?? mesh.primitiveLine
        : reducedVertexRowLines[0] ?? mesh.primitiveLine,
    indexBase: reducedIndices.length > 0 ? 0 : mesh.indexBase,
    source: mesh.source
  };
}
