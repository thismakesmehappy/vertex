import { Suspense, lazy, type ChangeEvent, type RefObject } from 'react';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { NativeSelect, NativeSelectOption } from '../../components/ui/native-select';
import { ScrollArea } from '../../components/ui/scroll-area';
import { Toggle } from '../../components/ui/toggle';
import type { DebugLineImpact } from '../viewer-types';
const SourceCodeEditor = lazy(async () => {
  const module = await import('../../components/source-code-editor');
  return { default: module.SourceCodeEditor };
});

type SelectOption = {
  value: string;
  label: string;
};

type ExportDirtyMap = Record<string, boolean>;

type SourceWorkspacePanelProps = {
  width: number;
  fallbackFileInputRef: RefObject<HTMLInputElement>;
  isReadingFile: boolean;
  isParsing: boolean;
  onFileInputChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void> | void;
  onOpenSourceFile: () => void;
  supportsFileHandleOpen: boolean;
  onReload: () => Promise<void> | void;
  liveFileHandlePresent: boolean;
  canSaveToSameFile: boolean;
  onSaveToSameFile: () => Promise<void> | void;
  sourceFileDirty: boolean;
  supportsFileHandleSaveAs: boolean;
  onSaveAsNewFile: () => Promise<void> | void;
  isLargeSourceDeferred: boolean;
  selectedFileName: string;
  recentFilesSupported: boolean;
  recentFileOptions: SelectOption[];
  onOpenRecentFile: (recentId: string) => Promise<void> | void;
  inputFormatMode: string;
  parseInputFormatOptions: SelectOption[];
  onInputFormatModeChange: (value: string) => void;
  parseMode: 'manual' | 'auto';
  onParseModeChange: (mode: 'manual' | 'auto') => void;
  onParseEditor: () => void;
  onCancelFileLoad: () => void;
  onCancelParse: () => void;
  exportDirty: ExportDirtyMap;
  exportFormat: string;
  exportIndexMode: string;
  exportFormatOptions: SelectOption[];
  exportTopologyOptions: SelectOption[];
  onExportFormatChange: (value: string) => void;
  onExportIndexModeChange: (value: string) => void;
  onDownloadExport: () => void;
  onCopyExport: () => void;
  canExport: boolean;
  convertTargetFormat: string;
  convertTargetOptions: SelectOption[];
  onConvertTargetFormatChange: (value: string) => void;
  onConvertEditor: () => Promise<void> | void;
  onLoadFullEditor: () => void;
  editorText: string;
  onEditorTextChange: (value: string) => void;
  onEditorCursorLineChange: (line: number | null) => void;
  editorJumpRequest: { line: number; token: number } | null;
  editorSelectionIndicator: { label: string; line: number | null; confidence: 'exact' | 'approximate' | 'unavailable' } | null;
  lineImpact: DebugLineImpact | null;
};

export function SourceWorkspacePanel({
  width,
  fallbackFileInputRef,
  isReadingFile,
  isParsing,
  onFileInputChange,
  onOpenSourceFile,
  supportsFileHandleOpen,
  onReload,
  liveFileHandlePresent,
  canSaveToSameFile,
  onSaveToSameFile,
  sourceFileDirty,
  supportsFileHandleSaveAs,
  onSaveAsNewFile,
  isLargeSourceDeferred,
  selectedFileName,
  recentFilesSupported,
  recentFileOptions,
  onOpenRecentFile,
  inputFormatMode,
  parseInputFormatOptions,
  onInputFormatModeChange,
  parseMode,
  onParseModeChange,
  onParseEditor,
  onCancelFileLoad,
  onCancelParse,
  exportDirty,
  exportFormat,
  exportIndexMode,
  exportFormatOptions,
  exportTopologyOptions,
  onExportFormatChange,
  onExportIndexModeChange,
  onDownloadExport,
  onCopyExport,
  canExport,
  convertTargetFormat,
  convertTargetOptions,
  onConvertTargetFormatChange,
  onConvertEditor,
  onLoadFullEditor,
  editorText,
  onEditorTextChange,
  onEditorCursorLineChange,
  editorJumpRequest,
  editorSelectionIndicator,
  lineImpact
}: SourceWorkspacePanelProps): JSX.Element {
  return (
    <aside className="shrink-0 border-r border-border bg-card" style={{ width }}>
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
                  void onFileInputChange(event);
                }}
              />
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="outline" size="sm" onClick={onOpenSourceFile} disabled={isReadingFile || isParsing}>
                  Open
                </Button>
                {supportsFileHandleOpen ? (
                  <Button variant="outline" size="sm" onClick={() => void onReload()} disabled={!liveFileHandlePresent || isReadingFile}>
                    Reload
                  </Button>
                ) : null}
                {canSaveToSameFile ? (
                  <Button variant="outline" size="sm" onClick={() => void onSaveToSameFile()} disabled={isReadingFile}>
                    Save {sourceFileDirty ? <span className="text-blue-600">●</span> : null}
                  </Button>
                ) : null}
                {supportsFileHandleSaveAs ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void onSaveAsNewFile()}
                    disabled={isLargeSourceDeferred || isReadingFile}
                  >
                    Save As {sourceFileDirty ? <span className="text-blue-600">●</span> : null}
                  </Button>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">Selected: {selectedFileName}</p>
              {recentFilesSupported ? (
                <div className="space-y-1">
                  <Label htmlFor="recent-source-file" className="text-xs">
                    Recent
                  </Label>
                  <NativeSelect
                    id="recent-source-file"
                    aria-label="Recent Files"
                    defaultValue=""
                    disabled={isReadingFile || isParsing || recentFileOptions.length === 0}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      if (!nextId) {
                        return;
                      }
                      void onOpenRecentFile(nextId);
                      event.target.value = '';
                    }}
                    className="w-full"
                    size="sm"
                  >
                    <NativeSelectOption value="">
                      {recentFileOptions.length > 0 ? 'Open recent file...' : 'No recent files'}
                    </NativeSelectOption>
                    {recentFileOptions.map((option) => (
                      <NativeSelectOption key={option.value} value={option.value}>
                        {option.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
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
                    onChange={(event) => onInputFormatModeChange(event.target.value)}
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
                  onPressedChange={(pressed) => onParseModeChange(pressed ? 'auto' : 'manual')}
                >
                  Auto
                </Toggle>
                <Button variant="outline" size="sm" onClick={onParseEditor} disabled={parseMode === 'auto' || isParsing || isReadingFile}>
                  Parse
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {isReadingFile ? (
                  <Button variant="outline" size="sm" onClick={onCancelFileLoad}>
                    Cancel Load
                  </Button>
                ) : null}
                {isParsing ? (
                  <Button variant="outline" size="sm" onClick={onCancelParse}>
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
                    onChange={(event) => onExportFormatChange(event.target.value)}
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
                  onChange={(event) => onExportIndexModeChange(event.target.value)}
                  className="w-full"
                >
                  {exportTopologyOptions.map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button variant="outline" size="sm" onClick={onDownloadExport} disabled={!canExport}>
                  Download
                </Button>
                <Button variant="outline" size="sm" onClick={onCopyExport} disabled={!canExport}>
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
                  onChange={(event) => onConvertTargetFormatChange(event.target.value)}
                  className="w-full"
                >
                  {convertTargetOptions.map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <Button variant="outline" size="sm" onClick={() => void onConvertEditor()} disabled={isReadingFile || isParsing}>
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
              {editorSelectionIndicator ? (
                <p className="text-[11px] text-muted-foreground">
                  Selected: {editorSelectionIndicator.label}
                  {editorSelectionIndicator.line ? ` -> line ${editorSelectionIndicator.line}` : ' -> line unavailable'}
                  {editorSelectionIndicator.confidence === 'approximate' ? ' (approx)' : ''}
                </p>
              ) : null}
              {lineImpact ? (
                <p className="text-[11px] text-muted-foreground">
                  Cursor line {lineImpact.line}: {lineImpact.vertexCount} vertex{lineImpact.vertexCount === 1 ? '' : 'es'} and{' '}
                  {lineImpact.faceCount} face{lineImpact.faceCount === 1 ? '' : 's'} impacted
                </p>
              ) : null}
              {isLargeSourceDeferred ? (
                <Alert>
                  <AlertTitle>Large File Mode</AlertTitle>
                  <AlertDescription className="mt-2 space-y-2 text-xs">
                    <p>Editor text is deferred to keep UI responsive. Parsing/export uses the loaded source text.</p>
                    <Button variant="outline" size="sm" onClick={onLoadFullEditor}>
                      Load Full Editor
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : (
                <Suspense
                  fallback={
                    <textarea
                      aria-label="Editor"
                      className="h-[280px] w-full resize-none rounded-md border border-input bg-background px-3 py-2 font-mono text-xs text-muted-foreground"
                      readOnly
                      value={editorText}
                    />
                  }
                >
                  <SourceCodeEditor
                    ariaLabel="Editor"
                    value={editorText}
                    onChange={onEditorTextChange}
                    onCursorLineChange={onEditorCursorLineChange}
                    jumpToLineRequest={editorJumpRequest}
                  />
                </Suspense>
              )}
            </CardContent>
          </Card>
        </div>
      </ScrollArea>
    </aside>
  );
}
