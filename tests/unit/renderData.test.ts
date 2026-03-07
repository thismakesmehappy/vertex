import { describe, expect, it } from 'vitest';
import { buildRenderData } from '../../src/viewer/render-data';
import type { MeshData } from '../../src/core/mesh/types';

function createIndexedMesh(): MeshData {
  return {
    attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
    vertexRows: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0]
    ],
    vertexRowLines: [10, 11, 12],
    indices: [[0, 0, 1]],
    indexRowLines: [20],
    primitive: 'triangles',
    primitiveLine: 20,
    indexBase: 0,
    source: 'test'
  };
}

describe('buildRenderData', () => {
  it('skips source-line arrays and debug analysis when disabled', () => {
    const mesh = createIndexedMesh();
    const renderData = buildRenderData(mesh, 'right-handed', 'CCW', 'flat', 'solid', {
      includeSourceLineData: false,
      includeDebugAnalysis: false
    });

    expect(renderData).not.toBeNull();
    expect(renderData!.vertexSourceLines).toEqual([]);
    expect(renderData!.faceSourceLines).toEqual([]);
    expect(renderData!.orphanVertexIndices).toEqual([]);
    expect(renderData!.degenerateFaceIndices).toEqual([]);
  });

  it('includes source-line arrays and debug analysis when enabled', () => {
    const mesh = createIndexedMesh();
    const renderData = buildRenderData(mesh, 'right-handed', 'CCW', 'flat', 'solid', {
      includeSourceLineData: true,
      includeDebugAnalysis: true
    });

    expect(renderData).not.toBeNull();
    expect(renderData!.vertexSourceLines).toEqual([10, 11, 12]);
    expect(renderData!.faceSourceLines).toEqual([20]);
    expect(renderData!.orphanVertexIndices).toEqual([2]);
    expect(renderData!.degenerateFaceIndices).toEqual([[0, 0, 1]]);
  });
});
