import { describe, expect, it } from 'vitest';
import { parseMesh } from '../../src/core/parser/parseMesh';
import invalidDegenerateFace from '../fixtures/invalid-degenerate-face.vtx?raw';
import invalidDuplicateDirective from '../fixtures/invalid-duplicate-directive.vtx?raw';
import invalidIndexRange from '../fixtures/invalid-index-range.vtx?raw';
import invalidInfinity from '../fixtures/invalid-infinity.vtx?raw';
import invalidMalformedNumber from '../fixtures/invalid-malformed-number.vtx?raw';
import invalidNan from '../fixtures/invalid-nan.vtx?raw';
import invalidPrimitiveMismatch from '../fixtures/invalid-primitive-mismatch.vtx?raw';
import invalidScientific from '../fixtures/invalid-scientific.vtx?raw';
import invalidUnknownDirective from '../fixtures/invalid-unknown-directive.vtx?raw';
import invalidZeroNormal from '../fixtures/invalid-zero-normal.vtx?raw';
import validBomCrlf from '../fixtures/valid-bom-crlf.vtx?raw';
import validCommaDecimal from '../fixtures/valid-comma-decimal.vtx?raw';
import validIndexed from '../fixtures/valid-indexed.vtx?raw';
import validMinimalIndexed from '../fixtures/valid-minimal-indexed.vtx?raw';
import validMinimalNonIndexed from '../fixtures/valid-minimal-nonindexed.vtx?raw';
import validTabsSpaces from '../fixtures/valid-tabs-spaces.vtx?raw';

function errorCodes(source: string): string[] {
  return parseMesh(source).diagnostics.filter((diag) => diag.severity === 'error').map((diag) => diag.code);
}

describe('fixture corpus coverage', () => {
  it('parses valid fixture categories without errors', () => {
    const sources = [validMinimalIndexed, validMinimalNonIndexed, validIndexed, validTabsSpaces, validCommaDecimal];

    for (const source of sources) {
      expect(errorCodes(source)).toEqual([]);
    }
  });

  it('parses BOM + CRLF fixture variant', () => {
    const source = `\uFEFF${validBomCrlf.replace(/\n/g, '\r\n')}`;
    expect(errorCodes(source)).toEqual([]);
  });

  it('covers invalid header/directive fixtures', () => {
    expect(errorCodes(invalidDuplicateDirective)).toContain('VTX-HDR-002');
    expect(errorCodes(invalidUnknownDirective)).toContain('VTX-HDR-003');
  });

  it('covers invalid numeric/token fixtures', () => {
    expect(errorCodes(invalidNan)).toContain('VTX-PARSE-003');
    expect(errorCodes(invalidInfinity)).toContain('VTX-PARSE-003');
    expect(errorCodes(invalidScientific)).toContain('VTX-PARSE-003');
    expect(errorCodes(invalidMalformedNumber)).toContain('VTX-PARSE-002');
  });

  it('covers invalid geometry fixtures', () => {
    expect(errorCodes(invalidIndexRange)).toContain('VTX-GEO-001');
    expect(errorCodes(invalidDegenerateFace)).toContain('VTX-GEO-002');
    expect(errorCodes(invalidPrimitiveMismatch)).toContain('VTX-GEO-003');
    expect(errorCodes(invalidZeroNormal)).toContain('VTX-NRM-001');
  });
});
