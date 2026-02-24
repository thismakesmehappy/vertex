export function forEachTriangleFan<T>(
  vertices: T[],
  visit: (a: T, b: T, c: T, triangleIndex: number) => void
): void {
  if (vertices.length < 3) {
    return;
  }
  let triangleIndex = 0;
  for (let i = 1; i + 1 < vertices.length; i += 1) {
    visit(vertices[0], vertices[i], vertices[i + 1], triangleIndex);
    triangleIndex += 1;
  }
}
