import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
type ColorMode = 'solid' | 'per-vertex' | 'normals';
type ExportFormat = 'vtx' | 'obj' | 'gltf';
type ParseMode = 'manual' | 'auto';
type WritableHandle = {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
};
type LiveFileHandle = {
  getFile: () => Promise<File>;
  name: string;
  createWritable?: () => Promise<WritableHandle>;
};

const COLOR_ATTRIBUTE_NAMES = new Set(['color3f', 'color4f', 'color3i', 'color4i']);

const SOLID_COLOR_PRESETS = [
  { id: 'slate', label: 'slate', color: '#9ca3af' },
  { id: 'blue', label: 'blue', color: '#60a5fa' },
  { id: 'green', label: 'green', color: '#4ade80' },
  { id: 'amber', label: 'amber', color: '#fbbf24' },
  { id: 'rose', label: 'rose', color: '#fb7185' }
] as const;

type SolidColorPresetId = (typeof SOLID_COLOR_PRESETS)[number]['id'] | 'custom';

function meshSupportsVertexColor(parsed: ParseResult | null): boolean {
  return Boolean(parsed?.mesh.attributes.some((attribute) => COLOR_ATTRIBUTE_NAMES.has(attribute.name)));
}

function meshSupportsNormals(parsed: ParseResult | null): boolean {
  return Boolean(parsed?.mesh.attributes.some((attribute) => attribute.name === 'normal3'));
}

function getPreferredColorMode(hasVertexColor: boolean, hasNormals: boolean): ColorMode {
  if (hasVertexColor) {
    return 'per-vertex';
  }
  if (hasNormals) {
    return 'normals';
  }
  return 'solid';
}

function findSolidColorPreset(color: string): SolidColorPresetId {
  const normalized = color.toLowerCase();
  const match = SOLID_COLOR_PRESETS.find((preset) => preset.color.toLowerCase() === normalized);
  return match ? match.id : 'custom';
}

function parseViewportRatio(value: string): { width: number; height: number } | null {
  const match = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(value);
  if (!match) {
    return null;
  }

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function formatViewportRatio(width: number, height: number): string {
  const divisor = gcd(width, height);
  const ratioWidth = Math.max(1, Math.round(width / divisor));
  const ratioHeight = Math.max(1, Math.round(height / divisor));
  return `${ratioWidth}:${ratioHeight}`;
}

export function App(): JSX.Element {
  const ROTATION_Y_MIN = -180;
  const ROTATION_Y_MAX = 180;
  const ROTATION_X_MIN = -90;
  const ROTATION_X_MAX = 90;
  const CAMERA_RADIUS_MIN = 1;
  const CAMERA_RADIUS_MAX = 4;
  const [editorText, setEditorText] = useState('');
  const [fileBaselineText, setFileBaselineText] = useState('');
  const [lastParsedSource, setLastParsedSource] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [liveFileHandle, setLiveFileHandle] = useState<LiveFileHandle | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('No file selected');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [meshVisible, setMeshVisible] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('Select a mesh file to begin');

  const [projection, setProjection] = useState<ProjectionMode>('perspective');
  const [culling, setCulling] = useState<CullingMode>('back');
  const [handedness, setHandedness] = useState<HandednessMode>('right-handed');
  const [winding, setWinding] = useState<WindingMode>('CCW');
  const [shading, setShading] = useState<ShadingMode>('flat');
  const [colorMode, setColorMode] = useState<ColorMode>('solid');
  const [solidColor, setSolidColor] = useState<string>(SOLID_COLOR_PRESETS[0].color);
  const [solidColorPreset, setSolidColorPreset] = useState<SolidColorPresetId>(SOLID_COLOR_PRESETS[0].id);
  const [debugWireframe, setDebugWireframe] = useState<boolean>(false);
  const [debugShowVertexIndices, setDebugShowVertexIndices] = useState<boolean>(false);
  const [debugShowFaceIndices, setDebugShowFaceIndices] = useState<boolean>(false);
  const [debugHighlightOrphans, setDebugHighlightOrphans] = useState<boolean>(false);
  const [debugHighlightDegenerates, setDebugHighlightDegenerates] = useState<boolean>(false);
  const [rotationX, setRotationX] = useState<number>(0);
  const [rotationY, setRotationY] = useState<number>(0);
  const [cameraRadiusScale, setCameraRadiusScale] = useState<number>(1);
  const [cameraRadiusInput, setCameraRadiusInput] = useState<string>('1');
  const [cameraRadiusError, setCameraRadiusError] = useState<string | null>(null);
  const [width, setWidth] = useState<number>(560);
  const [height, setHeight] = useState<number>(560);
  const [widthInput, setWidthInput] = useState<string>('560');
  const [heightInput, setHeightInput] = useState<string>('560');
  const [viewportRatioLocked, setViewportRatioLocked] = useState<boolean>(false);
  const [viewportSizeError, setViewportSizeError] = useState<string | null>(null);
  const [viewportRatioInput, setViewportRatioInput] = useState<string>('1:1');
  const [viewportRatioError, setViewportRatioError] = useState<string | null>(null);
  const [viewportColumnWidth, setViewportColumnWidth] = useState<number>(0);
  const [fitRequestKey, setFitRequestKey] = useState<number>(0);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('obj');
  const [exportIndexMode, setExportIndexMode] = useState<GltfIndexMode>('indexed');
  const [parseMode, setParseMode] = useState<ParseMode>('manual');
  const [lastExportedKeys, setLastExportedKeys] = useState<{ vtx: string; obj: string; gltf: string }>({
    vtx: '',
    obj: '',
    gltf: ''
  });

  const capabilityWindow = window as Window & {
    showOpenFilePicker?: () => Promise<LiveFileHandle[]>;
    showSaveFilePicker?: () => Promise<LiveFileHandle>;
  };
  const supportsFileHandleOpen = typeof capabilityWindow.showOpenFilePicker === 'function';
  const supportsFileHandleSaveAs = typeof capabilityWindow.showSaveFilePicker === 'function';
  const canSaveToSameFile = Boolean(liveFileHandle && typeof liveFileHandle.createWritable === 'function');
  const showVtxExport = !supportsFileHandleOpen;
  const sourceFileDirty = Boolean(selectedFile && editorText !== fileBaselineText);
  const structuredExportDirty = editorText !== lastParsedSource;
  const exportDirty = {
    vtx: editorText.length > 0 && lastExportedKeys.vtx !== editorText,
    obj: editorText.length > 0 && (structuredExportDirty || lastExportedKeys.obj !== lastParsedSource),
    gltf:
      editorText.length > 0 &&
      (structuredExportDirty || lastExportedKeys.gltf !== `${lastParsedSource}::${exportIndexMode}`)
  };
  const unsavedTargets: string[] = [];
  if (sourceFileDirty) {
    unsavedTargets.push('source file');
  }
  if (showVtxExport && exportDirty.vtx) {
    unsavedTargets.push('vtx');
  }
  if (exportDirty.obj) {
    unsavedTargets.push('obj');
  }
  if (exportDirty.gltf) {
    unsavedTargets.push('gltf');
  }
  const unsavedSummary = unsavedTargets.length > 0 ? unsavedTargets.join(', ') : 'none';

  const diagnostics = result?.diagnostics ?? [];
  const hasIndexedFaces = useMemo(() => Boolean(result?.mesh.indices.length), [result]);
  const hasVertexColor = useMemo(() => meshSupportsVertexColor(result), [result]);
  const hasNormals = useMemo(() => meshSupportsNormals(result), [result]);
  const errorCount = useMemo(() => diagnostics.filter((item) => item.severity === 'error').length, [diagnostics]);
  const warningCount = diagnostics.length - errorCount;
  const statusIsError = statusNote.toLowerCase().includes('failed') || errorCount > 0;
  const viewportColumnRef = useRef<HTMLDivElement | null>(null);

  const renderedViewportWidth = useMemo(() => {
    const available = viewportColumnWidth > 0 ? viewportColumnWidth : width;
    return Math.max(1, Math.min(width, Math.floor(available)));
  }, [viewportColumnWidth, width]);

  const renderedViewportHeight = useMemo(() => {
    const scale = width > 0 ? renderedViewportWidth / width : 1;
    return Math.max(1, Math.round(height * scale));
  }, [height, renderedViewportWidth, width]);

  const viewportIsClamped = renderedViewportWidth < width;

  useEffect(() => {
    const preferredMode = getPreferredColorMode(hasVertexColor, hasNormals);
    if (colorMode === 'per-vertex' && !hasVertexColor) {
      setColorMode(preferredMode);
      return;
    }
    if (colorMode === 'normals' && !hasNormals) {
      setColorMode(preferredMode);
    }
  }, [colorMode, hasNormals, hasVertexColor]);

  useEffect(() => {
    if (!hasIndexedFaces && debugShowFaceIndices) {
      setDebugShowFaceIndices(false);
    }
  }, [debugShowFaceIndices, hasIndexedFaces]);

  useEffect(() => {
    const node = viewportColumnRef.current;
    if (!node) {
      return;
    }

    const measure = () => setViewportColumnWidth(Math.max(0, Math.floor(node.clientWidth)));
    measure();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => measure());
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (viewportRatioLocked) {
      return;
    }
    setViewportRatioInput(formatViewportRatio(width, height));
    setViewportRatioError(null);
  }, [height, viewportRatioLocked, width]);

  const applyParse = useCallback((source: string, action: 'load' | 'reload' | 'parse'): void => {
    const parsed = parseMesh(source);
    const parsedHasVertexColor = meshSupportsVertexColor(parsed);
    const parsedHasNormals = meshSupportsNormals(parsed);
    const preferredColorMode = getPreferredColorMode(parsedHasVertexColor, parsedHasNormals);
    setLastParsedSource(source);
    setResult(parsed);
    setMeshVisible(true);
    setColorMode((current) => {
      if (action === 'load' || action === 'reload') {
        return preferredColorMode;
      }
      if (current === 'per-vertex' && !parsedHasVertexColor) {
        return preferredColorMode;
      }
      if (current === 'normals' && !parsedHasNormals) {
        return preferredColorMode;
      }
      return current;
    });

    if (parsed.diagnostics.some((item) => item.severity === 'error')) {
      if (action === 'load') {
        setStatusNote('Loaded with errors');
      } else if (action === 'reload') {
        setStatusNote('Reload completed with errors');
      } else {
        setStatusNote('Parse completed with errors');
      }
      return;
    }

    if (action === 'load') {
      setStatusNote('Mesh loaded successfully');
    } else if (action === 'reload') {
      setStatusNote('Reload completed successfully');
    } else {
      setStatusNote('Parse completed successfully');
    }
  }, []);

  useEffect(() => {
    if (parseMode !== 'auto') {
      return;
    }

    if (editorText.length === 0 || editorText === lastParsedSource) {
      return;
    }

    const timer = window.setTimeout(() => {
      applyParse(editorText, 'parse');
    }, 250);

    return () => window.clearTimeout(timer);
  }, [applyParse, editorText, lastParsedSource, parseMode]);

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

  async function handleFileSelection(file: File, handle: LiveFileHandle | null = null): Promise<void> {
    try {
      const text = await readFileAsText(file);
      setSelectedFile(file);
      setLiveFileHandle(handle);
      setSelectedFileName(file.name);
      setEditorText(text);
      setFileBaselineText(text);
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      applyParse(text, 'load');
    } catch {
      setSelectedFile(null);
      setLiveFileHandle(null);
      setSelectedFileName('No file selected');
      setResult(null);
      setMeshVisible(false);
      setEditorText('');
      setFileBaselineText('');
      setLastParsedSource('');
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      setStatusNote('Failed to read selected file. Mesh cleared.');
    }
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await handleFileSelection(file, null);
  }

  async function handleOpenLiveFile(): Promise<void> {
    if (!supportsFileHandleOpen) {
      setStatusNote('Live file reload is not supported in this browser. Use Mesh File input.');
      return;
    }

    try {
      const handles = await capabilityWindow.showOpenFilePicker!();
      const handle = handles[0];
      if (!handle) {
        return;
      }

      const file = await handle.getFile();
      await handleFileSelection(file, handle);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setStatusNote('Live file open failed.');
    }
  }

  async function handleReload(): Promise<void> {
    if (!liveFileHandle) {
      setStatusNote('Reload is only available when file handles are supported.');
      return;
    }

    if (editorText !== fileBaselineText) {
      const shouldDiscard = window.confirm(
        'You have unsaved editor changes. Reload will discard them and load the latest file from disk. Continue?'
      );
      if (!shouldDiscard) {
        return;
      }
    }

    try {
      const latestFile = await liveFileHandle.getFile();
      const latestText = await readFileAsText(latestFile);
      setSelectedFile(latestFile);
      setSelectedFileName(latestFile.name);
      setEditorText(latestText);
      setFileBaselineText(latestText);
      applyParse(latestText, 'reload');
    } catch {
      setMeshVisible(false);
      setStatusNote('Reload failed. Mesh cleared.');
    }
  }

  async function handleSaveToSameFile(): Promise<void> {
    if (!liveFileHandle || typeof liveFileHandle.createWritable !== 'function') {
      setStatusNote('Save to same file is unavailable in this browser.');
      return;
    }

    const shouldSave = window.confirm('Overwrite the current file on disk with editor contents?');
    if (!shouldSave) {
      return;
    }

    try {
      const writable = await liveFileHandle.createWritable();
      await writable.write(editorText);
      await writable.close();
      const latestFile = await liveFileHandle.getFile();
      setSelectedFile(latestFile);
      setSelectedFileName(latestFile.name);
      setFileBaselineText(editorText);
      setStatusNote(`Saved to ${latestFile.name}`);
    } catch {
      setStatusNote('Save failed.');
    }
  }

  async function handleSaveAsNewFile(): Promise<void> {
    if (!supportsFileHandleSaveAs) {
      setStatusNote('Save As is unavailable in this browser. Use Export VTX instead.');
      return;
    }

    try {
      const handle = await capabilityWindow.showSaveFilePicker!();
      if (!handle || typeof handle.createWritable !== 'function') {
        setStatusNote('Save As failed.');
        return;
      }
      const writable = await handle.createWritable();
      await writable.write(editorText);
      await writable.close();
      const latestFile = await handle.getFile();
      setLiveFileHandle(handle);
      setSelectedFile(latestFile);
      setSelectedFileName(latestFile.name);
      setFileBaselineText(editorText);
      setStatusNote(`Saved as ${latestFile.name}`);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setStatusNote('Save As failed.');
    }
  }

  function handleParseEditor(): void {
    if (editorText.trim().length === 0) {
      setResult(null);
      setMeshVisible(false);
      setLastParsedSource('');
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      setStatusNote('Editor is empty. Mesh cleared.');
      return;
    }
    applyParse(editorText, 'parse');
  }

  const canExport = exportFormat === 'vtx' ? editorText.length > 0 : meshVisible && Boolean(result);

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
    const baseName = getBaseDownloadName();
    if (exportFormat === 'vtx') {
      return {
        text: editorText,
        mimeType: 'text/plain;charset=utf-8',
        downloadName: `${baseName}.vtx`,
        label: 'VTX'
      };
    }

    if (!result) {
      return null;
    }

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

    if (exportFormat !== 'vtx' && structuredExportDirty) {
      setStatusNote('OBJ/glTF export is stale. Parse editor text first.');
      return;
    }

    const payload = buildExportPayload();
    if (!payload || !payload.text) {
      setStatusNote('Failed to export');
      return;
    }

    navigator.clipboard.writeText(payload.text).then(
      () => {
        if (exportFormat === 'vtx') {
          setLastExportedKeys((prev) => ({ ...prev, vtx: editorText }));
        } else if (exportFormat === 'obj') {
          setLastExportedKeys((prev) => ({ ...prev, obj: lastParsedSource }));
        } else {
          setLastExportedKeys((prev) => ({ ...prev, gltf: `${lastParsedSource}::${exportIndexMode}` }));
        }
        setStatusNote(`${payload.label} copied to clipboard`);
      },
      () => setStatusNote('Failed to copy export')
    );
  }

  function handleDownloadExport(): void {
    if (!canExport) {
      return;
    }

    if (exportFormat !== 'vtx' && structuredExportDirty) {
      setStatusNote('OBJ/glTF export is stale. Parse editor text first.');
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
      if (exportFormat === 'vtx') {
        setLastExportedKeys((prev) => ({ ...prev, vtx: editorText }));
      } else if (exportFormat === 'obj') {
        setLastExportedKeys((prev) => ({ ...prev, obj: lastParsedSource }));
      } else {
        setLastExportedKeys((prev) => ({ ...prev, gltf: `${lastParsedSource}::${exportIndexMode}` }));
      }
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
    setColorMode(getPreferredColorMode(hasVertexColor, hasNormals));
    setSolidColor(SOLID_COLOR_PRESETS[0].color);
    setSolidColorPreset(SOLID_COLOR_PRESETS[0].id);
    setDebugWireframe(false);
    setDebugShowVertexIndices(false);
    setDebugShowFaceIndices(false);
    setDebugHighlightOrphans(false);
    setDebugHighlightDegenerates(false);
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

  function parsePositiveInteger(value: string): number | null {
    if (!/^\d+$/.test(value.trim())) {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
      return null;
    }
    return parsed;
  }

  function syncLockedViewportByWidth(nextWidth: number): void {
    const ratio = parseViewportRatio(viewportRatioInput);
    if (!ratio) {
      setViewportRatioError('Ratio must use W:H (for example, 16:9).');
      return;
    }
    const nextHeight = Math.max(1, Math.round((nextWidth * ratio.height) / ratio.width));
    setHeight(nextHeight);
    setHeightInput(String(nextHeight));
    setViewportRatioError(null);
  }

  function syncLockedViewportByHeight(nextHeight: number): void {
    const ratio = parseViewportRatio(viewportRatioInput);
    if (!ratio) {
      setViewportRatioError('Ratio must use W:H (for example, 16:9).');
      return;
    }
    const nextWidth = Math.max(1, Math.round((nextHeight * ratio.width) / ratio.height));
    setWidth(nextWidth);
    setWidthInput(String(nextWidth));
    setViewportRatioError(null);
  }

  function handleViewportWidthChange(value: string): void {
    setWidthInput(value);
    const nextWidth = parsePositiveInteger(value);
    if (nextWidth === null) {
      if (value.trim().length > 0) {
        setViewportSizeError('Canvas width must be a positive integer.');
      } else {
        setViewportSizeError(null);
      }
      return;
    }
    setWidth(nextWidth);
    setViewportSizeError(null);
    if (viewportRatioLocked) {
      syncLockedViewportByWidth(nextWidth);
    }
  }

  function handleViewportHeightChange(value: string): void {
    setHeightInput(value);
    const nextHeight = parsePositiveInteger(value);
    if (nextHeight === null) {
      if (value.trim().length > 0) {
        setViewportSizeError('Canvas height must be a positive integer.');
      } else {
        setViewportSizeError(null);
      }
      return;
    }
    setHeight(nextHeight);
    setViewportSizeError(null);
    if (viewportRatioLocked) {
      syncLockedViewportByHeight(nextHeight);
    }
  }

  function handleViewportRatioChange(value: string): void {
    setViewportRatioInput(value);
    const ratio = parseViewportRatio(value);
    if (!ratio) {
      setViewportRatioError(viewportRatioLocked ? 'Ratio must use W:H (for example, 16:9).' : null);
      return;
    }
    setViewportRatioError(null);
    if (viewportRatioLocked) {
      const nextHeight = Math.max(1, Math.round((width * ratio.height) / ratio.width));
      setHeight(nextHeight);
      setHeightInput(String(nextHeight));
    }
  }

  function handleViewportRatioLockToggle(): void {
    const nextLocked = !viewportRatioLocked;
    setViewportRatioLocked(nextLocked);

    if (!nextLocked) {
      setViewportRatioError(null);
      return;
    }

    const ratio = parseViewportRatio(viewportRatioInput);
    if (!ratio) {
      const fallbackRatio = formatViewportRatio(width, height);
      setViewportRatioInput(fallbackRatio);
      setViewportRatioError(null);
      return;
    }

    const nextHeight = Math.max(1, Math.round((width * ratio.height) / ratio.width));
    setHeight(nextHeight);
    setHeightInput(String(nextHeight));
    setViewportRatioError(null);
  }

  function handleSolidColorPresetChange(value: string): void {
    const presetId = value as SolidColorPresetId;
    setSolidColorPreset(presetId);
    if (presetId === 'custom') {
      return;
    }
    const preset = SOLID_COLOR_PRESETS.find((item) => item.id === presetId);
    if (!preset) {
      return;
    }
    setSolidColor(preset.color);
  }

  function handleSolidColorChange(value: string): void {
    const normalized = value.toLowerCase();
    setSolidColor(normalized);
    setSolidColorPreset(findSolidColorPreset(normalized));
  }

  return (
    <main className="mx-auto grid min-h-screen w-full max-w-7xl gap-6 px-4 py-6 lg:grid-cols-12 lg:px-6">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Vertex</CardTitle>
          <CardDescription>File-first mesh loader with parser diagnostics and export scaffolding.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mesh-file">Mesh File</Label>
            {supportsFileHandleOpen ? (
              <Button variant="outline" size="sm" onClick={() => void handleOpenLiveFile()}>
                Open File
              </Button>
            ) : (
              <Input
                id="mesh-file"
                type="file"
                accept=".vtx,.txt,.mesh,text/plain"
                onChange={(event) => {
                  void handleFileInputChange(event);
                }}
              />
            )}
            <p className="text-xs text-muted-foreground">Selected: {selectedFileName}</p>
            <p className="text-xs text-muted-foreground">
              Reload source: {liveFileHandle ? 'live file handle' : selectedFile ? 'file snapshot' : 'none'}
            </p>
          </div>

          <Separator />

          <div className="flex flex-wrap gap-2">
            {supportsFileHandleOpen ? (
              <Button variant="outline" onClick={() => void handleReload()} disabled={!liveFileHandle}>
                Reload
              </Button>
            ) : null}
            {canSaveToSameFile ? (
              <Button variant="outline" onClick={() => void handleSaveToSameFile()}>
                Save {sourceFileDirty ? <span className="text-red-600">●</span> : null}
              </Button>
            ) : null}
            {supportsFileHandleSaveAs ? (
              <Button variant="outline" onClick={() => void handleSaveAsNewFile()}>
                Save As {sourceFileDirty ? <span className="text-red-600">●</span> : null}
              </Button>
            ) : null}
            <Button variant="outline" onClick={handleFitToMesh} disabled={!canExport}>
              Fit to mesh
            </Button>
            <Button variant="outline" onClick={handleResetRenderSettings}>
              Reset render settings
            </Button>
            <Select value={parseMode} onValueChange={(value) => setParseMode(value as ParseMode)}>
              <SelectTrigger id="parse-mode" className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">parse on action</SelectItem>
                <SelectItem value="auto">auto-parse</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={handleParseEditor} disabled={parseMode === 'auto'}>
              Parse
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
                  if (next !== 'gltf') {
                    setExportIndexMode('indexed');
                  }
                }}
              >
                <SelectTrigger id="export-format">
                  <div className="flex items-center gap-2">
                    <span className={exportDirty[exportFormat] ? 'text-red-600' : 'text-transparent'}>●</span>
                    <span>{exportFormat}</span>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {showVtxExport ? (
                    <SelectItem value="vtx">
                      <span className="inline-flex items-center gap-2">
                        <span className={exportDirty.vtx ? 'text-red-600' : 'text-transparent'}>●</span>
                        <span>vtx</span>
                      </span>
                    </SelectItem>
                  ) : null}
                  <SelectItem value="obj">
                    <span className="inline-flex items-center gap-2">
                      <span className={exportDirty.obj ? 'text-red-600' : 'text-transparent'}>●</span>
                      <span>obj</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="gltf">
                    <span className="inline-flex items-center gap-2">
                      <span className={exportDirty.gltf ? 'text-red-600' : 'text-transparent'}>●</span>
                      <span>gltf</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-[170px] space-y-1">
              <Label htmlFor="export-topology">Topology</Label>
              <Select
                value={exportIndexMode}
                onValueChange={(value) => setExportIndexMode(value as GltfIndexMode)}
                disabled={exportFormat !== 'gltf'}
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
            <Label htmlFor="mesh-preview">Editor</Label>
            <Textarea
              id="mesh-preview"
              className="h-56 resize-none font-mono leading-6"
              value={editorText}
              onChange={(event) => setEditorText(event.target.value)}
            />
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
              <Label htmlFor="color-mode-select">Color Mode</Label>
              <Select value={colorMode} onValueChange={(value) => setColorMode(value as ColorMode)}>
                <SelectTrigger id="color-mode-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="per-vertex" disabled={!hasVertexColor}>
                    per-vertex
                  </SelectItem>
                  <SelectItem value="normals" disabled={!hasNormals}>
                    normals-as-color
                  </SelectItem>
                  <SelectItem value="solid">solid</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="solid-color-preset">Solid Color</Label>
              <div className="mt-1 flex items-center gap-2">
                <Select value={solidColorPreset} onValueChange={handleSolidColorPresetChange} disabled={colorMode !== 'solid'}>
                  <SelectTrigger id="solid-color-preset" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SOLID_COLOR_PRESETS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.label}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">custom</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  id="solid-color"
                  type="color"
                  aria-label="Solid Color Picker"
                  value={solidColor}
                  onChange={(event) => handleSolidColorChange(event.target.value)}
                  disabled={colorMode !== 'solid'}
                  className="h-10 w-14 p-1"
                />
              </div>
              {colorMode !== 'solid' ? <p className="mt-1 text-xs text-muted-foreground">Available only in solid mode.</p> : null}
            </div>

            <div className="col-span-2">
              <Label>Debug Panel</Label>
              <div className="mt-1 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={debugWireframe ? 'default' : 'outline'}
                  aria-pressed={debugWireframe}
                  onClick={() => setDebugWireframe((value) => !value)}
                >
                  Wireframe overlay
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={debugShowVertexIndices ? 'default' : 'outline'}
                  aria-pressed={debugShowVertexIndices}
                  onClick={() => setDebugShowVertexIndices((value) => !value)}
                >
                  Show vertex indices
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={debugShowFaceIndices ? 'default' : 'outline'}
                  aria-pressed={debugShowFaceIndices}
                  disabled={!hasIndexedFaces}
                  onClick={() => setDebugShowFaceIndices((value) => !value)}
                >
                  Show face indices
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={debugHighlightOrphans ? 'default' : 'outline'}
                  aria-pressed={debugHighlightOrphans}
                  onClick={() => setDebugHighlightOrphans((value) => !value)}
                >
                  Highlight orphan vertices
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={debugHighlightDegenerates ? 'default' : 'outline'}
                  aria-pressed={debugHighlightDegenerates}
                  onClick={() => setDebugHighlightDegenerates((value) => !value)}
                >
                  Highlight degenerate faces
                </Button>
              </div>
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
              <Label htmlFor="viewport-width">Canvas size (requested)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="viewport-width"
                  type="number"
                  className="w-24"
                  value={widthInput}
                  onChange={(e) => handleViewportWidthChange(e.target.value)}
                  onBlur={() => setWidthInput(String(width))}
                />
                <span>x</span>
                <Input
                  id="viewport-height"
                  type="number"
                  className="w-24"
                  value={heightInput}
                  onChange={(e) => handleViewportHeightChange(e.target.value)}
                  onBlur={() => setHeightInput(String(height))}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={viewportRatioLocked ? 'default' : 'outline'}
                  aria-label="Ratio lock"
                  aria-pressed={viewportRatioLocked}
                  onClick={handleViewportRatioLockToggle}
                >
                  Ratio lock {viewportRatioLocked ? 'on' : 'off'}
                </Button>
                <Label htmlFor="viewport-ratio" className="text-xs">
                  Ratio (W:H)
                </Label>
                <Input
                  id="viewport-ratio"
                  type="text"
                  className={`h-8 w-24 ${viewportRatioError ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                  value={viewportRatioInput}
                  onChange={(event) => handleViewportRatioChange(event.target.value)}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Rendered: {renderedViewportWidth} x {renderedViewportHeight}
                {viewportIsClamped ? ' (clamped to column width)' : ''}
              </p>
              {viewportSizeError ? <p className="mt-1 text-xs text-red-600">{viewportSizeError}</p> : null}
              {viewportRatioError ? <p className="mt-1 text-xs text-red-600">{viewportRatioError}</p> : null}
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
              <Badge variant={unsavedTargets.length > 0 ? 'destructive' : 'secondary'}>Unsaved changes: {unsavedSummary}</Badge>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <section className="min-w-0 space-y-4 lg:col-span-7" ref={viewportColumnRef}>
        <MeshViewport
          mesh={meshVisible ? result?.mesh ?? null : null}
          diagnostics={diagnostics}
          width={renderedViewportWidth}
          height={renderedViewportHeight}
          projection={projection}
          culling={culling}
          handedness={handedness}
          winding={winding}
          shading={shading}
          colorMode={colorMode}
          solidColor={solidColor}
          debugWireframe={debugWireframe}
          debugShowVertexIndices={debugShowVertexIndices}
          debugShowFaceIndices={debugShowFaceIndices}
          debugHighlightOrphans={debugHighlightOrphans}
          debugHighlightDegenerates={debugHighlightDegenerates}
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
