const greenHex = "#86efac";
const redHex = "#fca5a5";
const blueHex = "#93c5fd";
const gridMajorHex = "#000";
const gridMinorHex = "#999";
const labelFontSize = 18;
const labelFontWeight = 200;

type AxisVisualStyle = {
  lineColor: [number, number, number];
  tickColor: [number, number, number];
  tickHighlightColor: [number, number, number];
  labelColor: string;
};

type GridPlaneStyle = {
  majorColor: string;
  minorColor: string;
  opacity: number;
  lineWidth: number;
  rotation: [number, number, number];
  skipOriginMajorLine: boolean;
};

export const VIEWPORT_STYLE = {
  backgroundColor: '#f8fafc',
  mesh: {
    pointsSize: 0.03,
    pointsColor: '#0f172a',
    unlitColor: '#6b7280',
    litColor: '#9ca3af',
    vertexColorFallback: '#ffffff'
  },
  lighting: {
    ambientIntensity: 1,
    directionalPosition: [2, 4, 3] as [number, number, number],
    directionalIntensity: 0.85
  },
  axes: {
    extentScale: 1.6,
    extentMin: 1,
    lineWidth: 2,
    x: {
      lineColor: [0.8, 0, 0],
      tickColor: [1, 0.2, 0.2],
      tickHighlightColor: [1, 0.45, 0.45],
      labelColor: redHex,
    } as AxisVisualStyle,
    y: {
      lineColor: [0.1, .8, 0.2],
      tickColor: [0.2, 0.9, 0.2],
      tickHighlightColor: [0.45, 1, 0.45],
      labelColor: greenHex,
    } as AxisVisualStyle,
    z: {
      lineColor: [0.1, 0.3, .8],
      tickColor: [0.3, 0.5, 1],
      tickHighlightColor: [0.55, 0.7, 1],
      labelColor: blueHex,
    } as AxisVisualStyle,
    ticks: {
      minDivisions: 10,
      divisionsPerUnit: 10,
      halfSizeMin: 0.02,
      halfSizeScale: 0.025,
      highlightHalfSizeMin: 0.03,
      highlightHalfSizeScale: 0.04,
      highlightValues: [-1.5, -1, -0.5, 0.5, 1, 1.5] as number[],
      lineWidth: 1
    },
    labels: {
      fontFamily: 'Menlo, Monaco, Consolas, monospace',
      fontWeight: labelFontWeight,
      fontSizePx: labelFontSize,
      paddingXPx: 5,
      paddingYPx: 5,
      textYOffsetPx: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.76)',
      borderColor: 'rgba(241, 245, 249, 0.9)',
      borderWidthPx: 2,
      borderRadiusPx: 8,
      axisEndOffsetMin: 0.1,
      axisEndOffsetScale: 0.1,
      renderOrder: 5
    }
  },
  grids: {
    sizeScale: 2,
    sizeMin: 2,
    divisionsMin: 10,
    divisionsPerUnit: 10,
    centerLineOffsetMin: 0.001,
    centerLineOffsetScale: 0.0015,
    xz: {
      majorColor: gridMajorHex,
      minorColor: gridMinorHex,
      opacity: 0.58,
      lineWidth: 1,
      rotation: [0, 0, 0],
      skipOriginMajorLine: true
    } as GridPlaneStyle,
    xy: {
      majorColor: gridMajorHex,
      minorColor: gridMinorHex,
      opacity: 0.35,
      lineWidth: 1,
      rotation: [Math.PI / 2, 0, 0],
      skipOriginMajorLine: true
    } as GridPlaneStyle,
    yz: {
      majorColor: gridMajorHex,
      minorColor: gridMinorHex,
      opacity: 0.35,
      lineWidth: 1,
      rotation: [0, 0, Math.PI / 2],
      skipOriginMajorLine: true
    } as GridPlaneStyle
  },
  debug: {
    wireframe: {
      color: '#111827',
      opacity: 0.85,
      renderOrder: 6
    },
    orphanVertices: {
      color: '#ef4444',
      size: 0.055,
      renderOrder: 7
    },
    degenerateFaces: {
      lineColor: '#f59e0b',
      lineRadiusMin: 0.004,
      lineRadiusScale: 0.012,
      lineOpacity: 1,
      markerColor: '#facc15',
      markerDiameterPx: 12,
      markerBorderWidthPx: 2,
      markerBiasMin: 0.006,
      markerBiasScale: 0.02,
      renderOrder: 9
    },
    indices: {
      maxVertexLabels: 120,
      maxFaceLabels: 120,
      fontFamily: 'Menlo, Monaco, Consolas, monospace',
      fontWeight: labelFontWeight,
      vertexFontSizePx: labelFontSize,
      faceFontSizePx: labelFontSize,
      paddingXPx: 3,
      paddingYPx: 1,
      borderRadiusPx: 3,
      occlusionBiasMin: 0.005,
      occlusionBiasScale: 0.015,
      backgroundColor: 'rgba(15, 23, 42, 0.8)',
      borderColor: 'rgba(226, 232, 240, 0.9)',
      vertexTextColor: '#93c5fd',
      faceTextColor: '#fcd34d'
    }
  }
} as const;

export const VIEWPORT_STYLE_REV = JSON.stringify(VIEWPORT_STYLE);
