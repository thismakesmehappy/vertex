import type { MeshData, ParseResult } from './types';

const COLOR_ATTRIBUTE_NAMES = new Set(['color3f', 'color4f', 'color3i', 'color4i']);

export function meshHasAttribute(mesh: MeshData | null | undefined, name: string): boolean {
  return Boolean(mesh?.attributes.some((attribute) => attribute.name === name));
}

export function meshHasNormals(mesh: MeshData | null | undefined): boolean {
  return meshHasAttribute(mesh, 'normal3');
}

export function meshHasVertexColor(mesh: MeshData | null | undefined): boolean {
  return Boolean(mesh?.attributes.some((attribute) => COLOR_ATTRIBUTE_NAMES.has(attribute.name)));
}

export function parseResultHasNormals(parsed: ParseResult | null | undefined): boolean {
  return meshHasNormals(parsed?.mesh);
}

export function parseResultHasVertexColor(parsed: ParseResult | null | undefined): boolean {
  return meshHasVertexColor(parsed?.mesh);
}
