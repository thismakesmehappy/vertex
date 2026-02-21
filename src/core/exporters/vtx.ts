import type { MeshData } from '../mesh/types';

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return value.toFixed(6).replace(/\.?0+$/, '');
}

function serializeAttributes(mesh: MeshData): string[] {
  const lines: string[] = [];
  for (const attribute of mesh.attributes) {
    lines.push(`!attribute ${attribute.name}`);
  }
  return lines;
}

function serializeRows(rows: number[][]): string[] {
  return rows.map((row) => row.map((value) => formatNumber(value)).join(' '));
}

export function exportVtx(mesh: MeshData): string {
  const lines: string[] = [];
  lines.push('!format vertex-ascii 1.0');
  lines.push(...serializeAttributes(mesh));

  if (mesh.indices.length > 0) {
    lines.push('!faces triangles');
    lines.push(`!index_base ${mesh.indexBase}`);
  } else {
    lines.push(`!primitive ${mesh.primitive}`);
  }

  lines.push('!end_header');
  lines.push(...serializeRows(mesh.vertexRows));

  if (mesh.indices.length > 0) {
    lines.push('!indices');
    lines.push(...mesh.indices.map((face) => face.join(' ')));
  }

  return `${lines.join('\n')}\n`;
}

