import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  FrontSide,
  LinearFilter,
  MathUtils,
  Vector3,
  BackSide,
  OrthographicCamera,
  PerspectiveCamera
} from 'three';
import type { Diagnostic, MeshData } from '../core/mesh/types';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';

type MeshViewportProps = {
  mesh: MeshData | null;
  diagnostics: Diagnostic[];
  width: number;
  height: number;
  projection: ProjectionMode;
  culling: CullingMode;
  handedness: HandednessMode;
  winding: WindingMode;
  shading: ShadingMode;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  fitRequestKey: number;
};

type RenderData = {
  geometry: BufferGeometry;
  primitive: 'mesh' | 'points';
  hasVertexColor: boolean;
  center: Vector3;
  radius: number;
};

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

function getTriangles(mesh: MeshData): number[] {
  const triangles: number[] = [];
  const vertexCount = mesh.vertexRows.length;

  if (mesh.indices.length > 0) {
    for (const triangle of mesh.indices) {
      const a = triangle[0] - mesh.indexBase;
      const b = triangle[1] - mesh.indexBase;
      const c = triangle[2] - mesh.indexBase;
      if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
        continue;
      }
      triangles.push(a, b, c);
    }
    return triangles;
  }

  if (mesh.primitive === 'triangles') {
    for (let i = 0; i + 2 < vertexCount; i += 3) {
      triangles.push(i, i + 1, i + 2);
    }
    return triangles;
  }

  if (mesh.primitive === 'triangle_strip') {
    for (let i = 0; i + 2 < vertexCount; i += 1) {
      if (i % 2 === 0) {
        triangles.push(i, i + 1, i + 2);
      } else {
        triangles.push(i + 1, i, i + 2);
      }
    }
    return triangles;
  }

  if (mesh.primitive === 'triangle_fan') {
    for (let i = 1; i + 1 < vertexCount; i += 1) {
      triangles.push(0, i, i + 1);
    }
  }

  return triangles;
}

function buildRenderData(
  mesh: MeshData,
  handedness: HandednessMode,
  winding: WindingMode,
  shading: ShadingMode
): RenderData | null {
  const positionOffset = getAttributeOffset(mesh, 'vertex3');
  if (positionOffset === -1 || mesh.vertexRows.length === 0) {
    return null;
  }

  const normalOffset = getAttributeOffset(mesh, 'normal3');
  const colorDef = getColorOffset(mesh);
  const handednessScale = handedness === 'left-handed' ? -1 : 1;

  const positions = new Float32Array(mesh.vertexRows.length * 3);
  const normals = normalOffset === -1 ? null : new Float32Array(mesh.vertexRows.length * 3);
  const colors = colorDef ? new Float32Array(mesh.vertexRows.length * 3) : null;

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

    if (colors && colorDef) {
      const scale = colorDef.kind === 'int' ? 255 : 1;
      colors[i * 3] = row[colorDef.offset] / scale;
      colors[i * 3 + 1] = row[colorDef.offset + 1] / scale;
      colors[i * 3 + 2] = row[colorDef.offset + 2] / scale;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  if (colors) {
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }

  if (mesh.primitive === 'points' && mesh.indices.length === 0) {
    geometry.computeBoundingSphere();
    const fallbackSphere = geometry.boundingSphere;
    return {
      geometry,
      primitive: 'points',
      hasVertexColor: Boolean(colors),
      center: fallbackSphere ? fallbackSphere.center.clone() : new Vector3(0, 0, 0),
      radius: Math.max(fallbackSphere?.radius ?? 1, 0.001)
    };
  }

  const triangles = getTriangles(mesh);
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
    hasVertexColor: Boolean(colors),
    center,
    radius
  };
}

function OrbitCamera({
  center,
  radius,
  rotationX,
  rotationY,
  cameraRadiusScale,
  fitRequestKey
}: {
  center: Vector3;
  radius: number;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  fitRequestKey: number;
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
      const fitDistance = paddedRadius / Math.sin(Math.max(fovRadians / 2, 0.01));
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
      const orthoHalfHeight = paddedRadius * orbitScale;
      camera.top = orthoHalfHeight;
      camera.bottom = -orthoHalfHeight;
      camera.right = orthoHalfHeight * aspect;
      camera.left = -orthoHalfHeight * aspect;
      camera.near = 0.01;
      camera.far = Math.max(1000, paddedRadius * 60);
      camera.position.copy(center.clone().add(direction.multiplyScalar(paddedRadius * 3)));
      camera.lookAt(center);
      camera.updateProjectionMatrix();
    }
  }, [camera, cameraRadiusScale, center, fitRequestKey, radius, rotationX, rotationY, size.height, size.width]);

  return null;
}

function AxisTicks({ extent, divisions = 10 }: { extent: number; divisions?: number }): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [];
    const colorValues: number[] = [];
    const highlightedTicks = [-1.5, -1, -0.5, 0.5, 1, 1.5];

    const steps = Math.max(2, divisions);
    const step = extent / steps;
    const tickHalf = Math.max(0.02, extent * 0.025);
    const tickHalfHighlighted = Math.max(0.03, extent * 0.04);
    const red: [number, number, number] = [1, 0.2, 0.2];
    const green: [number, number, number] = [0.2, 0.9, 0.2];
    const blue: [number, number, number] = [0.3, 0.5, 1];
    const brightRed: [number, number, number] = [1, 0.45, 0.45];
    const brightGreen: [number, number, number] = [0.45, 1, 0.45];
    const brightBlue: [number, number, number] = [0.55, 0.7, 1];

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
      pushLine(tick, -tickHalf, 0, tick, tickHalf, 0, red);
      pushLine(-tickHalf, tick, 0, tickHalf, tick, 0, green);
      pushLine(0, -tickHalf, tick, 0, tickHalf, tick, blue);
    }

    for (const tick of highlightedTicks) {
      if (Math.abs(tick) > extent) {
        continue;
      }
      pushLine(tick, -tickHalfHighlighted, 0, tick, tickHalfHighlighted, 0, brightRed);
      pushLine(-tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, 0, brightGreen);
      pushLine(0, -tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, brightBlue);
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
      <lineBasicMaterial vertexColors toneMapped={false} />
    </lineSegments>
  );
}

function createLabelTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    const fallback = new CanvasTexture(canvas);
    return fallback;
  }

  const fontSize = 72;
  context.font = `600 ${fontSize}px Menlo, Monaco, Consolas, monospace`;
  const metrics = context.measureText(text);
  const paddingX = 26;
  const paddingY = 16;
  canvas.width = Math.max(96, Math.ceil(metrics.width + paddingX * 2));
  canvas.height = fontSize + paddingY * 2;

  context.font = `600 ${fontSize}px Menlo, Monaco, Consolas, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = 'rgba(15, 23, 42, 0.76)';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = 'rgba(241, 245, 249, 0.9)';
  context.lineWidth = 4;
  context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function AxisLabelSprite({
  text,
  color,
  position,
  scale
}: {
  text: string;
  color: string;
  position: [number, number, number];
  scale: number;
}): JSX.Element {
  const texture = useMemo(() => createLabelTexture(text, color), [color, text]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  const aspect = texture.image.width / texture.image.height;

  return (
    <sprite position={position} scale={[scale * aspect, scale, 1]} renderOrder={5}>
      <spriteMaterial map={texture} depthTest depthWrite={false} transparent toneMapped={false} />
    </sprite>
  );
}

function AxisDirectionLabels({ extent }: { extent: number }): JSX.Element {
  const axisEnd = extent + Math.max(0.2, extent * 0.12);
  const directionScale = Math.min(Math.max(0.16, extent * 0.1), 0.74);

  return (
    <>
      <AxisLabelSprite text="+X" color="#fca5a5" position={[axisEnd, 0, 0]} scale={directionScale} />
      <AxisLabelSprite text="-X" color="#fca5a5" position={[-axisEnd, 0, 0]} scale={directionScale} />
      <AxisLabelSprite text="+Y" color="#86efac" position={[0, axisEnd, 0]} scale={directionScale} />
      <AxisLabelSprite text="-Y" color="#86efac" position={[0, -axisEnd, 0]} scale={directionScale} />
      <AxisLabelSprite text="+Z" color="#93c5fd" position={[0, 0, axisEnd]} scale={directionScale} />
      <AxisLabelSprite text="-Z" color="#93c5fd" position={[0, 0, -axisEnd]} scale={directionScale} />
    </>
  );
}

function MeshScene({
  renderData,
  culling,
  shading,
  rotationX,
  rotationY,
  cameraRadiusScale,
  fitRequestKey
}: {
  renderData: RenderData;
  culling: CullingMode;
  shading: ShadingMode;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  fitRequestKey: number;
}): JSX.Element {
  const side = culling === 'none' ? DoubleSide : culling === 'front' ? BackSide : FrontSide;
  const axisExtent = Math.max(renderData.radius * 1.6, 1);
  const gridSize = Math.max(axisExtent * 2, 2);
  const gridDivisions = Math.max(10, Math.round(axisExtent * 10));

  return (
    <>
      <color attach="background" args={['#f8fafc']} />
      <OrbitCamera
        center={renderData.center}
        radius={renderData.radius}
        rotationX={rotationX}
        rotationY={rotationY}
        cameraRadiusScale={cameraRadiusScale}
        fitRequestKey={fitRequestKey}
      />
      <gridHelper args={[gridSize, gridDivisions, '#cbd5e1', '#e2e8f0']} material-opacity={0.66} material-transparent />
      <gridHelper
        args={[gridSize, gridDivisions, '#a7f3d0', '#d1fae5']}
        rotation={[Math.PI / 2, 0, 0]}
        material-opacity={0.45}
        material-transparent
      />
      <gridHelper
        args={[gridSize, gridDivisions, '#bfdbfe', '#dbeafe']}
        rotation={[0, 0, Math.PI / 2]}
        material-opacity={0.45}
        material-transparent
      />
      <axesHelper args={[axisExtent]} />
      <AxisTicks extent={axisExtent} />
      <AxisDirectionLabels extent={axisExtent} />

      {shading !== 'unlit' ? (
        <>
          <ambientLight intensity={0.45} />
          <directionalLight position={[2, 4, 3]} intensity={0.85} />
        </>
      ) : null}

      {renderData.primitive === 'points' ? (
        <points geometry={renderData.geometry}>
          <pointsMaterial size={0.03} color={renderData.hasVertexColor ? '#ffffff' : '#111827'} vertexColors={renderData.hasVertexColor} />
        </points>
      ) : (
        <mesh geometry={renderData.geometry}>
          {shading === 'unlit' ? (
            <meshBasicMaterial
              color={renderData.hasVertexColor ? '#ffffff' : '#9ca3af'}
              side={side}
              vertexColors={renderData.hasVertexColor}
            />
          ) : (
            <meshStandardMaterial
              color={renderData.hasVertexColor ? '#ffffff' : '#d1d5db'}
              flatShading={shading === 'flat'}
              side={side}
              vertexColors={renderData.hasVertexColor}
            />
          )}
        </mesh>
      )}
    </>
  );
}

function supportsWebgl(): boolean {
  return typeof window !== 'undefined' && typeof WebGLRenderingContext !== 'undefined';
}

export function MeshViewport({
  mesh,
  diagnostics,
  width,
  height,
  projection,
  culling,
  handedness,
  winding,
  shading,
  rotationX,
  rotationY,
  cameraRadiusScale,
  fitRequestKey
}: MeshViewportProps): JSX.Element {
  const renderData = useMemo(() => {
    if (!mesh) {
      return null;
    }
    return buildRenderData(mesh, handedness, winding, shading);
  }, [mesh, handedness, shading, winding]);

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
      className="rounded-lg border border-border bg-muted p-3"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <div className="mb-2 text-xs text-muted-foreground">
        <p>Vertices: {mesh?.vertexRows.length ?? 0}</p>
        <p>Diagnostics: {diagnostics.length}</p>
      </div>

      {fallbackText ? (
        <div className="grid h-[calc(100%-2rem)] place-items-center rounded border border-dashed border-border bg-background text-xs text-muted-foreground">
          {fallbackText}
        </div>
      ) : (
        <Canvas orthographic={projection === 'orthographic'} camera={{ fov: 50, near: 0.01, far: 1000, position: [2, 2, 2] }}>
          <MeshScene
            renderData={renderData as RenderData}
            culling={culling}
            shading={shading}
            rotationX={rotationX}
            rotationY={rotationY}
            cameraRadiusScale={cameraRadiusScale}
            fitRequestKey={fitRequestKey}
          />
        </Canvas>
      )}
    </div>
  );
}
