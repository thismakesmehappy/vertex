import { Suspense, lazy, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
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
  DebugInspectPick,
  InspectPickMode,
  ViewDebugSettings,
  ViewRenderSettings,
  ViewportCameraState
} from '../viewer-types';
import { StatusDiagnosticsPanel } from '../status/status-diagnostics-panel';

const MeshViewport = lazy(async () => {
  const module = await import('../../viewer/MeshViewport');
  return { default: module.MeshViewport };
});

const MINIMAP_SIZE_PRESETS = [
  { value: 'small', label: 'Small', size: 160 },
  { value: 'medium', label: 'Medium', size: 208 },
  { value: 'large', label: 'Large', size: 272 }
] as const;
type MinimapSizePreset = (typeof MINIMAP_SIZE_PRESETS)[number]['value'];

function resolveMinimapSizePreset(size: number): MinimapSizePreset {
  let closest: (typeof MINIMAP_SIZE_PRESETS)[number] = MINIMAP_SIZE_PRESETS[0];
  let minDistance = Math.abs(size - closest.size);
  for (const preset of MINIMAP_SIZE_PRESETS.slice(1)) {
    const distance = Math.abs(size - preset.size);
    if (distance < minDistance) {
      closest = preset;
      minDistance = distance;
    }
  }
  return closest.value;
}

type ViewportPaneProps = {
  mesh: MeshData | null;
  sourceFormat: 'unknown' | 'vtx' | 'obj' | 'gltf';
  viewSettings: ViewRenderSettings;
  debugSettings: ViewDebugSettings;
  hasIndexedFaces: boolean;
  cameraState: ViewportCameraState;
  inspectSourceLine: number | null;
  inspectPickMode: InspectPickMode;
  onInspectPickModeChange: (mode: InspectPickMode) => void;
  inspectSelection: { label: string; line: number | null; confidence: 'exact' | 'approximate' | 'unavailable' } | null;
  inspectHover: { label: string; line: number | null; confidence: 'exact' | 'approximate' | 'unavailable' } | null;
  minimapShown: boolean;
  onMinimapShownChange: (shown: boolean) => void;
  minimapSizePx: number;
  onMinimapSizeChange: (value: number) => void;
  onDebugInspectPick: (pick: DebugInspectPick) => void;
  onDebugInspectHover: (pick: DebugInspectPick | null) => void;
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
    onDiagnosticPick: (diagnostic: Diagnostic) => void;
  };
};

export function ViewportPane({
  mesh,
  sourceFormat,
  viewSettings,
  debugSettings,
  hasIndexedFaces,
  cameraState,
  inspectSourceLine,
  inspectPickMode,
  onInspectPickModeChange,
  inspectSelection,
  inspectHover,
  minimapShown,
  onMinimapShownChange,
  minimapSizePx,
  onMinimapSizeChange,
  onDebugInspectPick,
  onDebugInspectHover,
  interactionHandlers,
  hudActions,
  cameraUi,
  statusPanel
}: ViewportPaneProps): JSX.Element {
  const minimapVisible = Boolean(minimapShown && mesh);
  const inspectActive = debugSettings.showVertexIndices || debugSettings.showFaceIndices;
  const effectiveInspectPickMode: InspectPickMode = hasIndexedFaces ? inspectPickMode : 'face';
  const inspectDisplay = inspectHover ?? inspectSelection;
  const minimapSizePreset = resolveMinimapSizePreset(minimapSizePx);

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
            sourceFormat={sourceFormat}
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
            inspectSourceLine={inspectSourceLine}
            inspectPickMode={effectiveInspectPickMode}
            debugLabelSourceRowsEnabled
            onDebugInspectPick={onDebugInspectPick}
            onDebugInspectHover={onDebugInspectHover}
          />
        </Suspense>

        <div data-viewport-control="true" className="absolute left-3 top-3 z-30 flex items-center gap-2">
          {inspectActive ? (
            <div className="flex items-center gap-2 rounded-md border border-border bg-card/85 px-2 py-1 text-[11px] leading-none shadow">
              {hasIndexedFaces ? (
                <ToggleGroup
                  type="single"
                  value={effectiveInspectPickMode}
                  onValueChange={(value) => {
                    if (!value) {
                      return;
                    }
                    onInspectPickModeChange(value as InspectPickMode);
                  }}
                  className="justify-start gap-1"
                >
                  <ToggleGroupItem value="vertex" size="sm" variant="outline" className="h-5 px-2 text-[10px]">
                    Vertex
                  </ToggleGroupItem>
                  <ToggleGroupItem value="face" size="sm" variant="outline" className="h-5 px-2 text-[10px]">
                    Face
                  </ToggleGroupItem>
                </ToggleGroup>
              ) : (
                <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">Face</span>
              )}
              <span className="h-4 w-px bg-border/80" />
              <span className={inspectDisplay ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                {inspectDisplay
                  ? `${inspectDisplay.label} ${inspectDisplay.line ? `${inspectDisplay.confidence === 'approximate' ? '~' : ''}L${inspectDisplay.line}` : 'src?'}`
                  : 'pick mesh'}
              </span>
            </div>
          ) : null}
        </div>
        <div data-viewport-control="true" className="absolute bottom-3 left-3 z-20 flex flex-col gap-2">
          {minimapVisible ? (
            <div
              className="relative overflow-hidden rounded-md border border-border bg-card/85 p-1 shadow"
              style={{ width: `${minimapSizePx}px`, height: `${minimapSizePx}px` }}
            >
              <div className="h-full">
                <Suspense
                  fallback={
                    <div className="grid h-full place-items-center rounded border border-dashed border-border bg-muted/30 text-[10px] text-muted-foreground">
                      Preview...
                    </div>
                  }
                >
                  <MeshViewport
                    testId="mesh-viewport-minimap"
                    mesh={mesh}
                    sourceFormat={sourceFormat}
                    projection="perspective"
                    culling={viewSettings.culling}
                    handedness={viewSettings.handedness}
                    winding={viewSettings.winding}
                    shading={viewSettings.shading}
                    colorMode={viewSettings.colorMode}
                    solidColor={viewSettings.solidColor}
                    debugWireframe={false}
                    debugWireframeOnly={false}
                    debugShowVertexIndices={false}
                    debugShowFaceIndices={false}
                    debugHighlightOrphans={false}
                    debugHighlightDegenerates={false}
                    rotationX={cameraState.rotationX}
                    rotationY={cameraState.rotationY}
                    cameraRadiusScale={1}
                    cameraFitMargin={1.02}
                    showAxisDirectionLabels={false}
                  />
                </Suspense>
              </div>
              <div className="absolute right-0.5 top-0.5">
                <ToggleGroup
                  type="single"
                  variant="default"
                  value={minimapSizePreset}
                  onValueChange={(value) => {
                    if (!value) {
                      return;
                    }
                    const nextPreset = MINIMAP_SIZE_PRESETS.find((preset) => preset.value === value);
                    if (!nextPreset) {
                      return;
                    }
                    onMinimapSizeChange(nextPreset.size);
                  }}
                  // className="bg-card/95 p-0.5"
                >
                  {MINIMAP_SIZE_PRESETS.map((preset) => (
                    <ToggleGroupItem
                      key={preset.value}
                      value={preset.value}
                      size="sm"
                      variant="outline"
                      className="h-3 w-3 p-0"
                      aria-label={`Minimap size ${preset.label}`}
                    >
                      <span
                        className={`block rounded-sm border border-current ${
                          preset.value === 'small'
                            ? 'h-[5px] w-[5px]'
                            : preset.value === 'medium'
                              ? 'h-[6px] w-[6px]'
                              : 'h-[7px] w-[7px]'
                        }`}
                      />
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </div>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            className="h-7 bg-card/85 backdrop-blur-sm"
            onClick={() => onMinimapShownChange(!minimapShown)}
          >
            {minimapShown ? 'Hide minimap' : 'Show minimap'}
          </Button>
        </div>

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
          onDiagnosticPick={statusPanel.onDiagnosticPick}
        />
      </div>
    </section>
  );
}
