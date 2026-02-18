import { describe, expect, it } from 'vitest';
import { parseMesh } from '../../src/core/parser/parseMesh';

describe('parseMesh', () => {
  it('accepts comma decimal separator', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!primitive points
!end_header
0,0 0,5 1,0`;

    const result = parseMesh(source);
    const errors = result.diagnostics.filter((d) => d.severity === 'error');
    expect(errors).toHaveLength(0);
    expect(result.mesh.vertexRows[0]).toEqual([0, 0.5, 1]);
  });

  it('errors on duplicate directives', () => {
    const source = `!format vertex-ascii 1.0
!index_base 0
!index_base 0
!attribute vertex3
!end_header`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-002')).toBe(true);
  });

  it('requires exact token count per row', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!attribute color3i
!end_header
0 0 0 255 0`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-PARSE-001')).toBe(true);
  });
});
