import { Suspense, lazy, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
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
import type {
  DebugLabelPick,
  ViewDebugSettings,
  ViewRenderSettings,
  ViewportCameraState
} from '../viewer-types';
import { StatusDiagnosticsPanel } from '../status/status-diagnostics-panel';

const MeshViewport = lazy(async () => {
  const module = await import('../../viewer/MeshViewport');
  return { default: module.MeshViewport };
});

type ViewportPaneProps = {
  mesh: MeshData | null;
  sourceFormat: 'unknown' | 'vtx' | 'obj' | 'gltf';
  viewSettings: ViewRenderSettings;
  debugSettings: ViewDebugSettings;
  cameraState: ViewportCameraState;
  onDebugLabelPick: (pick: DebugLabelPick) => void;
  interactionHandlers: {
    onViewportPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onViewportPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onViewportPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onViewportDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
  };
  hudActions: {
    onResetView: () => void;
    onRotationYChange: (value: number) => void;
    onRotationXChange: (value: number) => void;
    onZoomStep: (step: 1 | -1) => void;
    onCameraRadiusSliderChange: (value: string) => void;
  };
  cameraUi: {
    rotationYInput: string;
    onRotationYInputChange: (value: string) => void;
    onRotationYBlur: () => void;
    rotationXInput: string;
    onRotationXInputChange: (value: string) => void;
    onRotationXBlur: () => void;
    cameraRadiusInput: string;
    onCameraRadiusInputChange: (value: string) => void;
    onCameraRadiusBlur: () => void;
    cameraRadiusError: string | null;
  };
  statusPanel: {
    open: boolean;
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
};

export function ViewportPane({
  mesh,
  sourceFormat,
  viewSettings,
  debugSettings,
  cameraState,
  onDebugLabelPick,
  interactionHandlers,
  hudActions,
  cameraUi,
  statusPanel
}: ViewportPaneProps): JSX.Element {
  return (
    <section
      className="relative min-w-0 flex-1 bg-muted/20 p-2"
      onPointerDown={interactionHandlers.onViewportPointerDown}
      onPointerMove={interactionHandlers.onViewportPointerMove}
      onPointerUp={interactionHandlers.onViewportPointerUp}
      onPointerCancel={interactionHandlers.onViewportPointerUp}
      onDoubleClick={interactionHandlers.onViewportDoubleClick}
    >
      <div className="relative h-full w-full">
        <Suspense
          fallback={
            <div className="grid h-full place-items-center rounded-lg border border-border bg-muted p-2 text-xs text-muted-foreground">
              Loading viewport...
            </div>
          }
        >
          <MeshViewport
            mesh={mesh}
            projection={viewSettings.projection}
            culling={viewSettings.culling}
            handedness={viewSettings.handedness}
            winding={viewSettings.winding}
            shading={viewSettings.shading}
            colorMode={viewSettings.colorMode}
            solidColor={viewSettings.solidColor}
            debugWireframe={debugSettings.wireframe}
            debugWireframeOnly={debugSettings.wireframeOnly}
            debugShowVertexIndices={debugSettings.showVertexIndices}
            debugShowFaceIndices={debugSettings.showFaceIndices}
            debugHighlightOrphans={debugSettings.highlightOrphans}
            debugHighlightDegenerates={debugSettings.highlightDegenerates}
            rotationX={cameraState.rotationX}
            rotationY={cameraState.rotationY}
            cameraRadiusScale={cameraState.cameraRadiusScale}
            debugLabelSourceRowsEnabled={sourceFormat === 'vtx' || sourceFormat === 'obj'}
            onDebugLabelPick={onDebugLabelPick}
          />
        </Suspense>

        <div data-viewport-control="true" className="absolute bottom-3 right-3 z-30">
          <Button variant="outline" size="sm" className="h-7 bg-card/80 backdrop-blur-sm" onClick={hudActions.onResetView}>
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
              value={cameraState.rotationY}
              onChange={(e) => hudActions.onRotationYChange(wrapRotationY(Number(e.target.value)))}
              className="min-w-0 flex-1"
            />
            <Input
              id="rotation-y"
              type="text"
              inputMode="decimal"
              step={1}
              value={cameraUi.rotationYInput}
              onChange={(e) => cameraUi.onRotationYInputChange(e.target.value)}
              onBlur={cameraUi.onRotationYBlur}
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
                value={cameraState.rotationX}
                onChange={(e) => hudActions.onRotationXChange(clampRotationX(Number(e.target.value)))}
                className="w-28 -rotate-90"
              />
            </div>
            <Input
              id="rotation-x"
              type="text"
              inputMode="decimal"
              step={1}
              value={cameraUi.rotationXInput}
              onChange={(e) => cameraUi.onRotationXInputChange(e.target.value)}
              onBlur={cameraUi.onRotationXBlur}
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
              onClick={() => hudActions.onZoomStep(-1)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  hudActions.onZoomStep(-1);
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
              value={radiusToZoomPercent(cameraState.cameraRadiusScale)}
              onChange={(e) => hudActions.onCameraRadiusSliderChange(e.target.value)}
              className="w-24"
            />
            <span
              role="button"
              tabIndex={0}
              onClick={() => hudActions.onZoomStep(1)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  hudActions.onZoomStep(1);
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
              value={cameraUi.cameraRadiusInput}
              onChange={(e) => cameraUi.onCameraRadiusInputChange(e.target.value)}
              onBlur={cameraUi.onCameraRadiusBlur}
              className={`h-7 w-[4em] px-0 text-right text-xs tabular-nums ${cameraUi.cameraRadiusError ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
            />
            <span className="text-xs text-muted-foreground">%</span>
          </div>
          {cameraUi.cameraRadiusError ? <p className="mt-1 max-w-[120px] text-xs text-red-600">{cameraUi.cameraRadiusError}</p> : null}
        </div>

        <StatusDiagnosticsPanel
          open={statusPanel.open}
          statusIsError={statusPanel.statusIsError}
          statusNote={statusPanel.statusNote}
          errorCount={statusPanel.errorCount}
          warningCount={statusPanel.warningCount}
          selectedFileName={statusPanel.selectedFileName}
          sourceLabel={statusPanel.sourceLabel}
          hasUnsavedTargets={statusPanel.hasUnsavedTargets}
          unsavedSummary={statusPanel.unsavedSummary}
          isReadingFile={statusPanel.isReadingFile}
          fileLoadProgress={statusPanel.fileLoadProgress}
          isParsing={statusPanel.isParsing}
          parseProgress={statusPanel.parseProgress}
          parseProgressStageLabel={statusPanel.parseProgressStageLabel}
          diagnostics={statusPanel.diagnostics}
        />
      </div>
    </section>
  );
}
