export type MeshSourceFormat = 'vtx' | 'obj' | 'gltf' | 'unknown';
export type ParseInputFormat = 'auto' | 'vtx' | 'obj' | 'gltf';

function stripBom(value: string): string {
  return value.replace(/^\uFEFF/, '');
}

function firstMeaningfulLine(text: string): string {
  const lines = stripBom(text).split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      continue;
    }
    return trimmed;
  }
  return '';
}

export function detectFormatFromFileName(fileName: string | null | undefined): MeshSourceFormat {
  if (!fileName) {
    return 'unknown';
  }
  const lower = fileName.toLowerCase().trim();
  if (lower.endsWith('.vtx') || lower.endsWith('.mesh')) {
    return 'vtx';
  }
  if (lower.endsWith('.obj')) {
    return 'obj';
  }
  if (lower.endsWith('.gltf')) {
    return 'gltf';
  }
  return 'unknown';
}

export function detectFormatFromText(source: string): MeshSourceFormat {
  const first = firstMeaningfulLine(source);
  if (!first) {
    return 'unknown';
  }

  if (/^!format\s+vertex-ascii\s+1\.0$/i.test(first)) {
    return 'vtx';
  }

  if (first.startsWith('{')) {
    const hasAsset = /"asset"\s*:\s*\{/.test(source);
    const hasVersion = /"version"\s*:\s*"2\.0"/.test(source);
    if (hasAsset && hasVersion) {
      return 'gltf';
    }
  }

  const hasObjSignal = /^\s*(v|vn|vt|f|o|g|usemtl|mtllib)\s+/m.test(source);
  if (hasObjSignal) {
    return 'obj';
  }

  return 'unknown';
}

export function resolveInputFormat(
  source: string,
  parseMode: ParseInputFormat,
  fileName?: string | null
): MeshSourceFormat {
  if (parseMode !== 'auto') {
    return parseMode;
  }
  const byName = detectFormatFromFileName(fileName);
  if (byName !== 'unknown') {
    return byName;
  }
  return detectFormatFromText(source);
}

