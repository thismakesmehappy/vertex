import { DIAGNOSTIC_CODES } from '../../diagnostics/codes';
import type { Diagnostic } from '../../mesh/types';

export function addImporterDiagnostic(
  diagnostics: Diagnostic[],
  line: number,
  severity: 'error' | 'warning',
  message: string,
  code: keyof typeof DIAGNOSTIC_CODES = 'HDR_INVALID_VALUE'
): void {
  diagnostics.push({
    code: DIAGNOSTIC_CODES[code],
    severity,
    line,
    message
  });
}

export function sortDiagnostics(diagnostics: Diagnostic[]): void {
  diagnostics.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));
}
