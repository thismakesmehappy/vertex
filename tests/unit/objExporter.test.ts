import { describe, expect, it } from 'vitest';
import { exportObj } from '../../src/core/exporters/obj';
import type { MeshData } from '../../src/core/mesh/types';

describe('exportObj', () => {
  it('exports 1-based indices and fixed six-digit decimals', () => {
    const mesh: MeshData = {
      source: '',
      primitive: 'triangles',
      indexBase: 0,
      attributes: [
        { name: 'vertex3', components: 3, kind: 'float', known: true },
        { name: 'color3i', components: 3, kind: 'int', known: true }
      ],
      vertexRows: [
        [0, 0, 0, 255, 0, 0],
        [1, 0, 0, 0, 255, 0],
        [0, 1, 0, 0, 0, 255]
      ],
      vertexRowLines: [1, 2, 3],
      indices: [[0, 1, 2]],
      indexRowLines: [4],
      primitiveLine: 1
    };

    const text = exportObj(mesh);
    expect(text).toContain('v 0.000000 0.000000 0.000000');
    expect(text).toContain('v 1.000000 0.000000 0.000000');
    expect(text).toContain('f 1 2 3');
  });
});
