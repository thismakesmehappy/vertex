import type { Diagnostic, MeshData } from '../core/mesh/types';

type MeshViewportProps = {
  mesh: MeshData | null;
  diagnostics: Diagnostic[];
  width: number;
  height: number;
};

export function MeshViewport({ mesh, diagnostics, width, height }: MeshViewportProps): JSX.Element {
  return (
    <div
      data-testid="mesh-viewport"
      className="rounded-lg border border-border bg-muted p-3"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <p className="text-sm font-medium">Viewport Scaffold</p>
      <p className="text-xs text-muted-foreground">Milestone 4 will replace this with a full R3F/Three renderer.</p>
      <p className="mt-2 text-xs">Vertices: {mesh?.vertexRows.length ?? 0}</p>
      <p className="text-xs">Faces: {mesh?.indices.length ?? 0}</p>
      <p className="text-xs">Diagnostics: {diagnostics.length}</p>
    </div>
  );
}
