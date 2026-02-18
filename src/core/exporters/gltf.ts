import type { MeshData, PrimitiveMode } from '../mesh/types';

export type GltfIndexMode = 'indexed' | 'non-indexed';

export interface GltfExportOptions {
  indexMode?: GltfIndexMode;
}

type ColorSpec = {
  offset: number;
  components: 3 | 4;
  kind: 'int' | 'float';
};

type ExpandedGeometry = {
  positions: number[];
  normals: number[] | null;
  colors: number[] | null;
  indices: number[] | null;
  primitiveMode: PrimitiveMode;
};

type AccessorSpec = {
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC3' | 'VEC4';
  min?: number[];
  max?: number[];
};

type GltfDocument = {
  asset: {
    version: '2.0';
    generator: string;
  };
  scene: number;
  scenes: Array<{ nodes: number[] }>;
  nodes: Array<{ mesh: number }>;
  meshes: Array<{
    primitives: Array<{
      attributes: Record<string, number>;
      mode: number;
      indices?: number;
    }>;
  }>;
  accessors: Array<{
    bufferView: number;
    componentType: number;
    count: number;
    type: 'SCALAR' | 'VEC3' | 'VEC4';
    min?: number[];
    max?: number[];
  }>;
  bufferViews: Array<{
    buffer: number;
    byteOffset: number;
    byteLength: number;
    target?: number;
  }>;
  buffers: Array<{
    byteLength: number;
    uri: string;
  }>;
};

const GLTF_MODE_BY_PRIMITIVE: Record<PrimitiveMode, number> = {
  points: 0,
  triangles: 4,
  triangle_strip: 5,
  triangle_fan: 6
};

function getAttributeOffset(mesh: MeshData, targetName: string): number {
  let cursor = 0;
  for (const attr of mesh.attributes) {
    if (attr.name === targetName) {
      return cursor;
    }
    cursor += attr.components;
  }
  return -1;
}

function getColorSpec(mesh: MeshData): ColorSpec | null {
  const candidates: Array<{ name: string; components: 3 | 4; kind: 'int' | 'float' }> = [
    { name: 'color4f', components: 4, kind: 'float' },
    { name: 'color3f', components: 3, kind: 'float' },
    { name: 'color4i', components: 4, kind: 'int' },
    { name: 'color3i', components: 3, kind: 'int' }
  ];

  for (const candidate of candidates) {
    const offset = getAttributeOffset(mesh, candidate.name);
    if (offset !== -1) {
      return {
        offset,
        components: candidate.components,
        kind: candidate.kind
      };
    }
  }

  return null;
}

function isValidVertexIndex(mesh: MeshData, sourceIndex: number): boolean {
  return sourceIndex >= 0 && sourceIndex < mesh.vertexRows.length;
}

function convertFaceIndex(mesh: MeshData, value: number): number {
  return value - mesh.indexBase;
}

function pushVertexData(
  mesh: MeshData,
  rowIndex: number,
  positionOffset: number,
  normalOffset: number,
  colorSpec: ColorSpec | null,
  positions: number[],
  normals: number[] | null,
  colors: number[] | null
): void {
  const row = mesh.vertexRows[rowIndex];
  positions.push(row[positionOffset], row[positionOffset + 1], row[positionOffset + 2]);

  if (normals && normalOffset !== -1) {
    normals.push(row[normalOffset], row[normalOffset + 1], row[normalOffset + 2]);
  }

  if (colors && colorSpec) {
    const divisor = colorSpec.kind === 'int' ? 255 : 1;
    const r = row[colorSpec.offset] / divisor;
    const g = row[colorSpec.offset + 1] / divisor;
    const b = row[colorSpec.offset + 2] / divisor;
    const a = colorSpec.components === 4 ? row[colorSpec.offset + 3] / divisor : 1;
    colors.push(r, g, b, a);
  }
}

function buildExpandedGeometry(mesh: MeshData, indexMode: GltfIndexMode): ExpandedGeometry | null {
  const positionOffset = getAttributeOffset(mesh, 'vertex3');
  if (positionOffset === -1 || mesh.vertexRows.length === 0) {
    return null;
  }

  const normalOffset = getAttributeOffset(mesh, 'normal3');
  const colorSpec = getColorSpec(mesh);
  const normals: number[] | null = normalOffset === -1 ? null : [];
  const colors: number[] | null = colorSpec ? [] : null;

  if (indexMode === 'indexed') {
    const positions: number[] = [];
    for (let rowIndex = 0; rowIndex < mesh.vertexRows.length; rowIndex += 1) {
      pushVertexData(mesh, rowIndex, positionOffset, normalOffset, colorSpec, positions, normals, colors);
    }

    const indices: number[] = [];
    if (mesh.indices.length > 0) {
      for (const face of mesh.indices) {
        const a = convertFaceIndex(mesh, face[0]);
        const b = convertFaceIndex(mesh, face[1]);
        const c = convertFaceIndex(mesh, face[2]);
        if (!isValidVertexIndex(mesh, a) || !isValidVertexIndex(mesh, b) || !isValidVertexIndex(mesh, c)) {
          continue;
        }
        indices.push(a, b, c);
      }
    } else {
      for (let i = 0; i < mesh.vertexRows.length; i += 1) {
        indices.push(i);
      }
    }

    return {
      positions,
      normals,
      colors,
      indices,
      primitiveMode: mesh.primitive
    };
  }

  if (mesh.indices.length === 0) {
    const positions: number[] = [];
    for (let rowIndex = 0; rowIndex < mesh.vertexRows.length; rowIndex += 1) {
      pushVertexData(mesh, rowIndex, positionOffset, normalOffset, colorSpec, positions, normals, colors);
    }

    return {
      positions,
      normals,
      colors,
      indices: null,
      primitiveMode: mesh.primitive
    };
  }

  const positions: number[] = [];
  for (const face of mesh.indices) {
    for (const rawIndex of face) {
      const rowIndex = convertFaceIndex(mesh, rawIndex);
      if (!isValidVertexIndex(mesh, rowIndex)) {
        continue;
      }
      pushVertexData(mesh, rowIndex, positionOffset, normalOffset, colorSpec, positions, normals, colors);
    }
  }

  return {
    positions,
    normals,
    colors,
    indices: null,
    primitiveMode: 'triangles'
  };
}

function toUint8Array(view: ArrayBufferView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

function encodeBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';

  for (let i = 0; i < bytes.length; i += 3) {
    const first = bytes[i];
    const second = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const third = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (first << 16) | (second << 8) | third;

    output += alphabet[(triple >> 18) & 63];
    output += alphabet[(triple >> 12) & 63];
    output += i + 1 < bytes.length ? alphabet[(triple >> 6) & 63] : '=';
    output += i + 2 < bytes.length ? alphabet[triple & 63] : '=';
  }

  return output;
}

function getMinMaxVec3(positions: number[]): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i + 2 < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
  }

  return { min, max };
}

export function exportGltf(mesh: MeshData, options?: GltfExportOptions): string {
  const indexMode = options?.indexMode ?? 'indexed';
  const geometry = buildExpandedGeometry(mesh, indexMode);
  if (!geometry || geometry.positions.length === 0) {
    return '';
  }

  const bufferViews: GltfDocument['bufferViews'] = [];
  const accessors: GltfDocument['accessors'] = [];
  const binaryChunks: Uint8Array[] = [];
  let byteLength = 0;

  function appendBytes(bytes: Uint8Array, target?: number): number {
    const pad = (4 - (byteLength % 4)) % 4;
    if (pad > 0) {
      binaryChunks.push(new Uint8Array(pad));
      byteLength += pad;
    }

    const bufferViewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: bytes.byteLength,
      ...(target ? { target } : {})
    });
    binaryChunks.push(bytes);
    byteLength += bytes.byteLength;
    return bufferViewIndex;
  }

  function addAccessor(bytes: Uint8Array, spec: AccessorSpec, target?: number): number {
    const bufferView = appendBytes(bytes, target);
    const accessorIndex = accessors.length;
    accessors.push({
      bufferView,
      componentType: spec.componentType,
      count: spec.count,
      type: spec.type,
      ...(spec.min ? { min: spec.min } : {}),
      ...(spec.max ? { max: spec.max } : {})
    });
    return accessorIndex;
  }

  const positionArray = new Float32Array(geometry.positions);
  const positionMinMax = getMinMaxVec3(geometry.positions);
  const positionAccessor = addAccessor(
    toUint8Array(positionArray),
    {
      componentType: 5126,
      count: positionArray.length / 3,
      type: 'VEC3',
      min: positionMinMax.min,
      max: positionMinMax.max
    },
    34962
  );

  const attributes: Record<string, number> = {
    POSITION: positionAccessor
  };

  if (geometry.normals && geometry.normals.length === geometry.positions.length) {
    const normalArray = new Float32Array(geometry.normals);
    const normalAccessor = addAccessor(
      toUint8Array(normalArray),
      {
        componentType: 5126,
        count: normalArray.length / 3,
        type: 'VEC3'
      },
      34962
    );
    attributes.NORMAL = normalAccessor;
  }

  if (geometry.colors && geometry.colors.length > 0) {
    const colorArray = new Float32Array(geometry.colors);
    const colorAccessor = addAccessor(
      toUint8Array(colorArray),
      {
        componentType: 5126,
        count: colorArray.length / 4,
        type: 'VEC4'
      },
      34962
    );
    attributes.COLOR_0 = colorAccessor;
  }

  let indicesAccessor: number | undefined;
  if (geometry.indices && geometry.indices.length > 0) {
    let maxIndex = 0;
    for (const index of geometry.indices) {
      if (index > maxIndex) {
        maxIndex = index;
      }
    }

    if (maxIndex <= 65535) {
      const indexArray = new Uint16Array(geometry.indices);
      indicesAccessor = addAccessor(
        toUint8Array(indexArray),
        {
          componentType: 5123,
          count: indexArray.length,
          type: 'SCALAR'
        },
        34963
      );
    } else {
      const indexArray = new Uint32Array(geometry.indices);
      indicesAccessor = addAccessor(
        toUint8Array(indexArray),
        {
          componentType: 5125,
          count: indexArray.length,
          type: 'SCALAR'
        },
        34963
      );
    }
  }

  const allBytes = new Uint8Array(byteLength);
  let cursor = 0;
  for (const chunk of binaryChunks) {
    allBytes.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  const primitive = {
    attributes,
    mode: GLTF_MODE_BY_PRIMITIVE[geometry.primitiveMode],
    ...(typeof indicesAccessor === 'number' ? { indices: indicesAccessor } : {})
  };

  const gltf: GltfDocument = {
    asset: {
      version: '2.0',
      generator: 'vertex'
    },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [primitive] }],
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: allBytes.byteLength,
        uri: `data:application/octet-stream;base64,${encodeBase64(allBytes)}`
      }
    ]
  };

  return `${JSON.stringify(gltf, null, 2)}\n`;
}
