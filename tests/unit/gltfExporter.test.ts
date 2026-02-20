import { describe, expect, it } from 'vitest';
import { exportGltf } from '../../src/core/exporters/gltf';
import type { MeshData } from '../../src/core/mesh/types';

const INDEXED_COLOR_MESH: MeshData = {
  source: '',
  primitive: 'triangles',
  indexBase: 0,
  attributes: [
    { name: 'vertex3', components: 3, kind: 'float', known: true },
    { name: 'color4i', components: 4, kind: 'int', known: true }
  ],
  vertexRows: [
    [0, 0, 0, 255, 0, 0, 255],
    [1, 0, 0, 0, 255, 0, 255],
    [0, 1, 0, 0, 0, 255, 255]
  ],
  vertexRowLines: [1, 2, 3],
  indices: [[0, 1, 2]],
  indexRowLines: [4],
  primitiveLine: 1
};

describe('exportGltf', () => {
  it('exports indexed glTF with COLOR_0 and indices', () => {
    const text = exportGltf(INDEXED_COLOR_MESH, { indexMode: 'indexed' });
    const parsed = JSON.parse(text) as {
      asset: { version: string };
      meshes: Array<{ primitives: Array<{ attributes: Record<string, number>; indices?: number; mode: number }> }>;
      accessors: Array<{ count: number }>;
      buffers: Array<{ uri: string }>;
    };

    const primitive = parsed.meshes[0].primitives[0];
    expect(parsed.asset.version).toBe('2.0');
    expect(primitive.mode).toBe(4);
    expect(primitive.indices).toBeTypeOf('number');
    expect(primitive.attributes.POSITION).toBeTypeOf('number');
    expect(primitive.attributes.COLOR_0).toBeTypeOf('number');
    expect(parsed.buffers[0].uri.startsWith('data:application/octet-stream;base64,')).toBe(true);
  });

  it('exports non-indexed glTF by expanding indexed faces', () => {
    const text = exportGltf(INDEXED_COLOR_MESH, { indexMode: 'non-indexed' });
    const parsed = JSON.parse(text) as {
      meshes: Array<{ primitives: Array<{ attributes: Record<string, number>; indices?: number }> }>;
      accessors: Array<{ count: number }>;
    };

    const primitive = parsed.meshes[0].primitives[0];
    expect(primitive.indices).toBeUndefined();

    const positionAccessor = parsed.accessors[primitive.attributes.POSITION];
    expect(positionAccessor.count).toBe(3);

    const colorAccessor = parsed.accessors[primitive.attributes.COLOR_0];
    expect(colorAccessor.count).toBe(3);
  });
});
