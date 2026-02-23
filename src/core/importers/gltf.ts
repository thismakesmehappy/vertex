import { DIAGNOSTIC_CODES } from '../diagnostics/codes';
import type { AttributeDefinition, Diagnostic, MeshData, ParseResult, PrimitiveMode } from '../mesh/types';
import { validateMesh } from '../validator/validateMesh';

type GltfAccessor = {
  bufferView: number;
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4';
  byteOffset?: number;
  normalized?: boolean;
};

type GltfBufferView = {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
};

type GltfPrimitive = {
  attributes: Record<string, number>;
  indices?: number;
  mode?: number;
  material?: number;
};

type GltfDocument = {
  asset?: {
    version?: string;
  };
  buffers?: Array<{
    byteLength: number;
    uri?: string;
  }>;
  bufferViews?: GltfBufferView[];
  accessors?: GltfAccessor[];
  meshes?: Array<{
    primitives?: GltfPrimitive[];
    weights?: number[];
  }>;
  nodes?: unknown[];
  scenes?: unknown[];
  scene?: number;
  materials?: unknown[];
  textures?: unknown[];
  images?: unknown[];
  skins?: unknown[];
  animations?: unknown[];
};

const TYPE_COMPONENTS: Record<GltfAccessor['type'], number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4
};

function addDiagnostic(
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

function decodeDataUri(uri: string): Uint8Array | null {
  const match = /^data:.*?;base64,(.*)$/i.exec(uri);
  if (!match) {
    return null;
  }
  try {
    const globalBuffer = (globalThis as { Buffer?: { from: (input: string, encoding: string) => { toString: (encoding: string) => string } } })
      .Buffer;
    const decoded =
      typeof atob === 'function'
        ? atob(match[1])
        : globalBuffer
          ? globalBuffer.from(match[1], 'base64').toString('binary')
          : '';
    if (!decoded) {
      return null;
    }
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i += 1) {
      bytes[i] = decoded.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function componentByteSize(componentType: number): number {
  switch (componentType) {
    case 5120:
    case 5121:
      return 1;
    case 5122:
    case 5123:
      return 2;
    case 5125:
    case 5126:
      return 4;
    default:
      return 0;
  }
}

function readComponent(view: DataView, componentType: number, byteOffset: number): number {
  switch (componentType) {
    case 5120:
      return view.getInt8(byteOffset);
    case 5121:
      return view.getUint8(byteOffset);
    case 5122:
      return view.getInt16(byteOffset, true);
    case 5123:
      return view.getUint16(byteOffset, true);
    case 5125:
      return view.getUint32(byteOffset, true);
    case 5126:
      return view.getFloat32(byteOffset, true);
    default:
      return NaN;
  }
}

function normalizeComponent(value: number, componentType: number): number {
  switch (componentType) {
    case 5120:
      return Math.max(value / 127, -1);
    case 5121:
      return value / 255;
    case 5122:
      return Math.max(value / 32767, -1);
    case 5123:
      return value / 65535;
    default:
      return value;
  }
}

function readAccessorValues(
  doc: GltfDocument,
  accessorIndex: number,
  buffers: Uint8Array[],
  diagnostics: Diagnostic[]
): number[] | null {
  const accessor = doc.accessors?.[accessorIndex];
  if (!accessor) {
    addDiagnostic(diagnostics, 1, 'error', `glTF accessor index out of range: ${accessorIndex}`, 'PARSE_INVALID_NUMBER');
    return null;
  }
  const bufferView = doc.bufferViews?.[accessor.bufferView];
  if (!bufferView) {
    addDiagnostic(diagnostics, 1, 'error', `glTF bufferView index out of range: ${accessor.bufferView}`, 'PARSE_INVALID_NUMBER');
    return null;
  }
  const bufferBytes = buffers[bufferView.buffer];
  if (!bufferBytes) {
    addDiagnostic(diagnostics, 1, 'error', `glTF buffer index out of range: ${bufferView.buffer}`, 'PARSE_INVALID_NUMBER');
    return null;
  }

  const components = TYPE_COMPONENTS[accessor.type];
  if (!components) {
    addDiagnostic(diagnostics, 1, 'error', `Unsupported glTF accessor type: ${accessor.type}`, 'PARSE_INVALID_NUMBER');
    return null;
  }

  const byteSize = componentByteSize(accessor.componentType);
  if (byteSize === 0) {
    addDiagnostic(diagnostics, 1, 'error', `Unsupported glTF component type: ${accessor.componentType}`, 'PARSE_INVALID_NUMBER');
    return null;
  }

  const baseOffset = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = bufferView.byteStride ?? components * byteSize;
  const values: number[] = [];
  const dataView = new DataView(bufferBytes.buffer, bufferBytes.byteOffset, bufferBytes.byteLength);

  for (let item = 0; item < accessor.count; item += 1) {
    const itemOffset = baseOffset + item * stride;
    for (let c = 0; c < components; c += 1) {
      const componentOffset = itemOffset + c * byteSize;
      if (componentOffset + byteSize > bufferBytes.byteLength) {
        addDiagnostic(diagnostics, 1, 'error', 'glTF accessor reads out of buffer bounds.', 'PARSE_INVALID_NUMBER');
        return null;
      }
      const raw = readComponent(dataView, accessor.componentType, componentOffset);
      if (!Number.isFinite(raw)) {
        addDiagnostic(diagnostics, 1, 'error', 'glTF accessor contains invalid numeric data.', 'PARSE_INVALID_NUMBER');
        return null;
      }
      const value = accessor.normalized ? normalizeComponent(raw, accessor.componentType) : raw;
      values.push(value);
    }
  }

  return values;
}

function primitiveModeFromGltf(mode: number | undefined): PrimitiveMode {
  switch (mode) {
    case 4:
    case undefined:
    default:
      return 'triangles';
  }
}

function emptyMesh(source: string): MeshData {
  return {
    attributes: [{ name: 'vertex3', components: 3, kind: 'float', known: true }],
    vertexRows: [],
    vertexRowLines: [],
    indices: [],
    indexRowLines: [],
    primitive: 'points',
    primitiveLine: 1,
    indexBase: 0,
    source
  };
}

function isSupportedPrimitiveMode(mode: number | undefined): boolean {
  return mode === undefined || mode === 4;
}

function primitiveModeLabel(mode: number | undefined): string {
  switch (mode) {
    case undefined:
      return 'TRIANGLES (default)';
    case 0:
      return 'POINTS';
    case 1:
      return 'LINES';
    case 2:
      return 'LINE_LOOP';
    case 3:
      return 'LINE_STRIP';
    case 4:
      return 'TRIANGLES';
    case 5:
      return 'TRIANGLE_STRIP';
    case 6:
      return 'TRIANGLE_FAN';
    default:
      return `mode ${mode}`;
  }
}

export function parseGltf(source: string): ParseResult {
  const diagnostics: Diagnostic[] = [];
  let doc: GltfDocument;

  try {
    doc = JSON.parse(source) as GltfDocument;
  } catch {
    return {
      mesh: emptyMesh(source),
      diagnostics: [
        {
          code: DIAGNOSTIC_CODES.PARSE_INVALID_NUMBER,
          severity: 'error',
          line: 1,
          message: 'Invalid glTF JSON.'
        }
      ]
    };
  }

  if (doc.asset?.version !== '2.0') {
    addDiagnostic(diagnostics, 1, 'error', 'Unsupported glTF version; expected asset.version "2.0".', 'HDR_INVALID_VALUE');
  }

  const buffers: Uint8Array[] = [];
  const sourceBuffers = doc.buffers ?? [];
  if (sourceBuffers.length === 0) {
    addDiagnostic(diagnostics, 1, 'error', 'glTF does not contain buffers.', 'HDR_MISSING_REQUIRED');
  }
  for (let i = 0; i < sourceBuffers.length; i += 1) {
    const buffer = sourceBuffers[i];
    if (!buffer.uri) {
      addDiagnostic(diagnostics, 1, 'error', 'glTF buffer without URI is unsupported in browser text import mode.');
      continue;
    }
    const decoded = decodeDataUri(buffer.uri);
    if (!decoded) {
      addDiagnostic(diagnostics, 1, 'error', 'glTF buffer URI must be base64 data URI in import mode.');
      continue;
    }
    buffers.push(decoded);
  }

  const mesh = doc.meshes?.[0];
  const primitive = mesh?.primitives?.[0];
  if (!mesh || !primitive) {
    addDiagnostic(diagnostics, 1, 'error', 'glTF does not contain a mesh primitive.', 'HDR_MISSING_REQUIRED');
  }

  if ((doc.meshes?.length ?? 0) > 1) {
    addDiagnostic(diagnostics, 1, 'warning', 'Multiple glTF meshes detected; only the first mesh is imported.');
  }
  if ((mesh?.primitives?.length ?? 0) > 1) {
    addDiagnostic(diagnostics, 1, 'warning', 'Multiple glTF primitives detected; only the first primitive is imported.');
  }
  if ((doc.materials?.length ?? 0) > 0 || primitive?.material !== undefined) {
    addDiagnostic(diagnostics, 1, 'warning', 'glTF materials are ignored in mesh-only import mode.');
  }
  if ((doc.textures?.length ?? 0) > 0 || (doc.images?.length ?? 0) > 0) {
    addDiagnostic(diagnostics, 1, 'warning', 'glTF textures/images are ignored in mesh-only import mode.');
  }
  if ((doc.animations?.length ?? 0) > 0 || (doc.skins?.length ?? 0) > 0) {
    addDiagnostic(diagnostics, 1, 'warning', 'glTF animation/skin data is ignored in mesh-only import mode.');
  }

  if (primitive && !isSupportedPrimitiveMode(primitive.mode)) {
    addDiagnostic(
      diagnostics,
      1,
      'error',
      `Unsupported glTF primitive mode (${primitiveModeLabel(primitive.mode)}) in mesh-only import mode. Convert to TRIANGLES first.`,
      'HDR_INVALID_VALUE'
    );
    diagnostics.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));
    return {
      mesh: emptyMesh(source),
      diagnostics
    };
  }

  const positionValues =
    primitive && primitive.attributes.POSITION !== undefined
      ? readAccessorValues(doc, primitive.attributes.POSITION, buffers, diagnostics)
      : null;
  const normalValues =
    primitive && primitive.attributes.NORMAL !== undefined
      ? readAccessorValues(doc, primitive.attributes.NORMAL, buffers, diagnostics)
      : null;
  const colorValues =
    primitive && primitive.attributes.COLOR_0 !== undefined
      ? readAccessorValues(doc, primitive.attributes.COLOR_0, buffers, diagnostics)
      : null;
  const indexValues = primitive && primitive.indices !== undefined ? readAccessorValues(doc, primitive.indices, buffers, diagnostics) : null;

  const attributes: AttributeDefinition[] = [{ name: 'vertex3', components: 3, kind: 'float', known: true }];
  const vertexRows: number[][] = [];
  const vertexRowLines: number[] = [];
  const indices: number[][] = [];
  const indexRowLines: number[] = [];

  if (!positionValues || positionValues.length < 3 || positionValues.length % 3 !== 0) {
    addDiagnostic(diagnostics, 1, 'error', 'glTF POSITION accessor must be VEC3 with at least one vertex.', 'HDR_MISSING_REQUIRED');
  } else {
    const positionCount = positionValues.length / 3;
    const hasNormals = Boolean(normalValues && normalValues.length >= positionCount * 3);
    if (hasNormals) {
      attributes.push({ name: 'normal3', components: 3, kind: 'float', known: true });
    }
    const hasColors = Boolean(colorValues && (colorValues.length === positionCount * 3 || colorValues.length === positionCount * 4));
    const colorComponents = hasColors && colorValues!.length === positionCount * 4 ? 4 : 3;
    if (hasColors) {
      attributes.push({
        name: colorComponents === 4 ? 'color4f' : 'color3f',
        components: colorComponents,
        kind: 'float',
        known: true
      });
    }

    for (let i = 0; i < positionCount; i += 1) {
      const row: number[] = [
        positionValues[i * 3],
        positionValues[i * 3 + 1],
        positionValues[i * 3 + 2]
      ];
      if (hasNormals && normalValues) {
        row.push(normalValues[i * 3], normalValues[i * 3 + 1], normalValues[i * 3 + 2]);
      }
      if (hasColors && colorValues) {
        row.push(colorValues[i * colorComponents], colorValues[i * colorComponents + 1], colorValues[i * colorComponents + 2]);
        if (colorComponents === 4) {
          row.push(colorValues[i * colorComponents + 3]);
        }
      }
      vertexRows.push(row);
      vertexRowLines.push(1);
    }

    if (indexValues && indexValues.length > 0) {
      for (let i = 0; i + 2 < indexValues.length; i += 3) {
        indices.push([Math.trunc(indexValues[i]), Math.trunc(indexValues[i + 1]), Math.trunc(indexValues[i + 2])]);
        indexRowLines.push(1);
      }
    }
  }

  const meshData: MeshData = {
    attributes,
    vertexRows,
    vertexRowLines,
    indices,
    indexRowLines,
    primitive: primitiveModeFromGltf(primitive?.mode),
    primitiveLine: 1,
    indexBase: 0,
    source
  };

  validateMesh(
    meshData,
    diagnostics,
    { value: null, line: null },
    { value: null, line: null }
  );

  diagnostics.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));

  return {
    mesh: meshData,
    diagnostics
  };
}
