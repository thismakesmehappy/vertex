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
import { exportObj } from './core/exporters/obj';
import type { ParseResult } from './core/mesh/types';
import { parseMesh } from './core/parser/parseMesh';
import { MeshViewport } from './viewer/MeshViewport';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';

export function App(): JSX.Element {
  const [sourceText, setSourceText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('No file selected');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [statusNote, setStatusNote] = useState<string>('Select a mesh file to begin');

  const [projection, setProjection] = useState<ProjectionMode>('perspective');
  const [culling, setCulling] = useState<CullingMode>('back');
  const [handedness, setHandedness] = useState<HandednessMode>('right-handed');
  const [winding, setWinding] = useState<WindingMode>('CCW');
  const [shading, setShading] = useState<ShadingMode>('flat');
  const [width, setWidth] = useState<number>(560);
  const [height, setHeight] = useState<number>(560);

  const diagnostics = result?.diagnostics ?? [];
  const errorCount = useMemo(() => diagnostics.filter((item) => item.severity === 'error').length, [diagnostics]);
  const warningCount = diagnostics.length - errorCount;
  const statusIsError = statusNote.toLowerCase().includes('failed') || errorCount > 0;

  function applyParse(source: string, action: 'load' | 'reload'): void {
    const parsed = parseMesh(source);
    setSourceText(source);
    setResult(parsed);

    if (parsed.diagnostics.some((item) => item.severity === 'error')) {
      setStatusNote(action === 'load' ? 'Loaded with errors' : 'Reload completed with errors');
      return;
    }

    setStatusNote(action === 'load' ? 'Mesh loaded successfully' : 'Reload completed successfully');
  }

  function readFileAsText(file: File): Promise<string> {
    if (typeof file.text === 'function') {
      return file.text();
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsText(file);
    });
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
      setResult(null);
      setStatusNote('Reload failed. No file selected. Mesh cleared.');
      return;
    }

    try {
      const latestText = await readFileAsText(selectedFile);
      applyParse(latestText, 'reload');
    } catch {
      setResult(null);
      setStatusNote('Reload failed. Mesh cleared.');
    }
  }

  function handleCopyObj(): void {
    if (!result || !navigator.clipboard) {
      return;
    }

    const text = exportObj(result.mesh);
    navigator.clipboard.writeText(text).then(
      () => setStatusNote('OBJ copied to clipboard'),
      () => setStatusNote('Failed to copy OBJ')
    );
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
            <Button variant="outline" onClick={handleCopyObj} disabled={!result}>
              Copy OBJ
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
        <MeshViewport mesh={result?.mesh ?? null} diagnostics={diagnostics} width={width} height={height} />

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
