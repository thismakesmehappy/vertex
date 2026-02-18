import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  FrontSide,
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
