import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  FrontSide,
  MathUtils,
  Mesh as ThreeMesh,
  Object3D,
  Quaternion,
  Vector3,
  BackSide,
  DirectionalLight as ThreeDirectionalLight,
  OrthographicCamera,
  PerspectiveCamera
} from 'three';
import type { MeshData } from '../core/mesh/types';
import { VIEWPORT_STYLE, VIEWPORT_STYLE_REV } from './viewportStyle';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';
type ColorMode = 'solid' | 'per-vertex' | 'normals';

type MeshViewportProps = {
  mesh: MeshData | null;
  projection: ProjectionMode;
  culling: CullingMode;
  handedness: HandednessMode;
  winding: WindingMode;
  shading: ShadingMode;
  colorMode: ColorMode;
  solidColor: string;
  debugWireframe: boolean;
  debugWireframeOnly: boolean;
  debugShowVertexIndices: boolean;
  debugShowFaceIndices: boolean;
  debugHighlightOrphans: boolean;
  debugHighlightDegenerates: boolean;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  debugLabelSourceRowsEnabled?: boolean;
  onDebugLabelPick?: (pick: { kind: 'vertex' | 'face'; index: number; sourceLine: number }) => void;
};

type RenderData = {
  geometry: BufferGeometry;
  primitive: 'mesh' | 'points';
  hasIndexedFaces: boolean;
  useVertexColor: boolean;
  positions: Float32Array;
  triangles: number[];
  vertexSourceLines: number[];
  faceSourceLines: number[];
  orphanVertexIndices: number[];
  degenerateFaceIndices: Array<[number, number, number]>;
  center: Vector3;
  radius: number;
};

type TriangleBuildResult = {
  triangles: number[];
  faceSourceLines: number[];
};

const HTML_OVERLAY_Z_INDEX_RANGE: [number, number] = [10, 0];

function getAttributeOffset(mesh: MeshData, name: string): number {
  let cursor = 0;
  for (const attribute of mesh.attributes) {
    if (attribute.name === name) {
      return cursor;
    }
    cursor += attribute.components;
  }
  return -1;
}

function getColorOffset(mesh: MeshData): { offset: number; kind: 'int' | 'float' } | null {
  const candidates: Array<{ name: string; kind: 'int' | 'float' }> = [
    { name: 'color3f', kind: 'float' },
    { name: 'color4f', kind: 'float' },
    { name: 'color3i', kind: 'int' },
    { name: 'color4i', kind: 'int' }
  ];

  for (const candidate of candidates) {
    const offset = getAttributeOffset(mesh, candidate.name);
    if (offset !== -1) {
      return { offset, kind: candidate.kind };
    }
  }
  return null;
}

function getTriangles(mesh: MeshData): TriangleBuildResult {
  const triangles: number[] = [];
  const faceSourceLines: number[] = [];
  const vertexCount = mesh.vertexRows.length;

  if (mesh.indices.length > 0) {
    for (let faceIndex = 0; faceIndex < mesh.indices.length; faceIndex += 1) {
      const triangle = mesh.indices[faceIndex];
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
        continue;
      }
      triangles.push(a, b, c);
      faceSourceLines.push(mesh.indexRowLines[faceIndex] ?? -1);
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangles') {
    for (let i = 0; i + 2 < vertexCount; i += 3) {
      triangles.push(i, i + 1, i + 2);
      faceSourceLines.push(mesh.vertexRowLines[i] ?? -1);
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangle_strip') {
    for (let i = 0; i + 2 < vertexCount; i += 1) {
      if (i % 2 === 0) {
        triangles.push(i, i + 1, i + 2);
      } else {
        triangles.push(i + 1, i, i + 2);
      }
      faceSourceLines.push(mesh.vertexRowLines[i] ?? -1);
    }
    return { triangles, faceSourceLines };
  }

  if (mesh.primitive === 'triangle_fan') {
    for (let i = 1; i + 1 < vertexCount; i += 1) {
      triangles.push(0, i, i + 1);
      faceSourceLines.push(mesh.vertexRowLines[0] ?? -1);
    }
  }

  return { triangles, faceSourceLines };
}

function buildRenderData(
  mesh: MeshData,
  handedness: HandednessMode,
  winding: WindingMode,
  shading: ShadingMode,
  colorMode: ColorMode
): RenderData | null {
  const positionOffset = getAttributeOffset(mesh, 'vertex3');
  if (positionOffset === -1 || mesh.vertexRows.length === 0) {
    return null;
  }

  const normalOffset = getAttributeOffset(mesh, 'normal3');
  const colorDef = getColorOffset(mesh);
  const handednessScale = handedness === 'left-handed' ? -1 : 1;
  const colorModeResolved: ColorMode =
    colorMode === 'per-vertex' && colorDef
      ? 'per-vertex'
      : colorMode === 'normals' && normalOffset !== -1
        ? 'normals'
        : 'solid';

  const positions = new Float32Array(mesh.vertexRows.length * 3);
  const normals = normalOffset === -1 ? null : new Float32Array(mesh.vertexRows.length * 3);
  const colors = colorModeResolved === 'solid' ? null : new Float32Array(mesh.vertexRows.length * 3);

  for (let i = 0; i < mesh.vertexRows.length; i += 1) {
    const row = mesh.vertexRows[i];
    positions[i * 3] = row[positionOffset];
    positions[i * 3 + 1] = row[positionOffset + 1];
    positions[i * 3 + 2] = row[positionOffset + 2] * handednessScale;

    if (normals && normalOffset !== -1) {
      const nx = row[normalOffset];
      const ny = row[normalOffset + 1];
      const nz = row[normalOffset + 2] * handednessScale;
      const magnitude = Math.hypot(nx, ny, nz);
      const safeMagnitude = magnitude > 0 ? magnitude : 1;
      normals[i * 3] = nx / safeMagnitude;
      normals[i * 3 + 1] = ny / safeMagnitude;
      normals[i * 3 + 2] = nz / safeMagnitude;
    }

    if (colors) {
      if (colorModeResolved === 'per-vertex' && colorDef) {
        const scale = colorDef.kind === 'int' ? 255 : 1;
        colors[i * 3] = row[colorDef.offset] / scale;
        colors[i * 3 + 1] = row[colorDef.offset + 1] / scale;
        colors[i * 3 + 2] = row[colorDef.offset + 2] / scale;
      } else if (colorModeResolved === 'normals' && normalOffset !== -1) {
        const nx = row[normalOffset];
        const ny = row[normalOffset + 1];
        const nz = row[normalOffset + 2] * handednessScale;
        const magnitude = Math.hypot(nx, ny, nz);
        const safeMagnitude = magnitude > 0 ? magnitude : 1;
        colors[i * 3] = nx / safeMagnitude * 0.5 + 0.5;
        colors[i * 3 + 1] = ny / safeMagnitude * 0.5 + 0.5;
        colors[i * 3 + 2] = nz / safeMagnitude * 0.5 + 0.5;
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  if (colors) {
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }

  const orphanVertexIndices: number[] = [];
  const degenerateFaceIndices: Array<[number, number, number]> = [];
  const vertexSourceLines = mesh.vertexRows.map((_, index) => mesh.vertexRowLines[index] ?? -1);
  if (mesh.indices.length > 0) {
    const usedVertexIndices = new Set<number>();
    for (const triangle of mesh.indices) {
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      const isInRange =
        a >= 0 &&
        b >= 0 &&
        c >= 0 &&
        a < mesh.vertexRows.length &&
        b < mesh.vertexRows.length &&
        c < mesh.vertexRows.length;
      if (!isInRange) {
        continue;
      }
      usedVertexIndices.add(a);
      usedVertexIndices.add(b);
      usedVertexIndices.add(c);
      if (new Set([a, b, c]).size !== 3) {
        degenerateFaceIndices.push([a, b, c]);
      }
    }

    for (let vertexIndex = 0; vertexIndex < mesh.vertexRows.length; vertexIndex += 1) {
      if (!usedVertexIndices.has(vertexIndex)) {
        orphanVertexIndices.push(vertexIndex);
      }
    }
  }

  if (mesh.primitive === 'points' && mesh.indices.length === 0) {
    geometry.computeBoundingSphere();
    const fallbackSphere = geometry.boundingSphere;
    return {
      geometry,
      primitive: 'points',
      hasIndexedFaces: mesh.indices.length > 0,
      useVertexColor: Boolean(colors),
      positions,
      triangles: [],
      vertexSourceLines,
      faceSourceLines: [],
      orphanVertexIndices,
      degenerateFaceIndices,
      center: fallbackSphere ? fallbackSphere.center.clone() : new Vector3(0, 0, 0),
      radius: Math.max(fallbackSphere?.radius ?? 1, 0.001)
    };
  }

  const { triangles, faceSourceLines } = getTriangles(mesh);
  const flipForHandedness = handedness === 'left-handed';
  const flipForWinding = winding === 'CW';
  const shouldFlip = flipForHandedness !== flipForWinding;

  if (shouldFlip) {
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      const tmp = triangles[i + 1];
      triangles[i + 1] = triangles[i + 2];
      triangles[i + 2] = tmp;
    }
  }

  geometry.setIndex(triangles);

  if (shading === 'smooth' && normals) {
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  } else if (shading !== 'unlit') {
    geometry.computeVertexNormals();
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const box = geometry.boundingBox ?? new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const center = box.getCenter(new Vector3());
  const radius = Math.max(geometry.boundingSphere?.radius ?? box.getSize(new Vector3()).length() * 0.5, 0.001);

  return {
    geometry,
    primitive: 'mesh',
    hasIndexedFaces: mesh.indices.length > 0,
    useVertexColor: Boolean(colors),
    positions,
    triangles,
    vertexSourceLines,
    faceSourceLines,
    orphanVertexIndices,
    degenerateFaceIndices,
    center,
    radius
  };
}

function OrbitCamera({
  center,
  radius,
  rotationX,
  rotationY,
  cameraRadiusScale
}: {
  center: Vector3;
  radius: number;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
}): null {
  const { camera, size } = useThree();

  useEffect(() => {
    const margin = 1.1;
    const paddedRadius = Math.max(radius * margin, 0.01);
    const orbitScale = Math.max(1, cameraRadiusScale);
    const yaw = MathUtils.degToRad(rotationY);
    const pitch = MathUtils.degToRad(MathUtils.clamp(rotationX, -90, 90));
    const cosPitch = Math.cos(pitch);
    const direction = new Vector3(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch).normalize();

    if (camera instanceof PerspectiveCamera) {
      const fovRadians = MathUtils.degToRad(camera.fov || 50);
      const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
      const halfVerticalFov = Math.max(fovRadians / 2, 0.01);
      const halfHorizontalFov = Math.max(2 * Math.atan(Math.tan(halfVerticalFov) * Math.max(aspect, 0.01)) * 0.5, 0.01);
      const fitDistanceVertical = paddedRadius / Math.sin(halfVerticalFov);
      const fitDistanceHorizontal = paddedRadius / Math.sin(halfHorizontalFov);
      const fitDistance = Math.max(fitDistanceVertical, fitDistanceHorizontal);
      const distance = fitDistance * orbitScale;
      camera.position.copy(center.clone().add(direction.multiplyScalar(distance)));
      camera.near = Math.max(0.01, distance - paddedRadius * 2.2);
      camera.far = Math.max(1000, distance + paddedRadius * 20);
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      return;
    }

    if (camera instanceof OrthographicCamera) {
      const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
      const safeAspect = Math.max(aspect, 0.01);
      const orthoHalfHeight = safeAspect < 1 ? (paddedRadius * orbitScale) / safeAspect : paddedRadius * orbitScale;
      camera.top = orthoHalfHeight;
      camera.bottom = -orthoHalfHeight;
      camera.right = orthoHalfHeight * safeAspect;
      camera.left = -orthoHalfHeight * safeAspect;
      camera.near = 0.01;
      camera.far = Math.max(1000, paddedRadius * 60);
      camera.position.copy(center.clone().add(direction.multiplyScalar(paddedRadius * 3)));
      camera.lookAt(center);
      camera.updateProjectionMatrix();
    }
  }, [camera, cameraRadiusScale, center, radius, rotationX, rotationY, size.height, size.width]);

  return null;
}

function CameraRelativeDirectionalLight({
  target,
  offset,
  intensity
}: {
  target: Vector3;
  offset: [number, number, number];
  intensity: number;
}): JSX.Element {
  const { camera, scene } = useThree();
  const lightRef = useRef<ThreeDirectionalLight | null>(null);
  const offsetVector = useMemo(() => new Vector3(offset[0], offset[1], offset[2]), [offset]);
  const worldOffset = useRef(new Vector3());

  useEffect(() => {
    const light = lightRef.current;
    if (!light) {
      return;
    }
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useFrame(() => {
    const light = lightRef.current;
    if (!light) {
      return;
    }

    worldOffset.current.copy(offsetVector).applyQuaternion(camera.quaternion);
    light.position.copy(camera.position).add(worldOffset.current);
    light.target.position.copy(target);
    light.target.updateMatrixWorld();
  });

  return <directionalLight ref={lightRef} intensity={intensity} />;
}

function AxisTicks({
  extent,
  divisions = 10
}: {
  extent: number;
  divisions?: number;
}): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [];
    const colorValues: number[] = [];
    const highlightedTicks = VIEWPORT_STYLE.axes.ticks.highlightValues;
    const steps = Math.max(2, divisions);
    const step = extent / steps;
    const tickHalf = Math.max(VIEWPORT_STYLE.axes.ticks.halfSizeMin, extent * VIEWPORT_STYLE.axes.ticks.halfSizeScale);
    const tickHalfHighlighted = Math.max(
      VIEWPORT_STYLE.axes.ticks.highlightHalfSizeMin,
      extent * VIEWPORT_STYLE.axes.ticks.highlightHalfSizeScale
    );

    function pushLine(
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      color: [number, number, number]
    ): void {
      positionValues.push(ax, ay, az, bx, by, bz);
      colorValues.push(color[0], color[1], color[2], color[0], color[1], color[2]);
    }

    for (let i = -steps; i <= steps; i += 1) {
      if (i === 0) {
        continue;
      }

      const tick = i * step;
      pushLine(tick, -tickHalf, 0, tick, tickHalf, 0, VIEWPORT_STYLE.axes.x.tickColor);
      pushLine(-tickHalf, tick, 0, tickHalf, tick, 0, VIEWPORT_STYLE.axes.y.tickColor);
      pushLine(0, -tickHalf, tick, 0, tickHalf, tick, VIEWPORT_STYLE.axes.z.tickColor);
    }

    for (const tick of highlightedTicks) {
      if (Math.abs(tick) > extent) {
        continue;
      }
      pushLine(tick, -tickHalfHighlighted, 0, tick, tickHalfHighlighted, 0, VIEWPORT_STYLE.axes.x.tickHighlightColor);
      pushLine(-tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, 0, VIEWPORT_STYLE.axes.y.tickHighlightColor);
      pushLine(0, -tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, VIEWPORT_STYLE.axes.z.tickHighlightColor);
    }

    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [divisions, extent]);

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial linewidth={VIEWPORT_STYLE.axes.ticks.lineWidth} vertexColors toneMapped={false} />
    </lineSegments>
  );
}

function AxisLines({ extent }: { extent: number }): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [
      -extent,
      0,
      0,
      extent,
      0,
      0,
      0,
      -extent,
      0,
      0,
      extent,
      0,
      0,
      0,
      -extent,
      0,
      0,
      extent
    ];
    const colorValues: number[] = [
      ...VIEWPORT_STYLE.axes.x.lineColor,
      ...VIEWPORT_STYLE.axes.x.lineColor,
      ...VIEWPORT_STYLE.axes.y.lineColor,
      ...VIEWPORT_STYLE.axes.y.lineColor,
      ...VIEWPORT_STYLE.axes.z.lineColor,
      ...VIEWPORT_STYLE.axes.z.lineColor
    ];
    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [extent]);

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial linewidth={VIEWPORT_STYLE.axes.lineWidth} vertexColors toneMapped={false} />
    </lineSegments>
  );
}

function AxisLabelTag({
  text,
  color,
  position,
  occludeTargets,
  styleRev
}: {
  text: string;
  color: string;
  position: [number, number, number];
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
}): JSX.Element {
  const style = VIEWPORT_STYLE.axes.labels;

  return (
    <Html
      key={`${text}-${styleRev}`}
      position={position}
      center
      transform={false}
      zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
      occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
    >
      <div
        style={{
          color,
          background: style.backgroundColor,
          border: `${style.borderWidthPx}px solid ${style.borderColor}`,
          borderRadius: `${style.borderRadiusPx}px`,
          padding: `${style.paddingYPx}px ${style.paddingXPx}px`,
          fontFamily: style.fontFamily,
          fontWeight: style.fontWeight,
          fontSize: `${style.fontSizePx}px`,
          lineHeight: 1,
          transform: `translateY(${style.textYOffsetPx}px)`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          userSelect: 'none'
        }}
      >
        {text}
      </div>
    </Html>
  );
}

function AxisDirectionLabels({
  extent,
  occludeTargets,
  styleRev
}: {
  extent: number;
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
}): JSX.Element {
  const axisEnd = extent + Math.max(VIEWPORT_STYLE.axes.labels.axisEndOffsetMin, extent * VIEWPORT_STYLE.axes.labels.axisEndOffsetScale);

  return (
    <>
      <AxisLabelTag
        text="+X"
        color={VIEWPORT_STYLE.axes.x.labelColor}
        position={[axisEnd, 0, 0]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
      <AxisLabelTag
        text="-X"
        color={VIEWPORT_STYLE.axes.x.labelColor}
        position={[-axisEnd, 0, 0]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
      <AxisLabelTag
        text="+Y"
        color={VIEWPORT_STYLE.axes.y.labelColor}
        position={[0, axisEnd, 0]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
      <AxisLabelTag
        text="-Y"
        color={VIEWPORT_STYLE.axes.y.labelColor}
        position={[0, -axisEnd, 0]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
      <AxisLabelTag
        text="+Z"
        color={VIEWPORT_STYLE.axes.z.labelColor}
        position={[0, 0, axisEnd]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
      <AxisLabelTag
        text="-Z"
        color={VIEWPORT_STYLE.axes.z.labelColor}
        position={[0, 0, -axisEnd]}
        occludeTargets={occludeTargets}
        styleRev={styleRev}
      />
    </>
  );
}

function PlaneGrid({
  size,
  divisions,
  majorColor,
  minorColor,
  opacity,
  lineWidth,
  rotation,
  position,
  skipOriginMajorLine
}: {
  size: number;
  divisions: number;
  majorColor: string;
  minorColor: string;
  opacity: number;
  lineWidth: number;
  rotation: [number, number, number];
  position: [number, number, number];
  skipOriginMajorLine: boolean;
}): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [];
    const colorValues: number[] = [];

    const safeDivisions = Math.max(1, divisions);
    const half = size * 0.5;
    const step = size / safeDivisions;
    const major = new Color(majorColor);
    const minor = new Color(minorColor);
    const originTolerance = step * 0.25;

    function pushLine(
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      color: Color
    ): void {
      positionValues.push(ax, ay, az, bx, by, bz);
      colorValues.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }

    for (let i = 0; i <= safeDivisions; i += 1) {
      const coord = -half + i * step;
      const isOrigin = Math.abs(coord) <= originTolerance;
      if (skipOriginMajorLine && isOrigin) {
        continue;
      }
      const color = isOrigin ? major : minor;
      pushLine(-half, 0, coord, half, 0, coord, color);
      pushLine(coord, 0, -half, coord, 0, half, color);
    }

    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [divisions, majorColor, minorColor, size, skipOriginMajorLine]);

  return (
    <lineSegments position={position} rotation={rotation}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        linewidth={lineWidth}
        opacity={opacity}
        transparent={opacity < 1}
        vertexColors
        toneMapped={false}
      />
    </lineSegments>
  );
}

function readPosition(positions: Float32Array, vertexIndex: number): [number, number, number] {
  const cursor = vertexIndex * 3;
  return [positions[cursor], positions[cursor + 1], positions[cursor + 2]];
}

function DebugIndexOverlay({
  renderData,
  showVertexLabels,
  showFaceLabels,
  occludeTargets,
  styleRev,
  labelSourceRowsEnabled = false,
  onLabelPick
}: {
  renderData: RenderData;
  showVertexLabels: boolean;
  showFaceLabels: boolean;
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
  labelSourceRowsEnabled?: boolean;
  onLabelPick?: (pick: { kind: 'vertex' | 'face'; index: number; sourceLine: number }) => void;
}): JSX.Element {
  const [hoveredLabelId, setHoveredLabelId] = useState<string | null>(null);
  const { vertexLabels, faceLabels } = useMemo(() => {
    const vertexEntries: Array<{
      id: string;
      kind: 'vertex';
      index: number;
      sourceLine: number | null;
      position: [number, number, number];
      baseText: string;
    }> = [];
    const faceEntries: Array<{
      id: string;
      kind: 'face';
      index: number;
      sourceLine: number | null;
      position: [number, number, number];
      baseText: string;
    }> = [];
    const center = renderData.center;
    const biasDistance = Math.max(
      renderData.radius * VIEWPORT_STYLE.debug.indices.occlusionBiasScale,
      VIEWPORT_STYLE.debug.indices.occlusionBiasMin
    );

    function outwardBias(position: [number, number, number]): [number, number, number] {
      const dx = position[0] - center.x;
      const dy = position[1] - center.y;
      const dz = position[2] - center.z;
      const length = Math.hypot(dx, dy, dz);
      if (length === 0) {
        return position;
      }
      const scale = biasDistance / length;
      return [position[0] + dx * scale, position[1] + dy * scale, position[2] + dz * scale];
    }

    if (showVertexLabels) {
      const vertexLimit = Math.min(renderData.positions.length / 3, VIEWPORT_STYLE.debug.indices.maxVertexLabels);
      for (let vertexIndex = 0; vertexIndex < vertexLimit; vertexIndex += 1) {
        const position = readPosition(renderData.positions, vertexIndex);
        const sourceLine = renderData.vertexSourceLines[vertexIndex];
        vertexEntries.push({
          id: `v-${vertexIndex}`,
          kind: 'vertex',
          index: vertexIndex,
          sourceLine: Number.isInteger(sourceLine) && sourceLine > 0 ? sourceLine : null,
          position: outwardBias(position),
          baseText: `v${vertexIndex}`
        });
      }
    }

    if (showFaceLabels) {
      const faceLimit = Math.min(renderData.triangles.length / 3, VIEWPORT_STYLE.debug.indices.maxFaceLabels);
      for (let faceIndex = 0; faceIndex < faceLimit; faceIndex += 1) {
        const cursor = faceIndex * 3;
        const a = renderData.triangles[cursor];
        const b = renderData.triangles[cursor + 1];
        const c = renderData.triangles[cursor + 2];
        const av = readPosition(renderData.positions, a);
        const bv = readPosition(renderData.positions, b);
        const cv = readPosition(renderData.positions, c);
        const centroid: [number, number, number] = [(av[0] + bv[0] + cv[0]) / 3, (av[1] + bv[1] + cv[1]) / 3, (av[2] + bv[2] + cv[2]) / 3];
        const sourceLine = renderData.faceSourceLines[faceIndex];
        faceEntries.push({
          id: `f-${faceIndex}`,
          kind: 'face',
          index: faceIndex,
          sourceLine: Number.isInteger(sourceLine) && sourceLine > 0 ? sourceLine : null,
          position: outwardBias(centroid),
          baseText: `f${faceIndex}`
        });
      }
    }

    return { vertexLabels: vertexEntries, faceLabels: faceEntries };
  }, [
    renderData.center,
    renderData.faceSourceLines,
    renderData.positions,
    renderData.radius,
    renderData.triangles,
    renderData.vertexSourceLines,
    showFaceLabels,
    showVertexLabels
  ]);

  return (
    <>
      {vertexLabels.map((entry) => (
        <Html
          key={`${entry.id}-${styleRev}`}
          position={entry.position}
          center
          transform={false}
          zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
          occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
        >
          <div
            onPointerDown={(event) => event.stopPropagation()}
            onPointerEnter={() => setHoveredLabelId(entry.id)}
            onPointerLeave={() => setHoveredLabelId((current) => (current === entry.id ? null : current))}
            onClick={(event) => {
              event.stopPropagation();
              if (!labelSourceRowsEnabled || !entry.sourceLine || !onLabelPick) {
                return;
              }
              onLabelPick({ kind: entry.kind, index: entry.index, sourceLine: entry.sourceLine });
            }}
            style={{
              color: VIEWPORT_STYLE.debug.indices.vertexTextColor,
              background: VIEWPORT_STYLE.debug.indices.backgroundColor,
              borderRadius: `${VIEWPORT_STYLE.debug.indices.borderRadiusPx}px`,
              padding: `${VIEWPORT_STYLE.debug.indices.paddingYPx}px ${VIEWPORT_STYLE.debug.indices.paddingXPx}px`,
              fontFamily: VIEWPORT_STYLE.debug.indices.fontFamily,
              fontWeight: VIEWPORT_STYLE.debug.indices.fontWeight,
              fontSize: `${VIEWPORT_STYLE.debug.indices.vertexFontSizePx}px`,
              lineHeight: 1,
              border: `1px solid ${VIEWPORT_STYLE.debug.indices.borderColor}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              whiteSpace: 'nowrap',
              pointerEvents: 'auto',
              userSelect: 'none',
              cursor: labelSourceRowsEnabled && entry.sourceLine ? 'pointer' : 'default'
            }}
          >
            {entry.baseText}
            {labelSourceRowsEnabled && entry.sourceLine && hoveredLabelId === entry.id ? ` @ L${entry.sourceLine}` : ''}
          </div>
        </Html>
      ))}
      {faceLabels.map((entry) => (
        <Html
          key={`${entry.id}-${styleRev}`}
          position={entry.position}
          center
          transform={false}
          zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
          occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
        >
          <div
            onPointerDown={(event) => event.stopPropagation()}
            onPointerEnter={() => setHoveredLabelId(entry.id)}
            onPointerLeave={() => setHoveredLabelId((current) => (current === entry.id ? null : current))}
            onClick={(event) => {
              event.stopPropagation();
              if (!labelSourceRowsEnabled || !entry.sourceLine || !onLabelPick) {
                return;
              }
              onLabelPick({ kind: entry.kind, index: entry.index, sourceLine: entry.sourceLine });
            }}
            style={{
              color: VIEWPORT_STYLE.debug.indices.faceTextColor,
              background: VIEWPORT_STYLE.debug.indices.backgroundColor,
              borderRadius: `${VIEWPORT_STYLE.debug.indices.borderRadiusPx}px`,
              padding: `${VIEWPORT_STYLE.debug.indices.paddingYPx}px ${VIEWPORT_STYLE.debug.indices.paddingXPx}px`,
              fontFamily: VIEWPORT_STYLE.debug.indices.fontFamily,
              fontWeight: VIEWPORT_STYLE.debug.indices.fontWeight,
              fontSize: `${VIEWPORT_STYLE.debug.indices.faceFontSizePx}px`,
              lineHeight: 1,
              border: `1px solid ${VIEWPORT_STYLE.debug.indices.borderColor}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              whiteSpace: 'nowrap',
              pointerEvents: 'auto',
              userSelect: 'none',
              cursor: labelSourceRowsEnabled && entry.sourceLine ? 'pointer' : 'default'
            }}
          >
            {entry.baseText}
            {labelSourceRowsEnabled && entry.sourceLine && hoveredLabelId === entry.id ? ` @ L${entry.sourceLine}` : ''}
          </div>
        </Html>
      ))}
    </>
  );
}

function DebugOrphanVertices({
  positions,
  orphanVertexIndices
}: {
  positions: Float32Array;
  orphanVertexIndices: number[];
}): JSX.Element | null {
  const buffer = useMemo(() => {
    if (orphanVertexIndices.length === 0) {
      return null;
    }
    const values = new Float32Array(orphanVertexIndices.length * 3);
    for (let i = 0; i < orphanVertexIndices.length; i += 1) {
      const position = readPosition(positions, orphanVertexIndices[i]);
      values[i * 3] = position[0];
      values[i * 3 + 1] = position[1];
      values[i * 3 + 2] = position[2];
    }
    return values;
  }, [orphanVertexIndices, positions]);

  if (!buffer) {
    return null;
  }

  return (
    <points renderOrder={VIEWPORT_STYLE.debug.orphanVertices.renderOrder}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffer, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={VIEWPORT_STYLE.debug.orphanVertices.color}
        size={VIEWPORT_STYLE.debug.orphanVertices.size}
        toneMapped={false}
      />
    </points>
  );
}

function DebugDegenerateFaces({
  positions,
  center,
  radius,
  degenerateFaceIndices,
  styleRev
}: {
  positions: Float32Array;
  center: Vector3;
  radius: number;
  degenerateFaceIndices: Array<[number, number, number]>;
  styleRev: string;
}): JSX.Element | null {
  const { segments, markerPositions, lineRadius } = useMemo(() => {
    type DegenerateSegment = {
      key: string;
      midpoint: [number, number, number];
      quaternion: Quaternion;
      length: number;
    };

    const markerBiasDistance = Math.max(
      radius * VIEWPORT_STYLE.debug.degenerateFaces.markerBiasScale,
      VIEWPORT_STYLE.debug.degenerateFaces.markerBiasMin
    );
    const resolvedLineRadius = Math.max(
      radius * VIEWPORT_STYLE.debug.degenerateFaces.lineRadiusScale,
      VIEWPORT_STYLE.debug.degenerateFaces.lineRadiusMin
    );

    function outwardBias(position: [number, number, number]): [number, number, number] {
      const dx = position[0] - center.x;
      const dy = position[1] - center.y;
      const dz = position[2] - center.z;
      const length = Math.hypot(dx, dy, dz);
      if (length === 0) {
        return position;
      }
      const scale = markerBiasDistance / length;
      return [position[0] + dx * scale, position[1] + dy * scale, position[2] + dz * scale];
    }

    const maxVertexIndex = positions.length / 3 - 1;
    const markerIndexSet = new Set<number>();
    const segmentSet = new Set<string>();
    const segmentValues: DegenerateSegment[] = [];
    const upVector = new Vector3(0, 1, 0);

    for (const face of degenerateFaceIndices) {
      const unique = Array.from(new Set(face.filter((index) => index >= 0 && index <= maxVertexIndex)));
      for (const index of unique) {
        markerIndexSet.add(index);
      }

      if (unique.length < 2) {
        continue;
      }

      const a = unique[0];
      const b = unique[1];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (segmentSet.has(key)) {
        continue;
      }
      segmentSet.add(key);

      const start = outwardBias(readPosition(positions, a));
      const end = outwardBias(readPosition(positions, b));
      const startVector = new Vector3(start[0], start[1], start[2]);
      const endVector = new Vector3(end[0], end[1], end[2]);
      const direction = endVector.clone().sub(startVector);
      const length = direction.length();
      if (length <= 1e-6) {
        continue;
      }
      const midpoint = startVector.clone().add(endVector).multiplyScalar(0.5);
      const quaternion = new Quaternion().setFromUnitVectors(upVector, direction.normalize());
      segmentValues.push({
        key,
        midpoint: [midpoint.x, midpoint.y, midpoint.z],
        quaternion,
        length
      });
    }

    const markerValues = Array.from(markerIndexSet)
      .map((index) => outwardBias(readPosition(positions, index)))
      .map((position) => [position[0], position[1], position[2]] as [number, number, number]);

    return {
      segments: segmentValues,
      markerPositions: markerValues,
      lineRadius: resolvedLineRadius
    };
  }, [center, degenerateFaceIndices, positions, radius]);

  if (segments.length === 0 && markerPositions.length === 0) {
    return null;
  }

  return (
    <>
      {segments.map((segment) => (
        <mesh
          key={`deg-segment-${segment.key}-${styleRev}`}
          position={segment.midpoint}
          quaternion={segment.quaternion}
          renderOrder={VIEWPORT_STYLE.debug.degenerateFaces.renderOrder}
        >
          <cylinderGeometry args={[lineRadius, lineRadius, segment.length, 14]} />
          <meshBasicMaterial
            color={VIEWPORT_STYLE.debug.degenerateFaces.lineColor}
            opacity={VIEWPORT_STYLE.debug.degenerateFaces.lineOpacity}
            transparent={VIEWPORT_STYLE.debug.degenerateFaces.lineOpacity < 1}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      {markerPositions.map((position, index) => (
        <Html
          key={`deg-marker-${index}-${styleRev}`}
          position={position}
          center
          transform={false}
          zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
        >
          <div
            style={{
              width: `${VIEWPORT_STYLE.debug.degenerateFaces.markerDiameterPx}px`,
              height: `${VIEWPORT_STYLE.debug.degenerateFaces.markerDiameterPx}px`,
              borderRadius: '999px',
              border: `${VIEWPORT_STYLE.debug.degenerateFaces.markerBorderWidthPx}px solid ${VIEWPORT_STYLE.debug.degenerateFaces.markerColor}`,
              background: 'transparent',
              pointerEvents: 'none',
              userSelect: 'none'
            }}
          />
        </Html>
      ))}
    </>
  );
}

function MeshScene({
  renderData,
  culling,
  shading,
  solidColor,
  debugWireframe,
  debugWireframeOnly,
  debugShowVertexIndices,
  debugShowFaceIndices,
  debugHighlightOrphans,
  debugHighlightDegenerates,
  rotationX,
  rotationY,
  cameraRadiusScale,
  debugLabelSourceRowsEnabled = false,
  onDebugLabelPick
}: {
  renderData: RenderData;
  culling: CullingMode;
  shading: ShadingMode;
  solidColor: string;
  debugWireframe: boolean;
  debugWireframeOnly: boolean;
  debugShowVertexIndices: boolean;
  debugShowFaceIndices: boolean;
  debugHighlightOrphans: boolean;
  debugHighlightDegenerates: boolean;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  debugLabelSourceRowsEnabled?: boolean;
  onDebugLabelPick?: (pick: { kind: 'vertex' | 'face'; index: number; sourceLine: number }) => void;
}): JSX.Element {
  const meshOccluderRef = useRef<ThreeMesh | null>(null);
  const styleRev = VIEWPORT_STYLE_REV;
  const side = culling === 'none' ? DoubleSide : culling === 'front' ? BackSide : FrontSide;
  const axisExtent = Math.max(renderData.radius * VIEWPORT_STYLE.axes.extentScale, VIEWPORT_STYLE.axes.extentMin);
  const gridSize = Math.max(axisExtent * VIEWPORT_STYLE.grids.sizeScale, VIEWPORT_STYLE.grids.sizeMin);
  const gridDivisions = Math.max(VIEWPORT_STYLE.grids.divisionsMin, Math.round(axisExtent * VIEWPORT_STYLE.grids.divisionsPerUnit));
  const tickDivisions = Math.max(VIEWPORT_STYLE.axes.ticks.minDivisions, Math.round(axisExtent * VIEWPORT_STYLE.axes.ticks.divisionsPerUnit));
  const gridCenterOffset = Math.max(
    VIEWPORT_STYLE.grids.centerLineOffsetMin,
    axisExtent * VIEWPORT_STYLE.grids.centerLineOffsetScale
  );
  const materialColor = renderData.useVertexColor ? VIEWPORT_STYLE.mesh.vertexColorFallback : solidColor;
  const materialModeKey = renderData.useVertexColor ? 'vertex' : `solid-${solidColor}`;
  const occludeTargets = renderData.primitive === 'mesh' ? [meshOccluderRef] : undefined;

  return (
    <>
      <color attach="background" args={[VIEWPORT_STYLE.backgroundColor]} />
      <OrbitCamera
        center={renderData.center}
        radius={renderData.radius}
        rotationX={rotationX}
        rotationY={rotationY}
        cameraRadiusScale={cameraRadiusScale}
      />
      <PlaneGrid
        size={gridSize}
        divisions={gridDivisions}
        majorColor={VIEWPORT_STYLE.grids.xz.majorColor}
        minorColor={VIEWPORT_STYLE.grids.xz.minorColor}
        opacity={VIEWPORT_STYLE.grids.xz.opacity}
        lineWidth={VIEWPORT_STYLE.grids.xz.lineWidth}
        position={[0, -gridCenterOffset, 0]}
        rotation={VIEWPORT_STYLE.grids.xz.rotation}
        skipOriginMajorLine={VIEWPORT_STYLE.grids.xz.skipOriginMajorLine}
      />
      <PlaneGrid
        size={gridSize}
        divisions={gridDivisions}
        majorColor={VIEWPORT_STYLE.grids.xy.majorColor}
        minorColor={VIEWPORT_STYLE.grids.xy.minorColor}
        opacity={VIEWPORT_STYLE.grids.xy.opacity}
        lineWidth={VIEWPORT_STYLE.grids.xy.lineWidth}
        position={[0, 0, -gridCenterOffset]}
        rotation={VIEWPORT_STYLE.grids.xy.rotation}
        skipOriginMajorLine={VIEWPORT_STYLE.grids.xy.skipOriginMajorLine}
      />
      <PlaneGrid
        size={gridSize}
        divisions={gridDivisions}
        majorColor={VIEWPORT_STYLE.grids.yz.majorColor}
        minorColor={VIEWPORT_STYLE.grids.yz.minorColor}
        opacity={VIEWPORT_STYLE.grids.yz.opacity}
        lineWidth={VIEWPORT_STYLE.grids.yz.lineWidth}
        position={[-gridCenterOffset, 0, 0]}
        rotation={VIEWPORT_STYLE.grids.yz.rotation}
        skipOriginMajorLine={VIEWPORT_STYLE.grids.yz.skipOriginMajorLine}
      />
      <AxisLines extent={axisExtent} />
      <AxisTicks extent={axisExtent} divisions={tickDivisions} />
      <AxisDirectionLabels extent={axisExtent} occludeTargets={occludeTargets} styleRev={styleRev} />

      {shading !== 'unlit' ? (
        <>
          <ambientLight intensity={VIEWPORT_STYLE.lighting.ambientIntensity} />
          <CameraRelativeDirectionalLight
            target={renderData.center}
            offset={VIEWPORT_STYLE.lighting.directionalPosition}
            intensity={VIEWPORT_STYLE.lighting.directionalIntensity}
          />
        </>
      ) : null}

      {renderData.primitive === 'points' ? (
        <points geometry={renderData.geometry}>
          <pointsMaterial
            key={`points-${materialModeKey}`}
            size={VIEWPORT_STYLE.mesh.pointsSize}
            color={materialColor}
            vertexColors={renderData.useVertexColor}
            toneMapped={false}
          />
        </points>
      ) : (
        <>
          <mesh ref={meshOccluderRef} geometry={renderData.geometry} renderOrder={-10}>
            <meshBasicMaterial side={DoubleSide} colorWrite={false} depthWrite={false} transparent opacity={0} />
          </mesh>
          {!debugWireframeOnly ? (
            <mesh geometry={renderData.geometry}>
              {shading === 'unlit' ? (
                <meshBasicMaterial
                  key={`basic-${materialModeKey}`}
                  color={materialColor}
                  side={side}
                  vertexColors={renderData.useVertexColor}
                  toneMapped={false}
                />
              ) : (
                <meshStandardMaterial
                  key={`std-${shading}-${materialModeKey}`}
                  color={materialColor}
                  flatShading={shading === 'flat'}
                  side={side}
                  vertexColors={renderData.useVertexColor}
                  metalness={0}
                  roughness={1}
                  toneMapped={false}
                />
              )}
            </mesh>
          ) : null}
        </>
      )}

      {debugWireframe && renderData.primitive === 'mesh' ? (
        <mesh geometry={renderData.geometry} renderOrder={VIEWPORT_STYLE.debug.wireframe.renderOrder}>
          <meshBasicMaterial
            color={VIEWPORT_STYLE.debug.wireframe.color}
            wireframe
            side={side}
            transparent
            opacity={VIEWPORT_STYLE.debug.wireframe.opacity}
            toneMapped={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      ) : null}

      {debugHighlightOrphans ? (
        <DebugOrphanVertices positions={renderData.positions} orphanVertexIndices={renderData.orphanVertexIndices} />
      ) : null}
      {debugHighlightDegenerates ? (
        <DebugDegenerateFaces
          positions={renderData.positions}
          center={renderData.center}
          radius={renderData.radius}
          degenerateFaceIndices={renderData.degenerateFaceIndices}
          styleRev={styleRev}
        />
      ) : null}
      {debugShowVertexIndices || debugShowFaceIndices ? (
        <DebugIndexOverlay
          renderData={renderData}
          showVertexLabels={debugShowVertexIndices}
          showFaceLabels={debugShowFaceIndices && renderData.hasIndexedFaces}
          occludeTargets={occludeTargets}
          styleRev={styleRev}
          labelSourceRowsEnabled={debugLabelSourceRowsEnabled}
          onLabelPick={onDebugLabelPick}
        />
      ) : null}
    </>
  );
}

function supportsWebgl(): boolean {
  return typeof window !== 'undefined' && typeof WebGLRenderingContext !== 'undefined';
}

export function MeshViewport({
  mesh,
  projection,
  culling,
  handedness,
  winding,
  shading,
  colorMode,
  solidColor,
  debugWireframe,
  debugWireframeOnly,
  debugShowVertexIndices,
  debugShowFaceIndices,
  debugHighlightOrphans,
  debugHighlightDegenerates,
  rotationX,
  rotationY,
  cameraRadiusScale,
  debugLabelSourceRowsEnabled = false,
  onDebugLabelPick
}: MeshViewportProps): JSX.Element {
  const renderData = useMemo(() => {
    if (!mesh) {
      return null;
    }
    return buildRenderData(mesh, handedness, winding, shading, colorMode);
  }, [mesh, handedness, shading, winding, colorMode]);

  useEffect(() => {
    return () => {
      renderData?.geometry.dispose();
    };
  }, [renderData]);

  const fallbackText = !mesh
    ? 'Load a mesh file to render geometry.'
    : !supportsWebgl()
      ? 'WebGL is unavailable in this environment.'
      : !renderData
        ? 'Mesh has no renderable vertex3 data.'
        : null;

  return (
    <div
      data-testid="mesh-viewport"
      data-projection={projection}
      data-culling={culling}
      data-handedness={handedness}
      data-winding={winding}
      data-shading={shading}
      data-color-mode={colorMode}
      data-debug-wireframe={debugWireframe ? 'on' : 'off'}
      data-debug-wireframe-only={debugWireframeOnly ? 'on' : 'off'}
      data-debug-vertex-indices={debugShowVertexIndices ? 'on' : 'off'}
      data-debug-face-indices={debugShowFaceIndices ? 'on' : 'off'}
      data-debug-orphans={debugHighlightOrphans ? 'on' : 'off'}
      data-debug-degenerates={debugHighlightDegenerates ? 'on' : 'off'}
      className="h-full w-full rounded-lg border border-border bg-muted p-2"
    >
      {fallbackText ? (
        <div className="grid h-full place-items-center rounded border border-dashed border-border bg-background text-xs text-muted-foreground">
          {fallbackText}
        </div>
      ) : (
        <Canvas
          key={`mesh-canvas-${projection}`}
          orthographic={projection === 'orthographic'}
          camera={{ fov: 50, near: 0.01, far: 1000, position: [2, 2, 2] }}
        >
          <MeshScene
            renderData={renderData as RenderData}
            culling={culling}
            shading={shading}
            solidColor={solidColor}
            debugWireframe={debugWireframe}
            debugWireframeOnly={debugWireframeOnly}
            debugShowVertexIndices={debugShowVertexIndices}
            debugShowFaceIndices={debugShowFaceIndices}
            debugHighlightOrphans={debugHighlightOrphans}
            debugHighlightDegenerates={debugHighlightDegenerates}
            rotationX={rotationX}
            rotationY={rotationY}
            cameraRadiusScale={cameraRadiusScale}
            debugLabelSourceRowsEnabled={debugLabelSourceRowsEnabled}
            onDebugLabelPick={onDebugLabelPick}
          />
        </Canvas>
      )}
    </div>
  );
}
