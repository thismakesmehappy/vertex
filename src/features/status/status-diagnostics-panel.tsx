import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { ScrollArea } from '../../components/ui/scroll-area';
import { Separator } from '../../components/ui/separator';
import type { Diagnostic } from '../../core/mesh/types';

type StatusDiagnosticsPanelProps = {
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
  onDiagnosticPick?: (diagnostic: Diagnostic) => void;
};

export function StatusDiagnosticsPanel({
  open,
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
  diagnostics,
  onDiagnosticPick
}: StatusDiagnosticsPanelProps): JSX.Element | null {
  if (!open) {
    return null;
  }

  return (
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
            <Badge variant="outline">Source: {sourceLabel}</Badge>
            <Badge
              variant="outline"
              className={hasUnsavedTargets ? 'border-blue-500 bg-blue-50 text-blue-700' : 'text-muted-foreground'}
            >
              Unsaved: {unsavedSummary}
            </Badge>
            {isReadingFile ? <Badge variant="outline">Reading: {fileLoadProgress}%</Badge> : null}
            {isParsing ? (
              <Badge variant="outline">
                Parsing: {parseProgress}% ({parseProgressStageLabel})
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
                <li key={`${diag.code}-${diag.line}-${index}`}>
                  <button
                    type="button"
                    className="w-full rounded border border-border p-2 text-left transition-colors hover:bg-muted/50"
                    onClick={() => onDiagnosticPick?.(diag)}
                    title={onDiagnosticPick ? 'Jump to source line' : undefined}
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <Badge variant={diag.severity === 'error' ? 'destructive' : 'outline'}>{diag.severity}</Badge>
                      <Badge variant="secondary">{diag.code}</Badge>
                      <span>line {diag.line}</span>
                    </div>
                    <p>{diag.message}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
