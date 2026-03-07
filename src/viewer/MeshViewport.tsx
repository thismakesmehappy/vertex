import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DoubleSide,
  FrontSide,
  Mesh as ThreeMesh,
  BackSide
} from 'three';
import type { MeshData } from '../core/mesh/types';
import type { MeshSourceFormat } from '../core/parser/sourceFormat';
import { VIEWPORT_STYLE, VIEWPORT_STYLE_REV } from './viewportStyle';
import { buildRenderData, type RenderData } from './render-data';
import type {
  ColorMode,
  CullingMode,
  DebugInspectPick,
  HandednessMode,
  InspectPickMode,
  ProjectionMode,
  ShadingMode,
  WindingMode
} from '../features/viewer-types';
import { OrbitCamera, CameraRelativeDirectionalLight } from './scene/camera';
import { AxisDirectionLabels, AxisLines, AxisTicks, PlaneGrid } from './scene/gizmos';
import { DebugDegenerateFaces, DebugInteractiveOverlay, DebugOrphanVertices } from './scene/debug-overlays';

type MeshViewportProps = {
  testId?: string;
  mesh: MeshData | null;
  sourceFormat: MeshSourceFormat;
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
  cameraFitMargin?: number;
  showAxisDirectionLabels?: boolean;
  inspectSourceLine?: number | null;
  inspectPickMode?: InspectPickMode;
  debugLabelSourceRowsEnabled?: boolean;
  onDebugInspectPick?: (pick: DebugInspectPick) => void;
  onDebugInspectHover?: (pick: DebugInspectPick | null) => void;
};

function MeshScene({
  renderData,
  sourceFormat,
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
  cameraFitMargin = 1.1,
  showAxisDirectionLabels = true,
  inspectSourceLine,
  inspectPickMode = 'vertex',
  debugLabelSourceRowsEnabled = false,
  onDebugInspectPick,
  onDebugInspectHover
}: {
  renderData: RenderData;
  sourceFormat: MeshSourceFormat;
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
  cameraFitMargin?: number;
  showAxisDirectionLabels?: boolean;
  inspectSourceLine?: number | null;
  inspectPickMode?: InspectPickMode;
  debugLabelSourceRowsEnabled?: boolean;
  onDebugInspectPick?: (pick: DebugInspectPick) => void;
  onDebugInspectHover?: (pick: DebugInspectPick | null) => void;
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
        fitMargin={cameraFitMargin}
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
      {showAxisDirectionLabels ? (
        <AxisDirectionLabels extent={axisExtent} occludeTargets={occludeTargets} styleRev={styleRev} />
      ) : null}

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
      {debugShowVertexIndices || debugShowFaceIndices || inspectSourceLine !== null ? (
        <DebugInteractiveOverlay
          renderData={renderData}
          showVertexLabels={debugShowVertexIndices}
          showFaceLabels={debugShowFaceIndices}
          sourceFormat={sourceFormat}
          inspectSourceLine={inspectSourceLine}
          inspectPickMode={inspectPickMode}
          styleRev={styleRev}
          labelSourceRowsEnabled={debugLabelSourceRowsEnabled}
          onInspectPick={onDebugInspectPick}
          onInspectHover={onDebugInspectHover}
        />
      ) : null}
    </>
  );
}

function supportsWebgl(): boolean {
  return typeof window !== 'undefined' && typeof WebGLRenderingContext !== 'undefined';
}

export function MeshViewport({
  testId = 'mesh-viewport',
  mesh,
  sourceFormat,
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
  cameraFitMargin = 1.1,
  showAxisDirectionLabels = true,
  inspectSourceLine = null,
  inspectPickMode = 'vertex',
  debugLabelSourceRowsEnabled = false,
  onDebugInspectPick,
  onDebugInspectHover
}: MeshViewportProps): JSX.Element {
  const renderData = useMemo(() => {
    if (!mesh) {
      return null;
    }
    return buildRenderData(mesh, handedness, winding, shading, colorMode, {
      includeSourceLineData: debugShowVertexIndices || debugShowFaceIndices || inspectSourceLine !== null,
      includeDebugAnalysis: debugHighlightOrphans || debugHighlightDegenerates
    });
  }, [
    mesh,
    handedness,
    shading,
    winding,
    colorMode,
    debugShowVertexIndices,
    debugShowFaceIndices,
    inspectSourceLine,
    debugHighlightOrphans,
    debugHighlightDegenerates
  ]);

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
      data-testid={testId}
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
            sourceFormat={sourceFormat}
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
            cameraFitMargin={cameraFitMargin}
            showAxisDirectionLabels={showAxisDirectionLabels}
            inspectSourceLine={inspectSourceLine}
            inspectPickMode={inspectPickMode}
            debugLabelSourceRowsEnabled={debugLabelSourceRowsEnabled}
            onDebugInspectPick={onDebugInspectPick}
            onDebugInspectHover={onDebugInspectHover}
          />
        </Canvas>
      )}
    </div>
  );
}
