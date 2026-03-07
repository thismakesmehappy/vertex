export type ProjectionMode = 'perspective' | 'orthographic';
export type CullingMode = 'none' | 'back' | 'front';
export type HandednessMode = 'right-handed' | 'left-handed';
export type WindingMode = 'CCW' | 'CW';
export type ShadingMode = 'unlit' | 'flat' | 'smooth';
export type ColorMode = 'solid' | 'per-vertex' | 'normals';

export type ViewDebugSettings = {
  wireframe: boolean;
  wireframeOnly: boolean;
  showVertexIndices: boolean;
  showFaceIndices: boolean;
  highlightOrphans: boolean;
  highlightDegenerates: boolean;
};

export type ViewRenderSettings = {
  projection: ProjectionMode;
  culling: CullingMode;
  handedness: HandednessMode;
  winding: WindingMode;
  shading: ShadingMode;
  colorMode: ColorMode;
  solidColor: string;
};

export type ViewportCameraState = {
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
};

export type SourceMappingConfidence = 'exact' | 'approximate' | 'unavailable';
export type InspectPickMode = 'face' | 'vertex';

export type DebugInspectPick = {
  kind: 'vertex' | 'face';
  index: number;
  sourceLine: number | null;
  confidence: SourceMappingConfidence;
  relatedSourceLines: number[];
};

export type DebugLineImpact = {
  line: number;
  vertexCount: number;
  faceCount: number;
  sampleVertexIndices: number[];
  sampleFaceIndices: number[];
};
