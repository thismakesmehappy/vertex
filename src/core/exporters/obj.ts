import type { MeshData } from '../mesh/types';

function getAttributeOffset(mesh: MeshData, targetName: string): number {
  let cursor = 0;
  for (const attr of mesh.attributes) {
    if (attr.name === targetName) {
      return cursor;
    }
    cursor += attr.components;
  }
  return -1;
}

function formatObjNumber(value: number): string {
  return value.toFixed(6);
}

export function exportObj(mesh: MeshData): string {
  const positionOffset = getAttributeOffset(mesh, 'vertex3');
  if (positionOffset === -1) {
    return '';
  }

  const lines: string[] = [];
  for (const row of mesh.vertexRows) {
    const x = formatObjNumber(row[positionOffset]);
    const y = formatObjNumber(row[positionOffset + 1]);
    const z = formatObjNumber(row[positionOffset + 2]);
    lines.push(`v ${x} ${y} ${z}`);
  }

  if (mesh.indices.length > 0) {
    for (const triangle of mesh.indices) {
      const a = triangle[0] - mesh.indexBase + 1;
      const b = triangle[1] - mesh.indexBase + 1;
      const c = triangle[2] - mesh.indexBase + 1;
      lines.push(`f ${a} ${b} ${c}`);
    }
  } else if (mesh.primitive === 'triangles') {
    for (let i = 0; i < mesh.vertexRows.length; i += 3) {
      const a = i + 1;
      const b = i + 2;
      const c = i + 3;
      if (c <= mesh.vertexRows.length) {
        lines.push(`f ${a} ${b} ${c}`);
      }
    }
  }

  return `${lines.join('\n')}\n`;
}
