import { DIAGNOSTIC_CODES } from '../diagnostics/codes';
import type { AttributeDefinition, Diagnostic, MeshData, ParseResult, PrimitiveMode } from '../mesh/types';
import { parseNumericToken } from './number';
import { validateMesh } from '../validator/validateMesh';

export type ParseProgressStage = 'header' | 'vertices' | 'indices' | 'validate' | 'done';

export interface ParseProgress {
  stage: ParseProgressStage;
  percent: number;
  line: number;
}

export interface ParseMeshOptions {
  onProgress?: (progress: ParseProgress) => void;
  shouldCancel?: () => boolean;
}

export class ParseCancelledError extends Error {
  line: number;

  constructor(line: number) {
    super(`Parse canceled at line ${line}`);
    this.name = 'ParseCancelledError';
    this.line = line;
  }
}

const KNOWN_DIRECTIVES = new Set([
  '!format',
  '!attribute',
  '!primitive',
  '!index_base',
  '!faces',
  '!vertex_count',
  '!face_count',
  '!end_header',
  '!indices'
]);

const CORE_ATTRIBUTES: Record<string, { components: number; kind: 'float' | 'int'; known: true }> = {
  vertex3: { components: 3, kind: 'float', known: true },
  normal3: { components: 3, kind: 'float', known: true },
  color3i: { components: 3, kind: 'int', known: true },
  color4i: { components: 4, kind: 'int', known: true },
  color3f: { components: 3, kind: 'float', known: true },
  color4f: { components: 4, kind: 'float', known: true }
};

function addDiagnostic(
  diagnostics: Diagnostic[],
  line: number,
  code: keyof typeof DIAGNOSTIC_CODES,
  severity: 'error' | 'warning',
  message: string,
  context?: string
): void {
  diagnostics.push({ code: DIAGNOSTIC_CODES[code], severity, line, message, context });
}

function stripComment(line: string): string {
  const hash = line.indexOf('#');
  if (hash === -1) {
    return line;
  }
  return line.slice(0, hash);
}

function parseAttribute(raw: string): AttributeDefinition | null {
  if (raw in CORE_ATTRIBUTES) {
    const spec = CORE_ATTRIBUTES[raw];
    return { name: raw, components: spec.components, kind: spec.kind, known: true };
  }

  const match = /^([A-Za-z_][\w-]*?)(\d+)([if])?$/.exec(raw);
  if (!match) {
    return null;
  }

  const [, name, countRaw, kindRaw] = match;
  const components = Number(countRaw);
  if (!Number.isInteger(components) || components <= 0) {
    return null;
  }

  return {
    name,
    components,
    kind: kindRaw === 'i' ? 'int' : 'float',
    known: false
  };
}

function parseNonNegativeIntegerDirective(raw: string | undefined): number | null {
  if (!raw || !/^[+]?\d+$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) {
    return null;
  }

  return value;
}

export function parseMesh(text: string, options: ParseMeshOptions = {}): ParseResult {
  const diagnostics: Diagnostic[] = [];
  const normalized = text.replace(/^\uFEFF/, '');
  const rawLines = normalized.split(/\r?\n/);
  const lines = rawLines.map(stripComment);
  const totalLines = Math.max(lines.length, 1);
  let latestPercent = -1;

  function ensureNotCancelled(line: number): void {
    if (options.shouldCancel?.()) {
      throw new ParseCancelledError(line);
    }
  }

  function emitProgress(stage: ParseProgressStage, percentRaw: number, line: number): void {
    if (!options.onProgress) {
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(percentRaw)));
    if (percent === latestPercent && stage !== 'done') {
      return;
    }
    latestPercent = percent;
    options.onProgress({ stage, percent, line });
  }

  emitProgress('header', 0, 1);

  const attributes: AttributeDefinition[] = [];
  const directivesSeen = new Set<string>();
  let indexBase: 0 | 1 = 0;
  let primitive: PrimitiveMode = 'triangles';
  let primitiveDeclared = false;
  let primitiveDirectiveLine = 1;
  let facesTriangles = false;
  let vertexCountHint: number | null = null;
  let vertexCountHintLine: number | null = null;
  let faceCountHint: number | null = null;
  let faceCountHintLine: number | null = null;
  let headerEnd = -1;

  let firstNonCommentLine = -1;
  for (let i = 0; i < lines.length; i += 1) {
    ensureNotCancelled(i + 1);
    if (lines[i].trim().length > 0) {
      firstNonCommentLine = i + 1;
      break;
    }
  }

  if (firstNonCommentLine !== -1) {
    const first = lines[firstNonCommentLine - 1].trim();
    if (!first.startsWith('!format')) {
      addDiagnostic(
        diagnostics,
        firstNonCommentLine,
        'HDR_INVALID_VALUE',
        'error',
        'Expected !format vertex-ascii 1.0 as first non-comment line'
      );
    }
  }

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    ensureNotCancelled(lineNumber);
    emitProgress('header', (lineNumber / totalLines) * 30, lineNumber);
    const trimmed = lines[i].trim();
    if (trimmed.length === 0) {
      continue;
    }

    if (!trimmed.startsWith('!')) {
      addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Expected header directive starting with !', trimmed);
      continue;
    }

    const tokens = trimmed.split(/[ \t]+/);
    const directive = tokens[0];

    if (directive === '!end_header') {
      headerEnd = i;
      break;
    }

    if (!KNOWN_DIRECTIVES.has(directive) && !directive.startsWith('!x-')) {
      addDiagnostic(diagnostics, lineNumber, 'HDR_UNKNOWN_DIRECTIVE', 'error', `Unknown core directive: ${directive}`);
      continue;
    }

    if (directive.startsWith('!x-')) {
      addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'warning', `Ignoring extension directive: ${directive}`);
      continue;
    }

    if (directive !== '!attribute') {
      if (directivesSeen.has(directive)) {
        addDiagnostic(diagnostics, lineNumber, 'HDR_DUPLICATE_DIRECTIVE', 'error', `Duplicate directive: ${directive}`);
        continue;
      }
      directivesSeen.add(directive);
    }

    switch (directive) {
      case '!format': {
        const format = `${tokens[1] ?? ''} ${tokens[2] ?? ''}`.trim();
        if (format !== 'vertex-ascii 1.0') {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Expected !format vertex-ascii 1.0');
        }
        break;
      }
      case '!attribute': {
        const raw = tokens[1];
        const parsed = raw ? parseAttribute(raw) : null;
        if (!parsed) {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Invalid !attribute syntax', trimmed);
          break;
        }
        attributes.push(parsed);
        break;
      }
      case '!primitive': {
        primitiveDeclared = true;
        primitiveDirectiveLine = lineNumber;
        const raw = tokens[1] as PrimitiveMode | undefined;
        if (!raw || !['triangles', 'triangle_strip', 'triangle_fan', 'points'].includes(raw)) {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Invalid !primitive value');
        } else {
          primitive = raw;
        }
        break;
      }
      case '!index_base': {
        const raw = tokens[1];
        if (raw !== '0' && raw !== '1') {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Invalid !index_base value; expected 0 or 1');
        } else {
          indexBase = raw === '1' ? 1 : 0;
        }
        break;
      }
      case '!faces': {
        if (tokens[1] !== 'triangles') {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Only !faces triangles is supported in MVP');
        } else {
          facesTriangles = true;
        }
        break;
      }
      case '!vertex_count': {
        const value = parseNonNegativeIntegerDirective(tokens[1]);
        if (value === null) {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Invalid !vertex_count value');
        } else {
          vertexCountHint = value;
          vertexCountHintLine = lineNumber;
        }
        break;
      }
      case '!face_count': {
        const value = parseNonNegativeIntegerDirective(tokens[1]);
        if (value === null) {
          addDiagnostic(diagnostics, lineNumber, 'HDR_INVALID_VALUE', 'error', 'Invalid !face_count value');
        } else {
          faceCountHint = value;
          faceCountHintLine = lineNumber;
        }
        break;
      }
      case '!indices': {
        addDiagnostic(
          diagnostics,
          lineNumber,
          'HDR_INVALID_VALUE',
          'error',
          '!indices is only valid as a section marker after vertex rows'
        );
        break;
      }
      default:
        break;
    }
  }

  if (headerEnd === -1) {
    addDiagnostic(diagnostics, 1, 'HDR_MISSING_REQUIRED', 'error', 'Missing !end_header directive');
  }

  if (!directivesSeen.has('!format')) {
    addDiagnostic(diagnostics, 1, 'HDR_MISSING_REQUIRED', 'error', 'Missing !format directive');
  }

  if (attributes.length === 0) {
    addDiagnostic(diagnostics, 1, 'HDR_MISSING_REQUIRED', 'error', 'At least one !attribute is required');
  }

  const expectedTokens = attributes.reduce((sum, item) => sum + item.components, 0);
  const vertexRows: number[][] = [];
  const vertexRowLines: number[] = [];
  const indices: number[][] = [];
  const indexRowLines: number[] = [];
  let hasIndices = false;
  let indicesDirectiveLine = headerEnd + 1;

  let i = headerEnd + 1;
  for (; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    ensureNotCancelled(lineNumber);
    emitProgress('vertices', 30 + (lineNumber / totalLines) * 40, lineNumber);
    const trimmed = lines[i].trim();

    if (trimmed === '!indices') {
      hasIndices = true;
      indicesDirectiveLine = lineNumber;
      i += 1;
      break;
    }

    if (trimmed.length === 0) {
      i += 1;
      break;
    }

    const tokens = trimmed.split(/[ \t]+/);
    if (tokens.length !== expectedTokens) {
      addDiagnostic(diagnostics, lineNumber, 'PARSE_INVALID_TOKEN_COUNT', 'error', `Expected ${expectedTokens} values but got ${tokens.length}`);
      continue;
    }

    const row: number[] = [];
    let cursor = 0;
    let rowFailed = false;
    for (const attribute of attributes) {
      for (let c = 0; c < attribute.components; c += 1) {
        const raw = tokens[cursor];
        const value = parseNumericToken(raw, lineNumber, attribute.kind === 'int', diagnostics);
        cursor += 1;
        if (value === null) {
          rowFailed = true;
          continue;
        }

        if (attribute.name === 'vertex3' && (value < -1 || value > 1)) {
          addDiagnostic(diagnostics, lineNumber, 'PARSE_INVALID_NUMBER', 'error', `vertex3 values must be in [-1, 1], got ${value}`);
          rowFailed = true;
        }

        if ((attribute.name === 'color3i' || attribute.name === 'color4i') && (value < 0 || value > 255)) {
          addDiagnostic(diagnostics, lineNumber, 'PARSE_INVALID_NUMBER', 'error', `Integer color value out of range [0,255], got ${value}`);
          rowFailed = true;
        }

        if ((attribute.name === 'color3f' || attribute.name === 'color4f') && (value < 0 || value > 1)) {
          addDiagnostic(diagnostics, lineNumber, 'PARSE_INVALID_NUMBER', 'error', `Float color value out of range [0,1], got ${value}`);
          rowFailed = true;
        }

        row.push(value);
      }
    }

    if (!rowFailed) {
      vertexRows.push(row);
      vertexRowLines.push(lineNumber);
    }
  }

  if (!hasIndices) {
    for (; i < lines.length; i += 1) {
      const lineNumber = i + 1;
      ensureNotCancelled(lineNumber);
      emitProgress('indices', 70 + (lineNumber / totalLines) * 20, lineNumber);
      const trimmed = lines[i].trim();
      if (trimmed.length === 0) {
        continue;
      }
      if (trimmed === '!indices') {
        hasIndices = true;
        indicesDirectiveLine = i + 1;
        i += 1;
      } else {
        addDiagnostic(
          diagnostics,
          i + 1,
          'HDR_INVALID_VALUE',
          'error',
          'Unexpected data after vertex section; expected !indices section marker'
        );
      }
      break;
    }
  }

  for (; hasIndices && i < lines.length; i += 1) {
    const lineNumber = i + 1;
    ensureNotCancelled(lineNumber);
    emitProgress('indices', 70 + (lineNumber / totalLines) * 20, lineNumber);
    const trimmed = lines[i].trim();

    if (trimmed.length === 0) {
      continue;
    }

    const tokens = trimmed.split(/[ \t]+/);
    if (tokens.length !== 3) {
      addDiagnostic(diagnostics, lineNumber, 'PARSE_INVALID_TOKEN_COUNT', 'error', 'Each index row must have exactly 3 integer indices');
      continue;
    }

    const tri: number[] = [];
    let failed = false;
    for (const token of tokens) {
      const value = parseNumericToken(token, lineNumber, true, diagnostics);
      if (value === null) {
        failed = true;
        continue;
      }
      tri.push(value);
    }

    if (!failed) {
      indices.push(tri);
      indexRowLines.push(lineNumber);
    }
  }

  if (hasIndices && primitiveDeclared) {
    addDiagnostic(diagnostics, primitiveDirectiveLine, 'HDR_INVALID_VALUE', 'error', '!primitive is not allowed when !indices section exists');
  }

  if (hasIndices && !facesTriangles) {
    addDiagnostic(diagnostics, indicesDirectiveLine, 'HDR_MISSING_REQUIRED', 'error', '!faces triangles is required when !indices exists');
  }

  const primitiveLine = primitiveDeclared ? primitiveDirectiveLine : (vertexRowLines[0] ?? indexRowLines[0] ?? Math.max(1, headerEnd + 1));

  const mesh: MeshData = {
    attributes,
    vertexRows,
    vertexRowLines,
    indices,
    indexRowLines,
    primitive,
    primitiveLine,
    indexBase,
    source: text
  };

  ensureNotCancelled(lines.length);
  emitProgress('validate', 90, Math.max(1, lines.length));

  validateMesh(
    mesh,
    diagnostics,
    { value: vertexCountHint, line: vertexCountHintLine },
    { value: faceCountHint, line: faceCountHintLine }
  );

  diagnostics.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));
  emitProgress('done', 100, Math.max(1, lines.length));

  return { mesh, diagnostics };
}
