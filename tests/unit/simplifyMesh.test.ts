import { describe, expect, it } from 'vitest';
import { simplifyMesh } from '../../src/core/mesh/simplify';
import type { MeshData } from '../../src/core/mesh/types';

function createMesh(): MeshData {
  return {
    attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
    vertexRows: [
      [0, 0, 0],
      [0.02, 0, 0],
      [1, 0, 0],
      [1, 1, 0]
    ],
    vertexRowLines: [10, 11, 12, 13],
    indices: [
      [0, 2, 3],
      [1, 2, 3]
    ],
    indexRowLines: [20, 21],
    primitive: 'triangles',
    primitiveLine: 20,
    indexBase: 0,
    source: 'mesh'
  };
}

describe('simplifyMesh', () => {
  it('reduces vertex count and preserves triangle topology where possible', () => {
    const mesh = createMesh();
    const simplified = simplifyMesh(mesh, 2);

    expect(simplified.vertexRows.length).toBeLessThan(mesh.vertexRows.length);
    expect(simplified.indices.length).toBeGreaterThan(0);
    expect(simplified.indexBase).toBe(0);
  });

  it('keeps source line references for reduced vertices and faces', () => {
    const mesh = createMesh();
    const simplified = simplifyMesh(mesh, 3);

    expect(simplified.vertexRowLines.every((line) => line >= 10)).toBe(true);
    expect(simplified.indexRowLines.every((line) => line >= 20)).toBe(true);
  });

  it('returns original mesh when target does not reduce anything', () => {
    const mesh = createMesh();
    const simplified = simplifyMesh(mesh, 100);

    expect(simplified).toBe(mesh);
  });

  it('handles non-indexed triangle primitives without invalid output', () => {
    const mesh: MeshData = {
      attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
      vertexRows: [
        [0, 0, 0],
        [0.01, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
        [1, 1, 0],
        [1, 0.01, 0]
      ],
      vertexRowLines: [1, 2, 3, 4, 5, 6],
      indices: [],
      indexRowLines: [],
      primitive: 'triangles',
      primitiveLine: 1,
      indexBase: 0,
      source: 'non-indexed'
    };

    const simplified = simplifyMesh(mesh, 4);
    expect(simplified.vertexRows.length).toBeLessThanOrEqual(mesh.vertexRows.length);
    expect(simplified.primitive === 'triangles' || simplified.primitive === 'points').toBe(true);
    if (simplified.indices.length > 0) {
      expect(simplified.indexBase).toBe(0);
    }
  });
});
