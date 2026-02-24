import {
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { NativeSelect, NativeSelectOption } from './components/ui/native-select';
import { ScrollArea } from './components/ui/scroll-area';
import { Separator } from './components/ui/separator';
import { Switch } from './components/ui/switch';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar
} from './components/ui/sidebar';
import { Toggle } from './components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from './components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from './components/ui/tooltip';
import { SourceCodeEditor } from './components/source-code-editor';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bug,
  Circle,
  CircleOff,
  Droplets,
  Eye,
  Focus,
  Grid3x3,
  Palette,
  Pipette,
  RotateCcw,
  RotateCw,
  Scan,
  Shield,
  ShieldOff,
  SlidersHorizontal,
  Square,
  Sun,
  Triangle,
  TriangleAlert,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { exportGltf, type GltfIndexMode } from './core/exporters/gltf';
import { exportObj } from './core/exporters/obj';
import { exportVtx } from './core/exporters/vtx';
import type { ParseResult } from './core/mesh/types';
import { parseMesh, type ParseProgressStage } from './core/parser/parseMesh';
import { parseByFormat } from './core/parser/parseByFormat';
import { detectFormatFromText, resolveInputFormat, type MeshSourceFormat, type ParseInputFormat } from './core/parser/sourceFormat';
import type { ParseAction, ParseWorkerMessage, ParseWorkerRequest } from './core/parser/workerProtocol';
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
type ParseStatusMode = 'idle' | 'active';
type FileLoadStatusMode = 'idle' | 'reading';

type ConvertTargetFormat = 'vtx' | 'obj' | 'gltf';

const COLOR_ATTRIBUTE_NAMES = new Set(['color3f', 'color4f', 'color3i', 'color4i']);

const SOLID_COLOR_PRESETS = [
  { id: 'slate', label: 'slate', color: '#9ca3af' },
  { id: 'blue', label: 'blue', color: '#60a5fa' },
  { id: 'green', label: 'green', color: '#4ade80' },
  { id: 'amber', label: 'amber', color: '#fbbf24' },
  { id: 'rose', label: 'rose', color: '#fb7185' }
] as const;

const FORMAT_LABEL: Record<MeshSourceFormat, string> = {
  unknown: 'Unknown',
  vtx: 'VTX',
  obj: 'OBJ',
  gltf: 'glTF'
};

const LARGE_EDITOR_TEXT_THRESHOLD = 1_000_000;
const LEFT_PANEL_DEFAULT_WIDTH = 340;
const LEFT_PANEL_RESIZE_CLICK_DRAG_THRESHOLD_PX = 4;
const REMEMBER_UI_STORAGE_KEY = 'vertex:remember-ui';
const LEFT_PANEL_WIDTH_STORAGE_KEY = 'vertex:left-panel-width';
const DEBUG_SETTINGS_STORAGE_KEY = 'vertex:debug-settings';
const ROTATION_X_MIN = -90;
const ROTATION_X_MAX = 90;
const CAMERA_RADIUS_MIN = 1;
const CAMERA_RADIUS_MAX = 4;
const ZOOM_PERCENT_STEP = 10;
const KEYBOARD_ROTATION_STEP = 5;

type SolidColorPresetId = (typeof SOLID_COLOR_PRESETS)[number]['id'] | 'custom';

type PersistedDebugSettings = {
  wireframe?: boolean;
  wireframeOnly?: boolean;
  vertexLabels?: boolean;
  faceLabels?: boolean;
  orphans?: boolean;
  degenerates?: boolean;
};

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
}

function canUseUiPersistence(): boolean {
  return typeof window !== 'undefined' && !isJsdomEnvironment();
}

function readStoredLeftPanelWidth(): number | null {
  if (!canUseUiPersistence()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(LEFT_PANEL_WIDTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredLeftPanelWidth(width: number): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(LEFT_PANEL_WIDTH_STORAGE_KEY, String(Math.round(width)));
  } catch {
    // ignore storage failures
  }
}

function readStoredDebugSettings(): PersistedDebugSettings | null {
  if (!canUseUiPersistence()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(DEBUG_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as PersistedDebugSettings | null;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredDebugSettings(settings: PersistedDebugSettings): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(DEBUG_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage failures
  }
}

function readStoredRememberUiPreference(): boolean {
  if (!canUseUiPersistence()) {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(REMEMBER_UI_STORAGE_KEY);
    if (raw === null) {
      return true;
    }
    return raw !== '0';
  } catch {
    return true;
  }
}

function writeStoredRememberUiPreference(enabled: boolean): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(REMEMBER_UI_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage failures
  }
}

function clearStoredUiPreferences(): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.removeItem(LEFT_PANEL_WIDTH_STORAGE_KEY);
    window.localStorage.removeItem(DEBUG_SETTINGS_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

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

function wrapRotationY(value: number): number {
  let wrapped = value;
  while (wrapped > 180) {
    wrapped -= 360;
  }
  while (wrapped < -180) {
    wrapped += 360;
  }
  return Number(wrapped.toFixed(3));
}

function clampRotationX(value: number): number {
  return Math.max(ROTATION_X_MIN, Math.min(ROTATION_X_MAX, value));
}

function clampCameraRadius(value: number): number {
  return Math.max(CAMERA_RADIUS_MIN, Math.min(CAMERA_RADIUS_MAX, value));
}

function clampZoomPercent(value: number): number {
  return Math.max((CAMERA_RADIUS_MIN / CAMERA_RADIUS_MAX) * 100, Math.min((CAMERA_RADIUS_MIN / CAMERA_RADIUS_MIN) * 100, value));
}

function radiusToZoomPercent(radius: number): number {
  const safeRadius = clampCameraRadius(radius);
  return clampZoomPercent((CAMERA_RADIUS_MIN / safeRadius) * 100);
}

function zoomPercentToRadius(percent: number): number {
  const safePercent = clampZoomPercent(percent);
  return clampCameraRadius((CAMERA_RADIUS_MIN * 100) / safePercent);
}

function formatRotationValue(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function formatZoomPercentValue(value: number): string {
  return Math.round(value).toString();
}

function formatParseStage(stage: ParseProgressStage): string {
  switch (stage) {
    case 'header':
      return 'header';
    case 'vertices':
      return 'vertices';
    case 'indices':
      return 'indices';
    case 'validate':
      return 'validate';
    case 'done':
      return 'done';
    default:
      return 'parse';
  }
}

function includesIgnoredDataWarnings(parsed: ParseResult): boolean {
  return parsed.diagnostics.some(
    (diag) => diag.severity === 'warning' && diag.message.toLowerCase().includes('ignored')
  );
}

function SidebarOpenBridge({ onChange }: { onChange: (open: boolean) => void }): null {
  const { open } = useSidebar();

  useEffect(() => {
    onChange(open);
  }, [onChange, open]);

  return null;
}

export function App(): JSX.Element {
  const [editorText, setEditorText] = useState('');
  const [fileBaselineText, setFileBaselineText] = useState('');
  const [lastParsedSource, setLastParsedSource] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [liveFileHandle, setLiveFileHandle] = useState<LiveFileHandle | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('No file selected');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [meshVisible, setMeshVisible] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('Select a mesh file to begin');
  const [deferredSourceText, setDeferredSourceText] = useState<string | null>(null);
  const [fileLoadStatus, setFileLoadStatus] = useState<FileLoadStatusMode>('idle');
  const [fileLoadProgress, setFileLoadProgress] = useState<number>(0);
  const [sourceFormat, setSourceFormat] = useState<MeshSourceFormat>('unknown');
  const [inputFormatMode, setInputFormatMode] = useState<ParseInputFormat>('auto');
  const [convertTargetFormat, setConvertTargetFormat] = useState<ConvertTargetFormat>('vtx');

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
  const [debugWireframeOnly, setDebugWireframeOnly] = useState<boolean>(false);

  const [rotationX, setRotationX] = useState<number>(0);
  const [rotationY, setRotationY] = useState<number>(0);
  const [rotationXInput, setRotationXInput] = useState<string>('0');
  const [rotationYInput, setRotationYInput] = useState<string>('0');
  const [cameraRadiusScale, setCameraRadiusScale] = useState<number>(1);
  const [cameraRadiusInput, setCameraRadiusInput] = useState<string>(formatZoomPercentValue(radiusToZoomPercent(1)));
  const [cameraRadiusError, setCameraRadiusError] = useState<string | null>(null);

  const [exportFormat, setExportFormat] = useState<ExportFormat>('obj');
  const [exportIndexMode, setExportIndexMode] = useState<GltfIndexMode>('indexed');
  const [parseMode, setParseMode] = useState<ParseMode>('manual');
  const [parseStatus, setParseStatus] = useState<ParseStatusMode>('idle');
  const [parseProgress, setParseProgress] = useState<number>(0);
  const [parseProgressStage, setParseProgressStage] = useState<ParseProgressStage>('header');
  const [lastExportedKeys, setLastExportedKeys] = useState<{ vtx: string; obj: string; gltf: string }>({
    vtx: '',
    obj: '',
    gltf: ''
  });

  const [optionsPanelOpen, setOptionsPanelOpen] = useState<boolean>(false);
  const [statusPanelOpen, setStatusPanelOpen] = useState<boolean>(false);
  const [editorJumpRequest, setEditorJumpRequest] = useState<{ line: number; token: number } | null>(null);
  const [rememberUiPreferences, setRememberUiPreferences] = useState<boolean>(() => readStoredRememberUiPreference());
  const [uiPrefsHydrated, setUiPrefsHydrated] = useState<boolean>(false);
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(() => {
    if (typeof window === 'undefined') {
      return LEFT_PANEL_DEFAULT_WIDTH;
    }
    return Math.max(LEFT_PANEL_DEFAULT_WIDTH, Math.floor(window.innerWidth * 0.5));
  });
  const [isLeftPanelResizing, setIsLeftPanelResizing] = useState<boolean>(false);

  const capabilityWindow = window as Window & {
    showOpenFilePicker?: () => Promise<LiveFileHandle[]>;
    showSaveFilePicker?: () => Promise<LiveFileHandle>;
  };

  const supportsFileHandleOpen = typeof capabilityWindow.showOpenFilePicker === 'function';
  const supportsFileHandleSaveAs = typeof capabilityWindow.showSaveFilePicker === 'function';

  const activeSourceText = deferredSourceText ?? editorText;
  const isLargeSourceDeferred = deferredSourceText !== null;
  const canSaveToSameFile = Boolean(
    liveFileHandle && typeof liveFileHandle.createWritable === 'function' && !isLargeSourceDeferred
  );
  const showVtxExport = !supportsFileHandleOpen;
  const sourceFileDirty = Boolean(selectedFile && !isLargeSourceDeferred && editorText !== fileBaselineText);
  const structuredExportDirty = activeSourceText !== lastParsedSource;
  const exportDirty = {
    vtx: activeSourceText.length > 0 && lastExportedKeys.vtx !== activeSourceText,
    obj: activeSourceText.length > 0 && (structuredExportDirty || lastExportedKeys.obj !== lastParsedSource),
    gltf:
      activeSourceText.length > 0 &&
      (structuredExportDirty || lastExportedKeys.gltf !== `${lastParsedSource}::${exportIndexMode}`)
  };

  const diagnostics = useMemo(() => result?.diagnostics ?? [], [result]);
  const hasIndexedFaces = useMemo(() => Boolean(result?.mesh.indices.length), [result]);
  const hasVertexColor = useMemo(() => meshSupportsVertexColor(result), [result]);
  const hasNormals = useMemo(() => meshSupportsNormals(result), [result]);
  const errorCount = useMemo(() => diagnostics.filter((item) => item.severity === 'error').length, [diagnostics]);
  const warningCount = diagnostics.length - errorCount;
  const statusIsError = statusNote.toLowerCase().includes('failed') || errorCount > 0;
  const isParsing = parseStatus === 'active';
  const isReadingFile = fileLoadStatus === 'reading';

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

  const parseWorkerRef = useRef<Worker | null>(null);
  const parseRequestIdRef = useRef(0);
  const fileReaderRef = useRef<FileReader | null>(null);
  const loadRequestIdRef = useRef(0);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);
  const solidColorInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{ active: boolean; pointerId: number | null; x: number; y: number }>({
    active: false,
    pointerId: null,
    x: 0,
    y: 0
  });
  const editorJumpTokenRef = useRef(0);

  const getLeftPanelExpandedWidth = useCallback((): number => {
    if (typeof window === 'undefined') {
      return LEFT_PANEL_DEFAULT_WIDTH;
    }
    return Math.max(LEFT_PANEL_DEFAULT_WIDTH, Math.floor(window.innerWidth * 0.5));
  }, []);

  const clampLeftPanelWidth = useCallback(
    (width: number): number => {
      const expandedWidth = getLeftPanelExpandedWidth();
      return Math.max(LEFT_PANEL_DEFAULT_WIDTH, Math.min(expandedWidth, Math.round(width)));
    },
    [getLeftPanelExpandedWidth]
  );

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
    if (!debugWireframe && debugWireframeOnly) {
      setDebugWireframeOnly(false);
    }
  }, [debugWireframe, debugWireframeOnly]);

  useEffect(() => {
    setRotationXInput(formatRotationValue(rotationX));
  }, [rotationX]);

  useEffect(() => {
    setRotationYInput(formatRotationValue(rotationY));
  }, [rotationY]);

  const clearActiveWorker = useCallback(() => {
    if (parseWorkerRef.current) {
      parseWorkerRef.current.terminate();
      parseWorkerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearActiveWorker();
      const reader = fileReaderRef.current;
      if (reader && reader.readyState === FileReader.LOADING) {
        reader.abort();
      }
      fileReaderRef.current = null;
    };
  }, [clearActiveWorker]);

  useEffect(() => {
    const handleResize = (): void => {
      setLeftPanelWidth((current) => clampLeftPanelWidth(current));
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [clampLeftPanelWidth]);

  useLayoutEffect(() => {
    if (rememberUiPreferences) {
      const storedWidth = readStoredLeftPanelWidth();
      if (storedWidth !== null) {
        setLeftPanelWidth(clampLeftPanelWidth(storedWidth));
      }

      const storedDebug = readStoredDebugSettings();
      if (storedDebug) {
        setDebugWireframe(Boolean(storedDebug.wireframe));
        setDebugWireframeOnly(Boolean(storedDebug.wireframe) && Boolean(storedDebug.wireframeOnly));
        setDebugShowVertexIndices(Boolean(storedDebug.vertexLabels));
        setDebugShowFaceIndices(Boolean(storedDebug.faceLabels));
        setDebugHighlightOrphans(Boolean(storedDebug.orphans));
        setDebugHighlightDegenerates(Boolean(storedDebug.degenerates));
      }
    }

    setUiPrefsHydrated(true);
  }, [clampLeftPanelWidth, rememberUiPreferences]);

  useEffect(() => {
    writeStoredRememberUiPreference(rememberUiPreferences);
    if (!rememberUiPreferences) {
      clearStoredUiPreferences();
    }
  }, [rememberUiPreferences]);

  useEffect(() => {
    if (!uiPrefsHydrated || !rememberUiPreferences) {
      return;
    }
    writeStoredLeftPanelWidth(leftPanelWidth);
  }, [leftPanelWidth, rememberUiPreferences, uiPrefsHydrated]);

  useEffect(() => {
    if (!uiPrefsHydrated || !rememberUiPreferences) {
      return;
    }
    writeStoredDebugSettings({
      wireframe: debugWireframe,
      wireframeOnly: debugWireframeOnly,
      vertexLabels: debugShowVertexIndices,
      faceLabels: debugShowFaceIndices,
      orphans: debugHighlightOrphans,
      degenerates: debugHighlightDegenerates
    });
  }, [
    debugHighlightDegenerates,
    debugHighlightOrphans,
    debugShowFaceIndices,
    debugShowVertexIndices,
    debugWireframe,
    debugWireframeOnly
    ,
    rememberUiPreferences,
    uiPrefsHydrated
  ]);

  const applyParsedResult = useCallback(
    (parsed: ParseResult, source: string, action: ParseAction, parsedFormat: MeshSourceFormat): void => {
      const parsedHasVertexColor = meshSupportsVertexColor(parsed);
      const parsedHasNormals = meshSupportsNormals(parsed);
      const preferredColorMode = getPreferredColorMode(parsedHasVertexColor, parsedHasNormals);

      setSourceFormat(parsedFormat);
      setLastParsedSource(source);
      setResult(parsed);
      setMeshVisible(parsed.mesh.vertexRows.length > 0);
      setColorMode((current) => {
        if (action === 'load' || action === 'reload' || action === 'parse') {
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

      const actionLabel = action === 'load' ? 'Loaded' : action === 'reload' ? 'Reloaded' : 'Parsed';
      const formatLabel = FORMAT_LABEL[parsedFormat];

      if (parsed.diagnostics.some((item) => item.severity === 'error')) {
        setStatusNote(`${actionLabel} ${formatLabel} with errors.`);
        return;
      }

      if (parsed.mesh.vertexRows.length === 0) {
        setStatusNote(`${actionLabel} ${formatLabel}; no renderable geometry.`);
        return;
      }

      setStatusNote(`${actionLabel} ${formatLabel} successfully.`);
    },
    []
  );

  const parseSource = useCallback(
    async (source: string, action: ParseAction, fileName?: string | null): Promise<void> => {
      parseRequestIdRef.current += 1;
      const requestId = parseRequestIdRef.current;
      clearActiveWorker();
      setParseStatus('active');
      setParseProgress(0);
      setParseProgressStage('header');

      const resolvedFormat = resolveInputFormat(source, inputFormatMode, fileName);
      setSourceFormat(resolvedFormat);

      if (action === 'load') {
        setStatusNote(`Parsing ${FORMAT_LABEL[resolvedFormat]} file...`);
      } else if (action === 'reload') {
        setStatusNote(`Parsing reloaded ${FORMAT_LABEL[resolvedFormat]} file...`);
      } else {
        setStatusNote(`Parsing editor text as ${FORMAT_LABEL[resolvedFormat]}...`);
      }

      const finish = (): void => {
        if (parseRequestIdRef.current === requestId) {
          setParseStatus('idle');
          setParseProgress(0);
        }
      };

      if (resolvedFormat === 'unknown') {
        const parsed = parseByFormat(source, 'unknown');
        if (parseRequestIdRef.current === requestId) {
          applyParsedResult(parsed, source, action, 'unknown');
        }
        finish();
        return;
      }

      if (resolvedFormat !== 'vtx') {
        try {
          setParseProgress(30);
          const parsed = parseByFormat(source, resolvedFormat);
          if (parseRequestIdRef.current !== requestId) {
            return;
          }
          setParseProgress(100);
          setParseProgressStage('done');
          applyParsedResult(parsed, source, action, resolvedFormat);
        } catch {
          if (parseRequestIdRef.current === requestId) {
            setStatusNote('Parse failed.');
          }
        } finally {
          finish();
        }
        return;
      }

      const runSyncVtx = (): void => {
        try {
          const parsed = parseMesh(source, {
            onProgress: (progress) => {
              if (parseRequestIdRef.current !== requestId) {
                return;
              }
              setParseProgress(progress.percent);
              setParseProgressStage(progress.stage);
            }
          });
          if (parseRequestIdRef.current !== requestId) {
            return;
          }
          applyParsedResult(parsed, source, action, 'vtx');
        } catch {
          if (parseRequestIdRef.current === requestId) {
            setStatusNote('Parse failed.');
          }
        } finally {
          finish();
        }
      };

      if (typeof Worker === 'undefined') {
        runSyncVtx();
        return;
      }

      try {
        await new Promise<void>((resolve) => {
          const worker = new Worker(new URL('./core/parser/parseMesh.worker.ts', import.meta.url), { type: 'module' });
          parseWorkerRef.current = worker;

          const finalize = () => {
            if (parseWorkerRef.current === worker) {
              parseWorkerRef.current = null;
            }
            worker.terminate();
            finish();
            resolve();
          };

          worker.onmessage = (event: MessageEvent<ParseWorkerMessage>) => {
            const message = event.data;
            if (!message || message.requestId !== requestId) {
              return;
            }

            if (message.type === 'progress') {
              setParseProgress(message.progress.percent);
              setParseProgressStage(message.progress.stage);
              return;
            }

            if (message.type === 'result') {
              applyParsedResult(message.result, message.source, message.action, 'vtx');
              finalize();
              return;
            }

            setStatusNote(`Parse failed: ${message.message}`);
            finalize();
          };

          worker.onerror = () => {
            if (parseRequestIdRef.current === requestId) {
              setStatusNote('Parse failed.');
            }
            finalize();
          };

          const request: ParseWorkerRequest = {
            type: 'parse',
            requestId,
            source,
            action
          };
          worker.postMessage(request);
        });
      } catch {
        runSyncVtx();
      }
    },
    [applyParsedResult, clearActiveWorker, inputFormatMode]
  );

  function handleCancelParse(): void {
    if (!isParsing) {
      return;
    }
    parseRequestIdRef.current += 1;
    clearActiveWorker();
    setParseStatus('idle');
    setParseProgress(0);
    setStatusNote('Parse canceled.');
  }

  function handleCancelFileLoad(): void {
    if (!isReadingFile) {
      return;
    }
    loadRequestIdRef.current += 1;
    const reader = fileReaderRef.current;
    fileReaderRef.current = null;
    if (reader && reader.readyState === FileReader.LOADING) {
      reader.abort();
    }
    setFileLoadStatus('idle');
    setFileLoadProgress(0);
    setStatusNote('File load canceled.');
  }

  useEffect(() => {
    if (parseMode !== 'auto') {
      return;
    }

    if (isLargeSourceDeferred) {
      return;
    }

    if (editorText.length === 0 || editorText === lastParsedSource) {
      return;
    }

    const timer = window.setTimeout(() => {
      const hintName = selectedFileName !== 'No file selected' ? selectedFileName : undefined;
      void parseSource(editorText, 'parse', hintName);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [editorText, isLargeSourceDeferred, lastParsedSource, parseMode, parseSource, selectedFileName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setRotationY((value) => wrapRotationY(value - KEYBOARD_ROTATION_STEP));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setRotationY((value) => wrapRotationY(value + KEYBOARD_ROTATION_STEP));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setRotationX((value) => clampRotationX(value + KEYBOARD_ROTATION_STEP));
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setRotationX((value) => clampRotationX(value - KEYBOARD_ROTATION_STEP));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function readFileWithFileReader(file: File, requestId: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      fileReaderRef.current = reader;
      setFileLoadStatus('reading');
      setFileLoadProgress(0);
      setStatusNote(`Reading ${file.name}...`);

      function clearReader(): void {
        if (fileReaderRef.current === reader) {
          fileReaderRef.current = null;
        }
      }

      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.onabort = () => reject(new DOMException('File read aborted', 'AbortError'));
      reader.onprogress = (event) => {
        if (!event.lengthComputable || loadRequestIdRef.current !== requestId) {
          return;
        }
        const percent = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
        setFileLoadProgress(percent);
      };
      reader.onloadend = () => {
        clearReader();
      };
      reader.readAsText(file);
    });
  }

  async function readFileAsText(file: File, requestId: number): Promise<string> {
    if (typeof FileReader !== 'undefined') {
      return readFileWithFileReader(file, requestId);
    }

    if (typeof file.text === 'function') {
      setFileLoadStatus('reading');
      setFileLoadProgress(0);
      setStatusNote(`Reading ${file.name}...`);
      const text = await file.text();
      if (loadRequestIdRef.current === requestId) {
        setFileLoadProgress(100);
      }
      return text;
    }

    throw new Error('No file reader available');
  }

  async function handleFileSelection(file: File, handle: LiveFileHandle | null = null): Promise<void> {
    loadRequestIdRef.current += 1;
    const requestId = loadRequestIdRef.current;

    try {
      const text = await readFileAsText(file, requestId);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }

      setFileLoadProgress(100);
      setFileLoadStatus('idle');
      const shouldDeferEditor = text.length > LARGE_EDITOR_TEXT_THRESHOLD;
      setSelectedFile(file);
      setLiveFileHandle(handle);
      setSelectedFileName(file.name);
      setDeferredSourceText(shouldDeferEditor ? text : null);
      setEditorText(shouldDeferEditor ? '' : text);
      setFileBaselineText(shouldDeferEditor ? '' : text);
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      if (shouldDeferEditor) {
        setStatusNote('Large file loaded in responsive mode. Click "Load Full Editor" only if you need to edit text.');
      }
      await parseSource(text, 'load', file.name);
      if (loadRequestIdRef.current === requestId) {
        setFileLoadProgress(0);
      }
    } catch (error) {
      setFileLoadStatus('idle');
      setFileLoadProgress(0);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        setStatusNote('File load canceled.');
        return;
      }
      setSelectedFile(null);
      setLiveFileHandle(null);
      setSelectedFileName('No file selected');
      setResult(null);
      setMeshVisible(false);
      setDeferredSourceText(null);
      setEditorText('');
      setFileBaselineText('');
      setLastParsedSource('');
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      setSourceFormat('unknown');
      setStatusNote('Failed to read selected file. Mesh cleared.');
    }
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await handleFileSelection(file, null);
    event.target.value = '';
  }

  function handleOpenSourceFile(): void {
    if (supportsFileHandleOpen) {
      void handleOpenLiveFile();
      return;
    }
    fallbackFileInputRef.current?.click();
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

    if (!isLargeSourceDeferred && editorText !== fileBaselineText) {
      const shouldDiscard = window.confirm(
        'You have unsaved editor changes. Reload will discard them and load the latest file from disk. Continue?'
      );
      if (!shouldDiscard) {
        return;
      }
    }

    loadRequestIdRef.current += 1;
    const requestId = loadRequestIdRef.current;

    try {
      const latestFile = await liveFileHandle.getFile();
      const latestText = await readFileAsText(latestFile, requestId);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      setFileLoadProgress(100);
      setFileLoadStatus('idle');
      const shouldDeferEditor = latestText.length > LARGE_EDITOR_TEXT_THRESHOLD;
      setSelectedFile(latestFile);
      setSelectedFileName(latestFile.name);
      setDeferredSourceText(shouldDeferEditor ? latestText : null);
      setEditorText(shouldDeferEditor ? '' : latestText);
      setFileBaselineText(shouldDeferEditor ? '' : latestText);
      await parseSource(latestText, 'reload', latestFile.name);
      if (loadRequestIdRef.current === requestId) {
        setFileLoadProgress(0);
      }
    } catch (error) {
      setFileLoadStatus('idle');
      setFileLoadProgress(0);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        setStatusNote('File load canceled.');
        return;
      }
      setMeshVisible(false);
      setStatusNote('Reload failed. Mesh cleared.');
    }
  }

  async function handleSaveToSameFile(): Promise<void> {
    if (!liveFileHandle || typeof liveFileHandle.createWritable !== 'function') {
      setStatusNote('Save to same file is unavailable in this browser.');
      return;
    }

    if (isLargeSourceDeferred) {
      setStatusNote('Save is disabled while large-file editor mode is deferred.');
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

    if (isLargeSourceDeferred) {
      setStatusNote('Save As is disabled while large-file editor mode is deferred.');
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
    if (activeSourceText.trim().length === 0) {
      setResult(null);
      setMeshVisible(false);
      setSourceFormat('unknown');
      setLastParsedSource('');
      setLastExportedKeys({ vtx: '', obj: '', gltf: '' });
      setStatusNote('Editor is empty. Mesh cleared.');
      return;
    }
    const hintName = selectedFileName !== 'No file selected' ? selectedFileName : undefined;
    void parseSource(activeSourceText, 'parse', hintName);
  }

  async function handleConvertEditor(): Promise<void> {
    if (activeSourceText.trim().length === 0) {
      setStatusNote('Editor is empty.');
      return;
    }

    const detected = resolveInputFormat(
      activeSourceText,
      inputFormatMode,
      selectedFileName !== 'No file selected' ? selectedFileName : undefined
    );
    if (detected === 'unknown') {
      setStatusNote('Cannot convert because input format is unknown. Select a format and parse first.');
      return;
    }

    const parsed = parseByFormat(activeSourceText, detected);
    if (parsed.diagnostics.some((diag) => diag.severity === 'error')) {
      applyParsedResult(parsed, activeSourceText, 'parse', detected);
      setStatusNote('Conversion blocked: fix parse errors first.');
      return;
    }

    if (detected === 'gltf' && convertTargetFormat !== 'gltf' && includesIgnoredDataWarnings(parsed)) {
      const accepted = window.confirm(
        'This glTF contains non-geometry data that is ignored in mesh-only mode. Converting may drop those fields. Continue?'
      );
      if (!accepted) {
        return;
      }
    }

    let convertedText = '';
    if (convertTargetFormat === 'vtx') {
      convertedText = exportVtx(parsed.mesh);
    } else if (convertTargetFormat === 'obj') {
      convertedText = exportObj(parsed.mesh);
    } else {
      convertedText = exportGltf(parsed.mesh, { indexMode: exportIndexMode });
    }

    if (!convertedText) {
      setStatusNote('Conversion failed.');
      return;
    }

    setDeferredSourceText(null);
    setEditorText(convertedText);
    setLastExportedKeys({ vtx: '', obj: '', gltf: '' });

    const convertedFormat = detectFormatFromText(convertedText);
    setSourceFormat(convertedFormat);
    setStatusNote(`Editor converted to ${FORMAT_LABEL[convertedFormat]}.`);

    if (parseMode === 'auto') {
      void parseSource(convertedText, 'parse');
    }
  }

  function handleLoadFullEditor(): void {
    if (!deferredSourceText) {
      return;
    }
    setEditorText(deferredSourceText);
    setFileBaselineText(deferredSourceText);
    setDeferredSourceText(null);
    setStatusNote('Loaded full text into editor.');
  }

  const handleDebugLabelPick = useCallback(
    ({ sourceLine }: { sourceLine: number }) => {
      if (isLargeSourceDeferred) {
        setStatusNote('Editor text is deferred. Click "Load Full Editor" to jump to source lines.');
        return;
      }
      editorJumpTokenRef.current += 1;
      setEditorJumpRequest({
        line: sourceLine,
        token: editorJumpTokenRef.current
      });
    },
    [isLargeSourceDeferred]
  );

  const handleLeftPanelResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();

      const startX = event.clientX;
      const startWidth = leftPanelWidth;
      let didDrag = false;

      setIsLeftPanelResizing(true);
      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const cleanup = (): void => {
        setIsLeftPanelResizing(false);
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
      };

      const handlePointerMove = (moveEvent: PointerEvent): void => {
        const delta = moveEvent.clientX - startX;
        if (!didDrag && Math.abs(delta) >= LEFT_PANEL_RESIZE_CLICK_DRAG_THRESHOLD_PX) {
          didDrag = true;
        }
        if (!didDrag) {
          return;
        }
        setLeftPanelWidth(clampLeftPanelWidth(startWidth + delta));
      };

      const handlePointerUp = (): void => {
        cleanup();
        if (didDrag) {
          return;
        }
        setLeftPanelWidth((current) => {
          const expandedWidth = getLeftPanelExpandedWidth();
          const isExpanded = Math.abs(current - expandedWidth) <= LEFT_PANEL_RESIZE_CLICK_DRAG_THRESHOLD_PX;
          return isExpanded ? LEFT_PANEL_DEFAULT_WIDTH : expandedWidth;
        });
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp, { once: true });
    },
    [clampLeftPanelWidth, getLeftPanelExpandedWidth, leftPanelWidth]
  );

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

  function clearDebugSettings(): void {
    setDebugWireframe(false);
    setDebugWireframeOnly(false);
    setDebugShowVertexIndices(false);
    setDebugShowFaceIndices(false);
    setDebugHighlightOrphans(false);
    setDebugHighlightDegenerates(false);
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
    clearDebugSettings();
    setRotationX(0);
    setRotationY(0);
    setRotationXInput('0');
    setRotationYInput('0');
    setCameraRadiusScale(1);
    setCameraRadiusInput(formatZoomPercentValue(radiusToZoomPercent(1)));
    setCameraRadiusError(null);
  }

  function handleRotationXInputChange(value: string): void {
    if (!/^-?\d*(\.\d{0,3})?$/.test(value)) {
      return;
    }
    setRotationXInput(value);
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }
    setRotationX(clampRotationX(parsed));
  }

  function handleRotationXBlur(): void {
    const parsed = Number(rotationXInput);
    if (!Number.isFinite(parsed)) {
      setRotationXInput(formatRotationValue(rotationX));
      return;
    }
    const clamped = clampRotationX(parsed);
    setRotationX(clamped);
    setRotationXInput(formatRotationValue(clamped));
  }

  function handleRotationYInputChange(value: string): void {
    if (!/^-?\d*(\.\d{0,3})?$/.test(value)) {
      return;
    }
    setRotationYInput(value);
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }
    setRotationY(wrapRotationY(parsed));
  }

  function handleRotationYBlur(): void {
    const parsed = Number(rotationYInput);
    if (!Number.isFinite(parsed)) {
      setRotationYInput(formatRotationValue(rotationY));
      return;
    }
    const wrapped = wrapRotationY(parsed);
    setRotationY(wrapped);
    setRotationYInput(formatRotationValue(wrapped));
  }

  function handleCameraRadiusChange(value: string): void {
    const normalized = value.replace(',', '.');
    if (!/^\d*(\.\d{0,1})?$/.test(normalized)) {
      return;
    }
    setCameraRadiusInput(normalized);

    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
      setCameraRadiusError(`Enter a zoom from ${formatZoomPercentValue(radiusToZoomPercent(CAMERA_RADIUS_MAX))}% to ${formatZoomPercentValue(radiusToZoomPercent(CAMERA_RADIUS_MIN))}%.`);
      return;
    }

    const zoomMin = radiusToZoomPercent(CAMERA_RADIUS_MAX);
    const zoomMax = radiusToZoomPercent(CAMERA_RADIUS_MIN);
    if (parsed < zoomMin || parsed > zoomMax) {
      setCameraRadiusError(`Zoom must be between ${formatZoomPercentValue(zoomMin)}% and ${formatZoomPercentValue(zoomMax)}%.`);
      return;
    }

    setCameraRadiusError(null);
    setCameraRadiusScale(zoomPercentToRadius(parsed));
  }

  function handleCameraRadiusBlur(): void {
    const parsed = Number(cameraRadiusInput);
    const zoomMin = radiusToZoomPercent(CAMERA_RADIUS_MAX);
    const zoomMax = radiusToZoomPercent(CAMERA_RADIUS_MIN);
    if (!Number.isFinite(parsed) || parsed < zoomMin || parsed > zoomMax) {
      setCameraRadiusInput(formatZoomPercentValue(radiusToZoomPercent(cameraRadiusScale)));
      return;
    }
    setCameraRadiusInput(formatZoomPercentValue(parsed));
  }

  function handleCameraRadiusSliderChange(value: string): void {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }
    const clamped = clampZoomPercent(parsed);
    setCameraRadiusScale(zoomPercentToRadius(clamped));
    setCameraRadiusInput(formatZoomPercentValue(clamped));
    setCameraRadiusError(null);
  }

  function adjustZoomPercentByStep(direction: 1 | -1): void {
    setCameraRadiusScale((currentRadius) => {
      const currentZoom = radiusToZoomPercent(currentRadius);
      const scaled = currentZoom / ZOOM_PERCENT_STEP;
      const isOnStep = Math.abs(scaled - Math.round(scaled)) < 1e-8;

      let next = currentZoom;
      if (direction > 0) {
        next = isOnStep ? currentZoom + ZOOM_PERCENT_STEP : Math.ceil(scaled) * ZOOM_PERCENT_STEP;
      } else {
        next = isOnStep ? currentZoom - ZOOM_PERCENT_STEP : Math.floor(scaled) * ZOOM_PERCENT_STEP;
      }

      const clamped = clampZoomPercent(next);
      setCameraRadiusInput(formatZoomPercentValue(clamped));
      setCameraRadiusError(null);
      return zoomPercentToRadius(clamped);
    });
  }

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    const target = event.target as HTMLElement;
    if (target.closest('[data-viewport-control="true"]')) {
      return;
    }

    dragRef.current.active = true;
    dragRef.current.pointerId = event.pointerId;
    dragRef.current.x = event.clientX;
    dragRef.current.y = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (!dragRef.current.active || dragRef.current.pointerId !== event.pointerId) {
      return;
    }

    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    dragRef.current.x = event.clientX;
    dragRef.current.y = event.clientY;

    setRotationY((value) => wrapRotationY(value + dx * 0.45));
    setRotationX((value) => clampRotationX(value - dy * 0.35));
  }

  function handleViewportPointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    if (dragRef.current.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleViewportDoubleClick(event: ReactMouseEvent<HTMLDivElement>): void {
    const target = event.target as HTMLElement;
    if (target.closest('[data-viewport-control="true"]')) {
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      adjustZoomPercentByStep(-1);
      return;
    }
    adjustZoomPercentByStep(1);
  }

  function getBaseDownloadName(): string {
    if (!selectedFile || selectedFileName === 'No file selected') {
      return 'mesh';
    }

    const dotIndex = selectedFileName.lastIndexOf('.');
    return dotIndex > 0 ? selectedFileName.slice(0, dotIndex) : selectedFileName;
  }

  function buildExportPayload(): { text: string; mimeType: string; downloadName: string; label: string } | null {
    const baseName = getBaseDownloadName();

    if (!result) {
      return null;
    }

    if (exportFormat === 'vtx') {
      return {
        text: exportVtx(result.mesh),
        mimeType: 'text/plain;charset=utf-8',
        downloadName: `${baseName}.vtx`,
        label: 'VTX'
      };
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

  const canExport = !isReadingFile && !isParsing && meshVisible && Boolean(result);
  const parseInputFormatOptions: Array<{ value: ParseInputFormat; label: string }> = [
    { value: 'auto', label: 'Auto detect' },
    { value: 'vtx', label: 'VTX' },
    { value: 'obj', label: 'OBJ' },
    { value: 'gltf', label: 'glTF' }
  ];
  const exportFormatOptions: Array<{ value: ExportFormat; label: string }> = [
    ...(showVtxExport ? [{ value: 'vtx' as const, label: 'VTX' }] : []),
    { value: 'obj', label: 'OBJ' },
    { value: 'gltf', label: 'glTF' }
  ];
  const exportTopologyOptions: Array<{ value: GltfIndexMode; label: string }> = [
    { value: 'indexed', label: 'Indexed' },
    { value: 'non-indexed', label: 'Non-indexed' }
  ];
  const convertTargetOptions: Array<{ value: ConvertTargetFormat; label: string }> = [
    { value: 'vtx', label: 'vtx' },
    { value: 'obj', label: 'obj' },
    { value: 'gltf', label: 'gltf' }
  ];

  function handleCopyExport(): void {
    if (!canExport || !navigator.clipboard) {
      return;
    }

    if (structuredExportDirty) {
      setStatusNote('Export output is stale. Parse editor text first.');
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
          setLastExportedKeys((prev) => ({ ...prev, vtx: activeSourceText }));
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

    if (structuredExportDirty) {
      setStatusNote('Export output is stale. Parse editor text first.');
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
        setLastExportedKeys((prev) => ({ ...prev, vtx: activeSourceText }));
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

  type IconOption<TValue extends string> = {
    value: TValue;
    label: string;
    icon: LucideIcon;
    disabled?: boolean;
  };

  const projectionOptions: IconOption<ProjectionMode>[] = [
    { value: 'perspective', label: 'Perspective', icon: Eye },
    { value: 'orthographic', label: 'Orthographic', icon: Square }
  ];
  const shadingOptions: IconOption<ShadingMode>[] = [
    { value: 'unlit', label: 'Unlit', icon: Sun },
    { value: 'flat', label: 'Flat', icon: Square },
    { value: 'smooth', label: 'Smooth', icon: Circle }
  ];
  const colorModeOptions: IconOption<ColorMode>[] = [
    { value: 'per-vertex', label: 'Vertex', icon: Palette, disabled: !hasVertexColor },
    { value: 'normals', label: 'Normal', icon: Scan, disabled: !hasNormals },
    { value: 'solid', label: 'Solid', icon: Droplets }
  ];
  const cullingOptions: IconOption<CullingMode>[] = [
    { value: 'none', label: 'None', icon: CircleOff },
    { value: 'back', label: 'Back', icon: Shield },
    { value: 'front', label: 'Front', icon: ShieldOff }
  ];
  const handednessOptions: IconOption<HandednessMode>[] = [
    { value: 'right-handed', label: 'Right', icon: ArrowRight },
    { value: 'left-handed', label: 'Left', icon: ArrowLeft }
  ];
  const windingOptions: IconOption<WindingMode>[] = [
    { value: 'CCW', label: 'CCW', icon: RotateCcw },
    { value: 'CW', label: 'CW', icon: RotateCw }
  ];

  const debugGroupValue = [
    debugWireframe ? 'wireframe' : '',
    debugWireframeOnly ? 'wireframe-only' : '',
    debugShowVertexIndices ? 'vertex' : '',
    debugShowFaceIndices ? 'face' : '',
    debugHighlightOrphans ? 'orphans' : '',
    debugHighlightDegenerates ? 'degenerates' : ''
  ].filter((value) => value.length > 0);

  function renderToggleItem<TValue extends string>(
    groupLabel: string,
    option: IconOption<TValue>,
    selected: boolean
  ): JSX.Element {
    const Icon = option.icon;
    const expandedStateClasses =
      'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary data-[state=off]:bg-background data-[state=off]:text-foreground';
    const collapsedStateClasses =
      selected
        ? 'bg-blue-600 text-white ring-2 ring-blue-500 border-blue-500 relative z-10 hover:bg-blue-600 hover:text-white'
        : 'bg-background text-foreground hover:bg-background hover:text-foreground';
    const expandedClasses = 'rounded-none first:rounded-l-md last:rounded-r-md border-l-0 first:border-l w-full justify-center';
    const collapsedClasses =
      'h-8 w-8 p-0 rounded-none first:rounded-t-md last:rounded-b-md border-t-0 first:border-t border-l border-r justify-center';
    const itemContent = (
      <ToggleGroupItem
        key={option.value}
        value={option.value}
        size="sm"
        variant="outline"
        aria-label={`${groupLabel} ${option.label}`}
        disabled={option.disabled}
        className={`${optionsPanelOpen ? `${expandedStateClasses} ${expandedClasses}` : `${collapsedStateClasses} ${collapsedClasses}`}`}
      >
        {optionsPanelOpen ? <span>{option.label}</span> : <Icon className="h-4 w-4" />}
      </ToggleGroupItem>
    );

    if (optionsPanelOpen) {
      return itemContent;
    }

    return (
      <Tooltip key={option.value}>
        <TooltipTrigger asChild>{itemContent}</TooltipTrigger>
        <TooltipContent side="left">{`${groupLabel}: ${option.label}`}</TooltipContent>
      </Tooltip>
    );
  }

  function renderOptionSection<TValue extends string>(config: {
    groupLabel: string;
    groupIcon: LucideIcon;
    value: TValue;
    onValueChange: (value: TValue) => void;
    options: IconOption<TValue>[];
  }): JSX.Element {
    const GroupIcon = config.groupIcon;

    if (!optionsPanelOpen) {
      return (
        <div className="flex flex-col items-center">
          <ToggleGroup
            type="single"
            value={config.value}
            onValueChange={(value) => {
              if (!value) {
                return;
              }
              config.onValueChange(value as TValue);
            }}
            className="flex-col items-stretch gap-0"
          >
            {config.options.map((option) => renderToggleItem(config.groupLabel, option, config.value === option.value))}
          </ToggleGroup>
        </div>
      );
    }

    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <GroupIcon className="h-3.5 w-3.5" />
          <span>{config.groupLabel}</span>
        </div>

        <ToggleGroup
          type="single"
          value={config.value}
          onValueChange={(value) => {
            if (!value) {
              return;
            }
            config.onValueChange(value as TValue);
          }}
          className="!grid w-full gap-0"
          style={
            { gridTemplateColumns: `repeat(${config.options.length}, minmax(0, 1fr))` } as React.CSSProperties
          }
        >
          {config.options.map((option) => renderToggleItem(config.groupLabel, option, config.value === option.value))}
        </ToggleGroup>
      </div>
    );
  }

  return (
    <div className="flex h-screen min-h-0 flex-col overflow-hidden">
      <header className="flex h-10 items-center justify-between border-b border-border bg-card px-3">
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-semibold">Vertex</h1>
          <Badge variant="outline">Source: {FORMAT_LABEL[sourceFormat]}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md border border-input px-2 py-1.5">
            <Switch
              id="remember-ui"
              size="sm"
              checked={rememberUiPreferences}
              aria-label="Remember UI"
              onCheckedChange={setRememberUiPreferences}
            />
            <Label htmlFor="remember-ui" className="text-xs font-medium">
              Remember UI
            </Label>
          </div>
          <Button size="sm" variant="outline" onClick={() => setStatusPanelOpen((value) => !value)}>
            Status
          </Button>
          {unsavedTargets.length > 0 ? (
            <span aria-label="Dirty" title="Dirty" className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600" />
          ) : null}
          {warningCount > 0 ? (
            <Badge variant="outline" className="border-yellow-500 bg-yellow-50 text-yellow-700">
              Warn
            </Badge>
          ) : null}
          {errorCount > 0 ? (
            <Badge variant="outline" className="border-red-500 bg-red-50 text-red-700">
              Err
            </Badge>
          ) : null}
        </div>
      </header>

      <SidebarProvider
        defaultOpen={false}
        className="min-h-0 flex-1 overflow-hidden"
      >
        <SidebarOpenBridge onChange={setOptionsPanelOpen} />
        <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className="shrink-0 border-r border-border bg-card"
          style={{ width: leftPanelWidth }}
        >
          <ScrollArea className="h-full">
            <div className="space-y-2 p-2.5 text-xs">
              <Card>
                <CardHeader className="space-y-1 p-3 pb-1.5">
                  <CardTitle className="text-sm">Source</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0">
                  <Input
                    ref={fallbackFileInputRef}
                    id="mesh-file"
                    aria-label="Mesh File"
                    type="file"
                    accept=".vtx,.mesh,.obj,.gltf,.txt,text/plain,application/json,model/gltf+json"
                    className="sr-only"
                    disabled={isReadingFile || isParsing}
                    onChange={(event) => {
                      void handleFileInputChange(event);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    <Button variant="outline" size="sm" onClick={handleOpenSourceFile} disabled={isReadingFile || isParsing}>
                      Open
                    </Button>
                    {supportsFileHandleOpen ? (
                      <Button variant="outline" size="sm" onClick={() => void handleReload()} disabled={!liveFileHandle || isReadingFile}>
                        Reload
                      </Button>
                    ) : null}
                    {canSaveToSameFile ? (
                      <Button variant="outline" size="sm" onClick={() => void handleSaveToSameFile()} disabled={isReadingFile}>
                        Save {sourceFileDirty ? <span className="text-blue-600">●</span> : null}
                      </Button>
                    ) : null}
                    {supportsFileHandleSaveAs ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleSaveAsNewFile()}
                        disabled={isLargeSourceDeferred || isReadingFile}
                      >
                        Save As {sourceFileDirty ? <span className="text-blue-600">●</span> : null}
                      </Button>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">Selected: {selectedFileName}</p>
                  <a href="docs/vtx-format.html" target="_blank" rel="noreferrer" className="inline-block text-xs text-blue-700 underline">
                    VTX format docs
                  </a>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="space-y-1 p-3 pb-1.5">
                  <CardTitle className="text-sm">Parse</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-1">
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor="parse-input-format" className="text-xs">
                        Input
                      </Label>
                      <NativeSelect
                        id="parse-input-format"
                        value={inputFormatMode}
                        disabled={isReadingFile || isParsing}
                        onChange={(event) => setInputFormatMode(event.target.value as ParseInputFormat)}
                        className="w-full"
                      >
                        {parseInputFormatOptions.map((option) => (
                          <NativeSelectOption key={option.value} value={option.value}>
                            {option.label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <Toggle
                      size="sm"
                      variant="outline"
                      pressed={parseMode === 'auto'}
                      aria-label="Toggle auto parse"
                      onPressedChange={(pressed) => setParseMode(pressed ? 'auto' : 'manual')}
                    >
                      Auto
                    </Toggle>
                    <Button variant="outline" size="sm" onClick={handleParseEditor} disabled={parseMode === 'auto' || isParsing || isReadingFile}>
                      Parse
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {isReadingFile ? (
                      <Button variant="outline" size="sm" onClick={handleCancelFileLoad}>
                        Cancel Load
                      </Button>
                    ) : null}
                    {isParsing ? (
                      <Button variant="outline" size="sm" onClick={handleCancelParse}>
                        Cancel Parse
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="space-y-1 p-3 pb-1.5">
                  <CardTitle className="text-sm">Export</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] items-end gap-1">
                    <div className="relative">
                      {exportDirty[exportFormat] ? (
                        <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-blue-600">●</span>
                      ) : null}
                      <NativeSelect
                        id="export-format"
                        aria-label="Export Format"
                        value={exportFormat}
                        onChange={(event) => {
                          const next = event.target.value as ExportFormat;
                          setExportFormat(next);
                          if (next !== 'gltf') {
                            setExportIndexMode('indexed');
                          }
                        }}
                        className={`w-full ${exportDirty[exportFormat] ? '[&_select]:pl-5' : ''}`}
                      >
                        {exportFormatOptions.map((option) => (
                          <NativeSelectOption key={option.value} value={option.value}>
                            {option.label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <NativeSelect
                      id="export-topology"
                      aria-label="Export Topology"
                      value={exportIndexMode}
                      disabled={exportFormat !== 'gltf'}
                      onChange={(event) => setExportIndexMode(event.target.value as GltfIndexMode)}
                      className="w-full"
                    >
                      {exportTopologyOptions.map((option) => (
                        <NativeSelectOption key={option.value} value={option.value}>
                          {option.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <Button variant="outline" size="sm" onClick={handleDownloadExport} disabled={!canExport}>
                      Download
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleCopyExport} disabled={!canExport}>
                      Copy
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="space-y-1 p-3 pb-1.5">
                  <CardTitle className="text-sm">Convert</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-1">
                    <NativeSelect
                      id="convert-target"
                      aria-label="Convert Editor To"
                      value={convertTargetFormat}
                      onChange={(event) => setConvertTargetFormat(event.target.value as ConvertTargetFormat)}
                      className="w-full"
                    >
                      {convertTargetOptions.map((option) => (
                        <NativeSelectOption key={option.value} value={option.value}>
                          {option.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <Button variant="outline" size="sm" onClick={() => void handleConvertEditor()} disabled={isReadingFile || isParsing}>
                      Convert
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="p-3 pb-1.5">
                  <CardTitle className="text-sm">Editor</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0">
                  {isLargeSourceDeferred ? (
                    <Alert>
                      <AlertTitle>Large File Mode</AlertTitle>
                      <AlertDescription className="mt-2 space-y-2 text-xs">
                        <p>Editor text is deferred to keep UI responsive. Parsing/export uses the loaded source text.</p>
                        <Button variant="outline" size="sm" onClick={handleLoadFullEditor}>
                          Load Full Editor
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <SourceCodeEditor
                      ariaLabel="Editor"
                      value={editorText}
                      onChange={setEditorText}
                      jumpToLineRequest={editorJumpRequest}
                    />
                  )}
                </CardContent>
              </Card>
            </div>
          </ScrollArea>
        </aside>

        <div
          role="separator"
          aria-label="Resize editor panel"
          aria-orientation="vertical"
          title="Drag to resize editor panel, click to toggle width"
          onPointerDown={handleLeftPanelResizePointerDown}
          className="group relative z-20 flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center bg-transparent"
        >
          <div
            className={`h-20 w-1 rounded-full transition-colors ${
              isLeftPanelResizing ? 'bg-ring' : 'bg-border group-hover:bg-foreground/30'
            }`}
          />
        </div>

        <section
          className="relative min-w-0 flex-1 bg-muted/20 p-2"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onDoubleClick={handleViewportDoubleClick}
        >
          <div className="relative h-full w-full">
            <MeshViewport
              mesh={meshVisible ? result?.mesh ?? null : null}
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
              onDebugLabelPick={handleDebugLabelPick}
            />

            <div data-viewport-control="true" className="absolute bottom-3 right-3 z-30">
              <Button variant="outline" size="sm" className="h-7 bg-card/80 backdrop-blur-sm" onClick={handleResetRenderSettings}>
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
                  onChange={(e) => setRotationY(wrapRotationY(Number(e.target.value)))}
                  className="min-w-0 flex-1"
                />
                <Input
                  id="rotation-y"
                  type="text"
                  inputMode="decimal"
                  step={1}
                  value={rotationYInput}
                  onChange={(e) => handleRotationYInputChange(e.target.value)}
                  onBlur={handleRotationYBlur}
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
                    onChange={(e) => setRotationX(clampRotationX(Number(e.target.value)))}
                    className="w-28 -rotate-90"
                  />
                </div>
                <Input
                  id="rotation-x"
                  type="text"
                  inputMode="decimal"
                  step={1}
                  value={rotationXInput}
                  onChange={(e) => handleRotationXInputChange(e.target.value)}
                  onBlur={handleRotationXBlur}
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
                  onClick={() => adjustZoomPercentByStep(-1)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      adjustZoomPercentByStep(-1);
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
                  onChange={(e) => handleCameraRadiusSliderChange(e.target.value)}
                  className="w-24"
                />
                <span
                  role="button"
                  tabIndex={0}
                  onClick={() => adjustZoomPercentByStep(1)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      adjustZoomPercentByStep(1);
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
                  onChange={(e) => handleCameraRadiusChange(e.target.value)}
                  onBlur={handleCameraRadiusBlur}
                  className={`h-7 w-[4em] px-0 text-right text-xs tabular-nums ${cameraRadiusError ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                />
                <span className="text-xs text-muted-foreground">%</span>
              </div>
              {cameraRadiusError ? <p className="mt-1 max-w-[120px] text-xs text-red-600">{cameraRadiusError}</p> : null}
            </div>

            {statusPanelOpen ? (
              <Card className="absolute right-3 top-3 z-20 w-[380px] max-w-[90vw] border shadow-lg">
                <CardHeader className="space-y-1 p-3 pb-2">
                  <CardTitle className="text-sm">Status and Diagnostics</CardTitle>
                  <CardDescription className="text-xs">Collapsed by default; open when needed.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 p-3 pt-0 text-xs">
                  <Alert variant={statusIsError ? 'destructive' : 'default'}>
                    <AlertTitle className="flex flex-wrap items-center justify-between gap-2">
                      <span>Status</span>
                      <Badge variant={statusIsError ? 'destructive' : 'secondary'}>{statusNote}</Badge>
                    </AlertTitle>
                    <AlertDescription className="mt-2 flex flex-wrap gap-2">
                      <Badge
                        variant="outline"
                        className={errorCount > 0 ? 'border-red-500 bg-red-50 text-red-700' : 'text-muted-foreground'}
                      >
                        Errors: {errorCount}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={warningCount > 0 ? 'border-yellow-500 bg-yellow-50 text-yellow-700' : 'text-muted-foreground'}
                      >
                        Warnings: {warningCount}
                      </Badge>
                      <Badge variant="outline">File: {selectedFileName}</Badge>
                      <Badge variant="outline">Source: {FORMAT_LABEL[sourceFormat]}</Badge>
                      <Badge
                        variant="outline"
                        className={unsavedTargets.length > 0 ? 'border-blue-500 bg-blue-50 text-blue-700' : 'text-muted-foreground'}
                      >
                        Unsaved: {unsavedSummary}
                      </Badge>
                      {isReadingFile ? <Badge variant="outline">Reading: {fileLoadProgress}%</Badge> : null}
                      {isParsing ? (
                        <Badge variant="outline">
                          Parsing: {parseProgress}% ({formatParseStage(parseProgressStage)})
                        </Badge>
                      ) : null}
                    </AlertDescription>
                  </Alert>

                  <Separator />

                  <ScrollArea className="h-[280px] pr-3">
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
            ) : null}
          </div>
        </section>

        <Sidebar
          side="right"
          variant="sidebar"
          collapsible="icon"
          className="top-10 h-[calc(100svh-2.5rem)] border-l border-sidebar-border"
        >
          <SidebarHeader className="border-b border-sidebar-border p-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold group-data-[collapsible=icon]:hidden">Options</h2>
              <span className="hidden h-7 w-7 items-center justify-center text-sidebar-foreground/70 group-data-[collapsible=icon]:inline-flex">
                <SlidersHorizontal className="h-4 w-4" />
                <span className="sr-only">Options</span>
              </span>
              <SidebarTrigger
                className="h-7 w-7"
                aria-label={optionsPanelOpen ? 'Collapse options sidebar' : 'Expand options sidebar'}
              />
            </div>
          </SidebarHeader>

          <SidebarContent>
            <ScrollArea className="h-full">
              <div className="space-y-3 p-3 text-xs group-data-[collapsible=icon]:px-2">
                {renderOptionSection({
                  groupLabel: 'Projection',
                  groupIcon: Eye,
                  value: projection,
                  onValueChange: (value) => setProjection(value as ProjectionMode),
                  options: projectionOptions
                })}

                {renderOptionSection({
                  groupLabel: 'Shading',
                  groupIcon: Sun,
                  value: shading,
                  onValueChange: (value) => setShading(value as ShadingMode),
                  options: shadingOptions
                })}

                {renderOptionSection({
                  groupLabel: 'Culling',
                  groupIcon: Shield,
                  value: culling,
                  onValueChange: (value) => setCulling(value as CullingMode),
                  options: cullingOptions
                })}

                {renderOptionSection({
                  groupLabel: 'Handedness',
                  groupIcon: ArrowLeftRight,
                  value: handedness,
                  onValueChange: (value) => setHandedness(value as HandednessMode),
                  options: handednessOptions
                })}

                {renderOptionSection({
                  groupLabel: 'Winding',
                  groupIcon: RotateCcw,
                  value: winding,
                  onValueChange: (value) => setWinding(value as WindingMode),
                  options: windingOptions
                })}

                {renderOptionSection({
                  groupLabel: 'Color Mode',
                  groupIcon: Palette,
                  value: colorMode,
                  onValueChange: (value) => setColorMode(value as ColorMode),
                  options: colorModeOptions
                })}

                {colorMode === 'solid' ? (
                  <div className={optionsPanelOpen ? 'space-y-1' : 'space-y-2'}>
                    {optionsPanelOpen ? (
                      <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <Pipette className="h-3.5 w-3.5" />
                        <span>Solid Color</span>
                      </div>
                    ) : null}

                    <div className={`flex items-center ${optionsPanelOpen ? 'justify-start flex-nowrap gap-0 overflow-x-auto' : 'flex-col justify-center gap-0'}`}>
                      <ToggleGroup
                        type="single"
                        value={solidColorPreset === 'custom' ? '' : solidColorPreset}
                        onValueChange={(value) => {
                          if (!value) {
                            return;
                          }
                          handleSolidColorPresetChange(value);
                        }}
                        className={optionsPanelOpen ? 'justify-start gap-0 flex-nowrap' : 'flex-col items-center gap-0'}
                      >
                        {SOLID_COLOR_PRESETS.map((preset) => {
                          const swatch = (
                            <ToggleGroupItem
                              key={preset.id}
                              value={preset.id}
                              size="sm"
                              variant="outline"
                              aria-label={`Solid color ${preset.label}`}
                              className={`${optionsPanelOpen ? 'h-9 w-9' : 'h-8 w-8'} p-0 rounded-none data-[state=on]:ring-2 data-[state=on]:ring-blue-500 data-[state=on]:border-blue-500 data-[state=on]:relative data-[state=on]:z-10 ${
                                optionsPanelOpen
                                  ? 'first:rounded-l-md border-l-0 first:border-l'
                                  : 'first:rounded-t-md last:rounded-b-md border-t-0 first:border-t border-l border-r'
                              }`}
                              style={{ backgroundColor: preset.color }}
                            />
                          );
                          if (optionsPanelOpen) {
                            return swatch;
                          }
                          return (
                            <Tooltip key={preset.id}>
                              <TooltipTrigger asChild>{swatch}</TooltipTrigger>
                              <TooltipContent side="left">{`Solid color: ${preset.label}`}</TooltipContent>
                            </Tooltip>
                          );
                        })}
                      </ToggleGroup>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-label="Open custom solid color picker"
                            onClick={() => {
                              solidColorInputRef.current?.click();
                            }}
                            className={`${optionsPanelOpen ? 'h-9 w-9' : 'h-8 w-8'} rounded-none bg-background p-0 hover:bg-background ${
                              optionsPanelOpen
                                ? 'rounded-r-md border-l-0'
                                : 'rounded-b-md border-t-0 border-l border-r'
                            } ${solidColorPreset === 'custom' ? 'ring-2 ring-blue-500 border-blue-500 relative z-10' : ''}`}
                            style={{ color: solidColor }}
                          >
                            <Pipette className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        {!optionsPanelOpen ? <TooltipContent side="left">Solid color picker</TooltipContent> : null}
                      </Tooltip>
                      <Input
                        ref={solidColorInputRef}
                        id="solid-color"
                        type="color"
                        aria-label="Solid Color Picker"
                        value={solidColor}
                        onChange={(event) => handleSolidColorChange(event.target.value)}
                        className="sr-only"
                      />
                    </div>
                  </div>
                ) : null}

                <SidebarSeparator />

                <div className={optionsPanelOpen ? 'space-y-1' : 'space-y-2'}>
                  {optionsPanelOpen ? (
                    <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <Bug className="h-3.5 w-3.5" />
                      <span>Debug</span>
                    </div>
                  ) : null}

                  <ToggleGroup
                    type="multiple"
                    value={debugGroupValue}
                    onValueChange={(values) => {
                      const next = new Set(values);
                      const nextWireframe = next.has('wireframe');
                      setDebugWireframe(nextWireframe);
                      setDebugWireframeOnly(nextWireframe && next.has('wireframe-only'));
                      setDebugShowVertexIndices(next.has('vertex'));
                      setDebugShowFaceIndices(next.has('face') && hasIndexedFaces);
                      setDebugHighlightOrphans(next.has('orphans'));
                      setDebugHighlightDegenerates(next.has('degenerates'));
                    }}
                    className={optionsPanelOpen ? 'justify-start flex-wrap gap-0' : 'flex-col items-center gap-0'}
                  >
                    {[
                      { value: 'wireframe', label: 'Wireframe', icon: Grid3x3, disabled: false },
                      { value: 'wireframe-only', label: 'Wireframe Only', icon: Square, disabled: !debugWireframe },
                      { value: 'vertex', label: 'Vertex Labels', icon: Circle, disabled: false },
                      { value: 'face', label: 'Face Labels', icon: Triangle, disabled: !hasIndexedFaces },
                      { value: 'orphans', label: 'Orphans', icon: Focus, disabled: false },
                      { value: 'degenerates', label: 'Degenerates', icon: TriangleAlert, disabled: false }
                    ].map((option) => {
                      const Icon = option.icon;
                      const item = (
                        <ToggleGroupItem
                          key={option.value}
                          value={option.value}
                          size="sm"
                          variant="outline"
                          aria-label={`Debug ${option.label}`}
                          disabled={option.disabled}
                          className={`rounded-none ${
                            optionsPanelOpen
                              ? 'first:rounded-l-md last:rounded-r-md border-l-0 first:border-l justify-start data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary data-[state=off]:bg-background data-[state=off]:text-foreground'
                              : `first:rounded-t-md last:rounded-b-md border-t-0 first:border-t border-l border-r h-8 w-8 p-0 justify-center ${
                                  debugGroupValue.includes(option.value)
                                    ? 'bg-blue-600 text-white ring-2 ring-blue-500 border-blue-500 relative z-10 hover:bg-blue-600 hover:text-white'
                                    : 'bg-background text-foreground hover:bg-background hover:text-foreground'
                                }`
                          }`}
                        >
                          {optionsPanelOpen ? <span>{option.label}</span> : <Icon className="h-4 w-4" />}
                        </ToggleGroupItem>
                      );

                      if (optionsPanelOpen) {
                        return item;
                      }
                      return (
                        <Tooltip key={option.value}>
                          <TooltipTrigger asChild>{item}</TooltipTrigger>
                          <TooltipContent side="left">{`Debug: ${option.label}`}</TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </ToggleGroup>

                  {optionsPanelOpen ? (
                    <div className="pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full justify-center"
                        onClick={clearDebugSettings}
                        disabled={debugGroupValue.length === 0}
                      >
                        Clear Debug
                      </Button>
                    </div>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label="Clear Debug"
                          className="h-8 w-8 p-0"
                          onClick={clearDebugSettings}
                          disabled={debugGroupValue.length === 0}
                        >
                          <CircleOff className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="left">Clear Debug</TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
            </ScrollArea>
          </SidebarContent>
        </Sidebar>
      </div>
      </SidebarProvider>
    </div>
  );
}
