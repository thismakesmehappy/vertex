import { describe, expect, it } from 'vitest';
import { BufferGeometry, Vector3 } from 'three';
import {
  estimateLineImpactFromRenderData,
  resolveMappingConfidence,
  resolveRequestedInspectKind
} from '../../src/viewer/scene/debug-overlays';
import type { RenderData } from '../../src/viewer/render-data';

function createRenderData(): RenderData {
  return {
    geometry: new BufferGeometry(),
    primitive: 'mesh',
    hasIndexedFaces: true,
    useVertexColor: false,
    positions: new Float32Array([
      0, 0, 0,
      1, 0, 0,
      0, 1, 0
    ]),
    triangles: [0, 1, 2],
    vertexSourceLines: [10, 11, 10],
    faceSourceLines: [20],
    orphanVertexIndices: [],
    degenerateFaceIndices: [],
    center: new Vector3(0, 0, 0),
    radius: 1
  };
}

describe('resolveMappingConfidence', () => {
  it('returns exact for OBJ when line exists', () => {
    expect(resolveMappingConfidence('obj', 'vertex', 12, true)).toBe('exact');
  });

  it('returns approximate for glTF and unavailable without line', () => {
    expect(resolveMappingConfidence('gltf', 'face', 4, true)).toBe('approximate');
    expect(resolveMappingConfidence('vtx', 'vertex', null, true)).toBe('unavailable');
  });
});

describe('estimateLineImpactFromRenderData', () => {
  it('counts vertex and face impacts for a source line', () => {
    const stats = estimateLineImpactFromRenderData(createRenderData(), 10);
    expect(stats).not.toBeNull();
    expect(stats?.line).toBe(10);
    expect(stats?.vertexCount).toBe(2);
    expect(stats?.faceCount).toBe(0);
    expect(stats?.sampleVertexIndices).toEqual([0, 2]);
  });

  it('returns zero counts for a missing line', () => {
    const stats = estimateLineImpactFromRenderData(createRenderData(), 999);
    expect(stats?.vertexCount).toBe(0);
    expect(stats?.faceCount).toBe(0);
  });
});

describe('resolveRequestedInspectKind', () => {
  it('uses explicit vertex/face modes when available', () => {
    expect(resolveRequestedInspectKind('vertex', true, true)).toBe('vertex');
    expect(resolveRequestedInspectKind('face', true, true)).toBe('face');
  });

  it('falls back when explicit mode target is disabled', () => {
    expect(resolveRequestedInspectKind('vertex', false, true)).toBe('face');
    expect(resolveRequestedInspectKind('face', true, false)).toBe('vertex');
  });
});
