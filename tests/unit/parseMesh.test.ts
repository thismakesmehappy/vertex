import { describe, expect, it } from 'vitest';
import { ParseCancelledError, parseMesh } from '../../src/core/parser/parseMesh';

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

  it('requires !format as first non-comment line', () => {
    const source = `# comment
!attribute vertex3
!format vertex-ascii 1.0
!end_header
0 0 0`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 2)).toBe(true);
  });

  it('errors when !indices appears in header', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!indices
!end_header
0 0 0`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 3)).toBe(true);
  });

  it('allows !indices marker after blank line following vertex rows', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
1 0 0
0 1 0

!indices
0 1 2`;

    const result = parseMesh(source);
    const errors = result.diagnostics.filter((d) => d.severity === 'error');
    expect(errors).toHaveLength(0);
    expect(result.mesh.indices).toHaveLength(1);
  });

  it('errors when !primitive is declared with !indices section', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!primitive triangles
!faces triangles
!end_header
0 0 0
1 0 0
0 1 0
!indices
0 1 2`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 3)).toBe(true);
  });

  it('errors on non-empty trailing data when !indices marker is missing', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!end_header
0 0 0
1 0 0
0 1 0

0 1 2`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 8)).toBe(true);
  });

  it('errors when triangle_strip has fewer than 3 vertices', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!primitive triangle_strip
!end_header
0 0 0
1 0 0`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-GEO-003')).toBe(true);
  });

  it('errors when triangle_fan has fewer than 3 vertices', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!primitive triangle_fan
!end_header
0 0 0
1 0 0`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-GEO-003')).toBe(true);
  });

  it('reports index diagnostics on index-row line numbers', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
1 0 0
0 1 0
!indices
0 1 9`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-GEO-001' && d.line === 9)).toBe(true);
  });

  it('reports orphan and normal diagnostics on source vertex-row lines', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!attribute normal3
!faces triangles
!end_header
0 0 0 0 0 1
1 0 0 0 0 1
0 1 0 0 0 1
0 0 1 0 0 0
!indices
0 1 2`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-GEO-004' && d.line === 9)).toBe(true);
    expect(result.diagnostics.some((d) => d.code === 'VTX-NRM-001' && d.line === 9)).toBe(true);
  });

  it('reports count hint mismatches at hint directive lines', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!vertex_count 2
!face_count 2
!faces triangles
!end_header
0 0 0
1 0 0
0 1 0
!indices
0 1 2`;

    const result = parseMesh(source);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 3)).toBe(true);
    expect(result.diagnostics.some((d) => d.code === 'VTX-HDR-004' && d.line === 4)).toBe(true);
  });

  it('emits progress updates through parse stages', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
1 0 0
0 1 0
!indices
0 1 2`;

    const progressValues: number[] = [];
    const stages: string[] = [];
    parseMesh(source, {
      onProgress: (progress) => {
        progressValues.push(progress.percent);
        stages.push(progress.stage);
      }
    });

    expect(progressValues.length).toBeGreaterThan(1);
    expect(progressValues[progressValues.length - 1]).toBe(100);
    expect(stages.includes('header')).toBe(true);
    expect(stages.includes('vertices')).toBe(true);
    expect(stages.includes('indices')).toBe(true);
    expect(stages.includes('done')).toBe(true);
  });

  it('supports cancellation via parse options', () => {
    const source = `!format vertex-ascii 1.0
!attribute vertex3
!primitive triangles
!end_header
0 0 0
1 0 0
0 1 0`;

    expect(() =>
      parseMesh(source, {
        shouldCancel: () => true
      })
    ).toThrow(ParseCancelledError);
  });
});
