import { DIAGNOSTIC_CODES } from '../diagnostics/codes';
import type { Diagnostic } from '../mesh/types';

const FLOAT_PATTERN = /^[-+]?\d+(?:[\.,]\d+)?$/;
const INT_PATTERN = /^[-+]?\d+$/;

export function parseNumericToken(
  token: string,
  line: number,
  expectInt: boolean,
  diagnostics: Diagnostic[]
): number | null {
  const lower = token.toLowerCase();
  if (lower.includes('e') || lower === 'nan' || lower === 'infinity' || lower === '+infinity' || lower === '-infinity') {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.PARSE_DISALLOWED_NUMERIC_LITERAL,
      severity: 'error',
      line,
      message: `Disallowed numeric literal: ${token}`
    });
    return null;
  }

  const pattern = expectInt ? INT_PATTERN : FLOAT_PATTERN;
  if (!pattern.test(token)) {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.PARSE_INVALID_NUMBER,
      severity: 'error',
      line,
      message: `Invalid numeric token: ${token}`
    });
    return null;
  }

  const normalized = token.replace(',', '.');
  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.PARSE_INVALID_NUMBER,
      severity: 'error',
      line,
      message: `Invalid finite number: ${token}`
    });
    return null;
  }

  if (expectInt && !Number.isInteger(value)) {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.PARSE_INVALID_NUMBER,
      severity: 'error',
      line,
      message: `Expected integer token: ${token}`
    });
    return null;
  }

  return value;
}
