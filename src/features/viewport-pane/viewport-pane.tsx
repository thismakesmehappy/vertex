import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type { Diagnostic, MeshData } from '../../core/mesh/types';
import {
  CAMERA_RADIUS_MAX,
  CAMERA_RADIUS_MIN,
  ROTATION_X_MAX,
  ROTATION_X_MIN,
  clampRotationX,
  radiusToZoomPercent,
  wrapRotationY
} from '../../app/viewport-math';
import { MeshViewport } from '../../viewer/MeshViewport';
import { StatusDiagnosticsPanel } from '../status/status-diagnostics-panel';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';
type ColorMode = 'solid' | 'per-vertex' | 'normals';

type ViewportPaneProps = {
  mesh: MeshData | null;
  sourceFormat: 'unknown' | 'vtx' | 'obj' | 'gltf';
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
  onDebugLabelPick: (pick: { kind: 'vertex' | 'face'; index: number; sourceLine: number }) => void;
  onViewportPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onViewportPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onViewportPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onViewportDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onResetView: () => void;
  rotationYInput: string;
  onRotationYInputChange: (value: string) => void;
  onRotationYBlur: () => void;
  onRotationYChange: (value: number) => void;
  rotationXInput: string;
  onRotationXInputChange: (value: string) => void;
  onRotationXBlur: () => void;
  onRotationXChange: (value: number) => void;
  onZoomStep: (step: 1 | -1) => void;
  onCameraRadiusSliderChange: (value: string) => void;
  cameraRadiusInput: string;
  onCameraRadiusInputChange: (value: string) => void;
  onCameraRadiusBlur: () => void;
  cameraRadiusError: string | null;
  statusPanelOpen: boolean;
  statusIsError: boolean;
  statusNote: string;
  errorCount: number;
  warningCount: number;
  selectedFileName: string;
  sourceLabel: string;
  hasUnsavedTargets: boolean;
  unsavedSummary: string;
  isReadingFile: boolean;
  fileLoadProgress: number;
  isParsing: boolean;
  parseProgress: number;
  parseProgressStageLabel: string;
  diagnostics: Diagnostic[];
};

export function ViewportPane({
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
  onDebugLabelPick,
  onViewportPointerDown,
  onViewportPointerMove,
  onViewportPointerUp,
  onViewportDoubleClick,
  onResetView,
  rotationYInput,
  onRotationYInputChange,
  onRotationYBlur,
  onRotationYChange,
  rotationXInput,
  onRotationXInputChange,
  onRotationXBlur,
  onRotationXChange,
  onZoomStep,
  onCameraRadiusSliderChange,
  cameraRadiusInput,
  onCameraRadiusInputChange,
  onCameraRadiusBlur,
  cameraRadiusError,
  statusPanelOpen,
  statusIsError,
  statusNote,
  errorCount,
  warningCount,
  selectedFileName,
  sourceLabel,
  hasUnsavedTargets,
  unsavedSummary,
  isReadingFile,
  fileLoadProgress,
  isParsing,
  parseProgress,
  parseProgressStageLabel,
  diagnostics
}: ViewportPaneProps): JSX.Element {
  return (
    <section
      className="relative min-w-0 flex-1 bg-muted/20 p-2"
      onPointerDown={onViewportPointerDown}
      onPointerMove={onViewportPointerMove}
      onPointerUp={onViewportPointerUp}
      onPointerCancel={onViewportPointerUp}
      onDoubleClick={onViewportDoubleClick}
    >
      <div className="relative h-full w-full">
        <MeshViewport
          mesh={mesh}
          projection={projection}
          culling={culling}
          handedness={handedness}
          winding={winding}
          shading={shading}
          colorMode={colorMode}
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
          debugLabelSourceRowsEnabled={sourceFormat === 'vtx' || sourceFormat === 'obj'}
          onDebugLabelPick={onDebugLabelPick}
        />

        <div data-viewport-control="true" className="absolute bottom-3 right-3 z-30">
          <Button variant="outline" size="sm" className="h-7 bg-card/80 backdrop-blur-sm" onClick={onResetView}>
            Reset View
          </Button>
        </div>

        <div
          data-viewport-control="true"
          className="absolute bottom-3 left-1/2 z-20 w-[300px] -translate-x-1/2 rounded-md border border-border bg-card/70 p-2 shadow"
        >
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={rotationY}
              onChange={(e) => onRotationYChange(wrapRotationY(Number(e.target.value)))}
              className="min-w-0 flex-1"
            />
            <Input
              id="rotation-y"
              type="text"
              inputMode="decimal"
              step={1}
              value={rotationYInput}
              onChange={(e) => onRotationYInputChange(e.target.value)}
              onBlur={onRotationYBlur}
              className="no-spinner h-7 w-[4em] px-0 text-right text-xs tabular-nums"
            />
          </div>
        </div>

        <div
          data-viewport-control="true"
          className="absolute left-3 top-1/2 z-20 w-[78px] -translate-y-1/2 rounded-md border border-border bg-card/70 p-2 shadow"
        >
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-32 items-center">
              <input
                type="range"
                min={ROTATION_X_MIN}
                max={ROTATION_X_MAX}
                step={1}
                value={rotationX}
                onChange={(e) => onRotationXChange(clampRotationX(Number(e.target.value)))}
                className="w-28 -rotate-90"
              />
            </div>
            <Input
              id="rotation-x"
              type="text"
              inputMode="decimal"
              step={1}
              value={rotationXInput}
              onChange={(e) => onRotationXInputChange(e.target.value)}
              onBlur={onRotationXBlur}
              className="no-spinner h-7 w-[4ch] px-0 text-right text-xs tabular-nums"
            />
          </div>
        </div>

        <div
          data-viewport-control="true"
          className="absolute right-3 top-3 z-20 rounded-md border border-border bg-card/70 p-1.5 shadow"
        >
          <div className="flex items-center gap-1">
            <span
              role="button"
              tabIndex={0}
              onClick={() => onZoomStep(-1)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onZoomStep(-1);
                }
              }}
              aria-label="Zoom out"
              className="inline-flex h-6 w-6 cursor-pointer select-none items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <ZoomOut className="h-4 w-4" />
            </span>
            <input
              type="range"
              min={radiusToZoomPercent(CAMERA_RADIUS_MAX)}
              max={radiusToZoomPercent(CAMERA_RADIUS_MIN)}
              step={1}
              value={radiusToZoomPercent(cameraRadiusScale)}
              onChange={(e) => onCameraRadiusSliderChange(e.target.value)}
              className="w-24"
            />
            <span
              role="button"
              tabIndex={0}
              onClick={() => onZoomStep(1)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onZoomStep(1);
                }
              }}
              aria-label="Zoom in"
              className="inline-flex h-6 w-6 cursor-pointer select-none items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <ZoomIn className="h-4 w-4" />
            </span>
            <Input
              id="camera-zoom"
              type="text"
              inputMode="decimal"
              value={cameraRadiusInput}
              onChange={(e) => onCameraRadiusInputChange(e.target.value)}
              onBlur={onCameraRadiusBlur}
              className={`h-7 w-[4em] px-0 text-right text-xs tabular-nums ${cameraRadiusError ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            <span className="text-xs text-muted-foreground">%</span>
          </div>
          {cameraRadiusError ? <p className="mt-1 max-w-[120px] text-xs text-red-600">{cameraRadiusError}</p> : null}
        </div>

        <StatusDiagnosticsPanel
          open={statusPanelOpen}
          statusIsError={statusIsError}
          statusNote={statusNote}
          errorCount={errorCount}
          warningCount={warningCount}
          selectedFileName={selectedFileName}
          sourceLabel={sourceLabel}
          hasUnsavedTargets={hasUnsavedTargets}
          unsavedSummary={unsavedSummary}
          isReadingFile={isReadingFile}
          fileLoadProgress={fileLoadProgress}
          isParsing={isParsing}
          parseProgress={parseProgress}
          parseProgressStageLabel={parseProgressStageLabel}
          diagnostics={diagnostics}
        />
      </div>
    </section>
  );
}
