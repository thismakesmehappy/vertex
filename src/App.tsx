import { type ChangeEvent, useMemo, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { ScrollArea } from './components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { Separator } from './components/ui/separator';
import { Textarea } from './components/ui/textarea';
import { exportGltf, type GltfIndexMode } from './core/exporters/gltf';
import { exportObj } from './core/exporters/obj';
import type { ParseResult } from './core/mesh/types';
import { parseMesh } from './core/parser/parseMesh';
import { MeshViewport } from './viewer/MeshViewport';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';
type ExportFormat = 'obj' | 'gltf';

export function App(): JSX.Element {
  const ROTATION_Y_MIN = -180;
  const ROTATION_Y_MAX = 180;
  const ROTATION_X_MIN = -90;
  const ROTATION_X_MAX = 90;
  const CAMERA_RADIUS_MIN = 1;
  const CAMERA_RADIUS_MAX = 4;

  const [sourceText, setSourceText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('No file selected');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [meshVisible, setMeshVisible] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('Select a mesh file to begin');

  const [projection, setProjection] = useState<ProjectionMode>('perspective');
  const [culling, setCulling] = useState<CullingMode>('back');
  const [handedness, setHandedness] = useState<HandednessMode>('right-handed');
  const [winding, setWinding] = useState<WindingMode>('CCW');
  const [shading, setShading] = useState<ShadingMode>('flat');
  const [rotationX, setRotationX] = useState<number>(0);
  const [rotationY, setRotationY] = useState<number>(0);
  const [cameraRadiusScale, setCameraRadiusScale] = useState<number>(1);
  const [cameraRadiusInput, setCameraRadiusInput] = useState<string>('1');
  const [cameraRadiusError, setCameraRadiusError] = useState<string | null>(null);
  const [width, setWidth] = useState<number>(560);
  const [height, setHeight] = useState<number>(560);
  const [fitRequestKey, setFitRequestKey] = useState<number>(0);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('obj');
  const [exportIndexMode, setExportIndexMode] = useState<GltfIndexMode>('indexed');

  const diagnostics = result?.diagnostics ?? [];
  const errorCount = useMemo(() => diagnostics.filter((item) => item.severity === 'error').length, [diagnostics]);
  const warningCount = diagnostics.length - errorCount;
  const statusIsError = statusNote.toLowerCase().includes('failed') || errorCount > 0;

  function applyParse(source: string, action: 'load' | 'reload'): void {
    const parsed = parseMesh(source);
    setSourceText(source);
    setResult(parsed);
    setMeshVisible(true);

    if (parsed.diagnostics.some((item) => item.severity === 'error')) {
      setStatusNote(action === 'load' ? 'Loaded with errors' : 'Reload completed with errors');
      return;
    }

    setStatusNote(action === 'load' ? 'Mesh loaded successfully' : 'Reload completed successfully');
  }

  function readFileWithFileReader(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsText(file);
    });
  }

  async function readFileAsText(file: File): Promise<string> {
    if (typeof file.text === 'function') {
      try {
        return await file.text();
      } catch {
        return readFileWithFileReader(file);
      }
    }

    return readFileWithFileReader(file);
  }

  async function handleFileSelection(file: File): Promise<void> {
    try {
      const text = await readFileAsText(file);
      setSelectedFile(file);
      setSelectedFileName(file.name);
      applyParse(text, 'load');
    } catch {
      setSelectedFile(null);
      setSelectedFileName('No file selected');
      setResult(null);
      setMeshVisible(false);
      setSourceText('');
      setStatusNote('Failed to read selected file. Mesh cleared.');
    }
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await handleFileSelection(file);
  }

  async function handleReload(): Promise<void> {
    if (!selectedFile) {
      setMeshVisible(false);
      setStatusNote('Reload failed. No file selected. Mesh cleared.');
      return;
    }

    try {
      const latestText = await readFileAsText(selectedFile);
      applyParse(latestText, 'reload');
    } catch {
      setMeshVisible(false);
      setStatusNote('Reload failed. Mesh cleared.');
    }
  }

  const canExport = meshVisible && Boolean(result);

  function getBaseDownloadName(): string {
    if (!selectedFile || selectedFileName === 'No file selected') {
      return 'mesh';
    }

    const dotIndex = selectedFileName.lastIndexOf('.');
    return dotIndex > 0 ? selectedFileName.slice(0, dotIndex) : selectedFileName;
  }

  function buildExportPayload():
    | { text: string; mimeType: string; downloadName: string; label: string }
    | null {
    if (!result) {
      return null;
    }

    const baseName = getBaseDownloadName();
    if (exportFormat === 'obj') {
      return {
        text: exportObj(result.mesh),
        mimeType: 'text/plain;charset=utf-8',
        downloadName: `${baseName}.obj`,
        label: 'OBJ'
      };
    }

    return {
      text: exportGltf(result.mesh, { indexMode: exportIndexMode }),
      mimeType: 'model/gltf+json;charset=utf-8',
      downloadName: `${baseName}.gltf`,
      label: `glTF (${exportIndexMode})`
    };
  }

  function handleCopyExport(): void {
    if (!canExport || !navigator.clipboard) {
      return;
    }

    const payload = buildExportPayload();
    if (!payload || !payload.text) {
      setStatusNote('Failed to export');
      return;
    }

    navigator.clipboard.writeText(payload.text).then(
      () => setStatusNote(`${payload.label} copied to clipboard`),
      () => setStatusNote('Failed to copy export')
    );
  }

  function handleDownloadExport(): void {
    if (!canExport) {
      return;
    }

    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setStatusNote('Failed to download export');
      return;
    }

    const payload = buildExportPayload();
    if (!payload || !payload.text) {
      setStatusNote('Failed to export');
      return;
    }

    try {
      const blob = new Blob([payload.text], { type: payload.mimeType });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = payload.downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setStatusNote(`${payload.label} downloaded`);
    } catch {
      setStatusNote('Failed to download export');
    }
  }

  function handleFitToMesh(): void {
    setFitRequestKey((value) => value + 1);
  }

  function handleResetRenderSettings(): void {
    setProjection('perspective');
    setCulling('back');
    setHandedness('right-handed');
    setWinding('CCW');
    setShading('flat');
    setRotationX(0);
    setRotationY(0);
    setCameraRadiusScale(1);
    setCameraRadiusInput('1');
    setCameraRadiusError(null);
    setFitRequestKey((value) => value + 1);
  }

  function handleCameraRadiusChange(value: string): void {
    setCameraRadiusInput(value);

    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      setCameraRadiusError(`Enter a number from ${CAMERA_RADIUS_MIN} to ${CAMERA_RADIUS_MAX}.`);
      return;
    }

    if (parsed < CAMERA_RADIUS_MIN || parsed > CAMERA_RADIUS_MAX) {
      setCameraRadiusError(`Radius must be between ${CAMERA_RADIUS_MIN} and ${CAMERA_RADIUS_MAX}.`);
      return;
    }

    setCameraRadiusError(null);
    setCameraRadiusScale(parsed);
  }

  function handleCameraRadiusSliderChange(value: string): void {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }
    setCameraRadiusScale(parsed);
    setCameraRadiusInput(String(parsed));
    setCameraRadiusError(null);
  }

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-7xl gap-6 px-6 py-6 lg:grid-cols-[420px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Vertex</CardTitle>
          <CardDescription>File-first mesh loader with parser diagnostics and export scaffolding.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mesh-file">Mesh File</Label>
            <Input
              id="mesh-file"
              type="file"
              accept=".vtx,.txt,.mesh,text/plain"
              onChange={(event) => {
                void handleFileInputChange(event);
              }}
            />
            <p className="text-xs text-muted-foreground">Selected: {selectedFileName}</p>
          </div>

          <Separator />

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void handleReload()}>
              Reload
            </Button>
            <Button variant="outline" onClick={handleFitToMesh} disabled={!canExport}>
              Fit to mesh
            </Button>
            <Button variant="outline" onClick={handleResetRenderSettings}>
              Reset render settings
            </Button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[150px] space-y-1">
              <Label htmlFor="export-format">Export Format</Label>
              <Select
                value={exportFormat}
                onValueChange={(value) => {
                  const next = value as ExportFormat;
                  setExportFormat(next);
                  if (next === 'obj') {
                    setExportIndexMode('indexed');
                  }
                }}
              >
                <SelectTrigger id="export-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="obj">obj</SelectItem>
                  <SelectItem value="gltf">gltf</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-[170px] space-y-1">
              <Label htmlFor="export-topology">Topology</Label>
              <Select
                value={exportIndexMode}
                onValueChange={(value) => setExportIndexMode(value as GltfIndexMode)}
                disabled={exportFormat === 'obj'}
              >
                <SelectTrigger id="export-topology">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="indexed">indexed</SelectItem>
                  <SelectItem value="non-indexed">non-indexed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button variant="outline" onClick={handleDownloadExport} disabled={!canExport}>
              Download
            </Button>
            <Button variant="outline" onClick={handleCopyExport} disabled={!canExport}>
              Copy
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="mesh-preview">Loaded Source (Read-only)</Label>
            <Textarea id="mesh-preview" className="h-40" value={sourceText} readOnly />
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <Label htmlFor="projection-select">Projection</Label>
              <Select value={projection} onValueChange={(value) => setProjection(value as ProjectionMode)}>
                <SelectTrigger id="projection-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="perspective">perspective</SelectItem>
                  <SelectItem value="orthographic">orthographic</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="shading-select">Shading</Label>
              <Select value={shading} onValueChange={(value) => setShading(value as ShadingMode)}>
                <SelectTrigger id="shading-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unlit">unlit</SelectItem>
                  <SelectItem value="flat">flat</SelectItem>
                  <SelectItem value="smooth">smooth</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="culling-select">Culling</Label>
              <Select value={culling} onValueChange={(value) => setCulling(value as CullingMode)}>
                <SelectTrigger id="culling-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">none</SelectItem>
                  <SelectItem value="back">back</SelectItem>
                  <SelectItem value="front">front</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="handedness-select">Handedness</Label>
              <Select value={handedness} onValueChange={(value) => setHandedness(value as HandednessMode)}>
                <SelectTrigger id="handedness-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="right-handed">right-handed</SelectItem>
                  <SelectItem value="left-handed">left-handed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="winding-select">Winding</Label>
              <Select value={winding} onValueChange={(value) => setWinding(value as WindingMode)}>
                <SelectTrigger id="winding-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CCW">CCW</SelectItem>
                  <SelectItem value="CW">CW</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="viewport-width">Viewport</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="viewport-width"
                  type="number"
                  className="w-24"
                  value={width}
                  onChange={(e) => setWidth(Math.max(100, Number(e.target.value) || 100))}
                />
                <span>x</span>
                <Input
                  id="viewport-height"
                  type="number"
                  className="w-24"
                  value={height}
                  onChange={(e) => setHeight(Math.max(100, Number(e.target.value) || 100))}
                />
              </div>
            </div>

            <div className="col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="rotation-y">Y Rotation (deg)</Label>
                <Input
                  id="rotation-y"
                  type="number"
                  min={ROTATION_Y_MIN}
                  max={ROTATION_Y_MAX}
                  step={1}
                  value={rotationY}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (!Number.isFinite(parsed)) {
                      return;
                    }
                    setRotationY(Math.max(ROTATION_Y_MIN, Math.min(ROTATION_Y_MAX, parsed)));
                  }}
                  className="h-8 w-24"
                />
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{ROTATION_Y_MIN}</span>
                <input
                  type="range"
                  min={ROTATION_Y_MIN}
                  max={ROTATION_Y_MAX}
                  step={1}
                  value={rotationY}
                  onChange={(e) => setRotationY(Number(e.target.value))}
                  className="w-full"
                />
                <span>{ROTATION_Y_MAX}</span>
              </div>
            </div>

            <div className="col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="rotation-x">X Rotation (deg)</Label>
                <Input
                  id="rotation-x"
                  type="number"
                  min={ROTATION_X_MIN}
                  max={ROTATION_X_MAX}
                  step={1}
                  value={rotationX}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (!Number.isFinite(parsed)) {
                      return;
                    }
                    setRotationX(Math.max(ROTATION_X_MIN, Math.min(ROTATION_X_MAX, parsed)));
                  }}
                  className="h-8 w-24"
                />
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{ROTATION_X_MIN}</span>
                <input
                  type="range"
                  min={ROTATION_X_MIN}
                  max={ROTATION_X_MAX}
                  step={1}
                  value={rotationX}
                  onChange={(e) => setRotationX(Number(e.target.value))}
                  className="w-full"
                />
                <span>{ROTATION_X_MAX}</span>
              </div>
            </div>

            <div className="col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="camera-radius">Camera radius (x)</Label>
                <Input
                  id="camera-radius"
                  type="number"
                  min={CAMERA_RADIUS_MIN}
                  max={CAMERA_RADIUS_MAX}
                  step={0.05}
                  value={cameraRadiusInput}
                  onChange={(e) => handleCameraRadiusChange(e.target.value)}
                  className={`h-8 w-24 ${cameraRadiusError ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                />
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{CAMERA_RADIUS_MIN}</span>
                <input
                  type="range"
                  min={CAMERA_RADIUS_MIN}
                  max={CAMERA_RADIUS_MAX}
                  step={0.05}
                  value={cameraRadiusScale}
                  onChange={(e) => handleCameraRadiusSliderChange(e.target.value)}
                  className="w-full"
                />
                <span>{CAMERA_RADIUS_MAX}</span>
              </div>
              {cameraRadiusError ? <p className="mt-1 text-xs text-red-600">{cameraRadiusError}</p> : null}
            </div>
          </div>

          <Alert variant={statusIsError ? 'destructive' : 'default'}>
            <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Status</span>
              <Badge variant={statusIsError ? 'destructive' : 'secondary'}>{statusNote}</Badge>
            </AlertTitle>
            <AlertDescription className="mt-2 flex flex-wrap gap-2">
              <Badge variant={errorCount > 0 ? 'destructive' : 'secondary'}>Errors: {errorCount}</Badge>
              <Badge variant={warningCount > 0 ? 'outline' : 'secondary'}>Warnings: {warningCount}</Badge>
              <Badge variant="outline">File: {selectedFileName}</Badge>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <section className="space-y-4">
        <MeshViewport
          mesh={meshVisible ? result?.mesh ?? null : null}
          diagnostics={diagnostics}
          width={width}
          height={height}
          projection={projection}
          culling={culling}
          handedness={handedness}
          winding={winding}
          shading={shading}
          rotationX={rotationX}
          rotationY={rotationY}
          cameraRadiusScale={cameraRadiusScale}
          fitRequestKey={fitRequestKey}
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Diagnostics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-2 flex items-center gap-2 text-xs">
              <Badge variant={errorCount > 0 ? 'destructive' : 'secondary'}>{errorCount} errors</Badge>
              <Badge variant={warningCount > 0 ? 'outline' : 'secondary'}>{warningCount} warnings</Badge>
            </div>
            <Separator className="mb-3" />
            <ScrollArea className="h-[420px] pr-3 text-xs">
              {diagnostics.length === 0 ? (
                <Alert>
                  <AlertDescription>No diagnostics.</AlertDescription>
                </Alert>
              ) : (
                <ul className="space-y-1">
                  {diagnostics.map((diag, index) => (
                    <li key={`${diag.code}-${diag.line}-${index}`} className="rounded border border-border p-2">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Badge variant={diag.severity === 'error' ? 'destructive' : 'outline'}>{diag.severity}</Badge>
                        <Badge variant="secondary">{diag.code}</Badge>
                        <span>line {diag.line}</span>
                      </div>
                      <p>{diag.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
