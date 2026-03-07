import { describe, expect, it } from 'vitest';
import { parseObj } from '../../src/core/importers/obj';

describe('parseObj', () => {
  it('parses indexed triangle faces from OBJ', () => {
    const source = `v 0 0 0
v 1 0 0
v 0 1 0
f 1 2 3`;

    const parsed = parseObj(source);
    const errors = parsed.diagnostics.filter((diag) => diag.severity === 'error');
    expect(errors).toHaveLength(0);
    expect(parsed.mesh.vertexRows.length).toBe(3);
    expect(parsed.mesh.indices).toEqual([[1, 2, 3]]);
    expect(parsed.mesh.indexBase).toBe(1);
  });

  it('triangulates polygon faces', () => {
    const source = `v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
f 1 2 3 4`;

    const parsed = parseObj(source);
    const errors = parsed.diagnostics.filter((diag) => diag.severity === 'error');
    expect(errors).toHaveLength(0);
    expect(parsed.mesh.indices).toEqual([
      [1, 2, 3],
      [1, 3, 4]
    ]);
  });

  it('maps generated vertex rows back to original OBJ vertex lines', () => {
    const source = `v 0 0 0
v 1 0 0
v 0 1 0
f 1 2 3`;

    const parsed = parseObj(source);
    expect(parsed.mesh.vertexRowLines).toEqual([1, 2, 3]);
    expect(parsed.mesh.indexRowLines).toEqual([4]);
  });
});
