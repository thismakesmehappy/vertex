import { useEffect, useMemo, useRef } from 'react';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { cn } from '@/lib/utils';
import { Textarea } from './ui/textarea';

type SourceLineJumpRequest = {
  line: number;
  token: number;
};

type SourceCodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  ariaLabel?: string;
  jumpToLineRequest?: SourceLineJumpRequest | null;
  onCursorLineChange?: (line: number | null) => void;
};

const setHighlightedLineEffect = StateEffect.define<number | null>();

const highlightedLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(value, transaction) {
    let next = value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setHighlightedLineEffect)) {
        continue;
      }
      if (effect.value === null) {
        return Decoration.none;
      }
      const maxLine = transaction.state.doc.lines;
      const lineNumber = Math.max(1, Math.min(effect.value, maxLine));
      const line = transaction.state.doc.line(lineNumber);
      next = Decoration.set([Decoration.line({ class: 'cm-source-picked-line' }).range(line.from)]);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field)
});

const editorTheme = EditorView.theme({
  '&': {
    height: '18rem',
    fontSize: '0.75rem',
    lineHeight: '1.25rem',
    color: 'hsl(var(--foreground))'
  },
  '.cm-editor': {
    height: '100%',
    backgroundColor: 'transparent'
  },
  '.cm-focused': {
    outline: 'none'
  },
  '.cm-scroller': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    lineHeight: '1.25rem'
  },
  '.cm-content': {
    padding: '0.5rem 0',
    caretColor: 'hsl(var(--foreground))'
  },
  '.cm-line': {
    padding: '0.1rem 0.75rem 0.1rem 1.35rem',
    textIndent: '-0.6rem',
    boxShadow: 'inset 0 -1px 0 hsl(var(--border) / 1)'
  },
  '.cm-gutters': {
    backgroundColor: 'hsl(var(--muted) / 0.35)',
    color: 'hsl(var(--muted-foreground))',
    borderRight: '1px solid hsl(var(--border))'
  },
  '.cm-gutterElement': {
    padding: '0 0.5rem 0 0.75rem'
  },
  '.cm-activeLine': {
    backgroundColor: 'hsl(var(--primary) / 0.1)'
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'hsl(var(--primary) / 0.2)',
    color: 'hsl(var(--foreground))'
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'hsl(var(--secondary) / 1) !important'
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'hsl(var(--foreground))'
  },
  '.cm-source-picked-line': {
    backgroundColor: 'hsl(var(--accent) / 0.28)'
  }
});

const baseExtensions = [basicSetup, highlightedLineField, EditorView.lineWrapping, editorTheme];

export function SourceCodeEditor({
  value,
  onChange,
  className,
  ariaLabel = 'Editor',
  jumpToLineRequest,
  onCursorLineChange
}: SourceCodeEditorProps): JSX.Element {
  const shouldUsePlainTextarea =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const clearHighlightTimerRef = useRef<number | null>(null);
  const applyingExternalChangeRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onCursorLineChangeRef = useRef(onCursorLineChange);
  const initialValueRef = useRef(value);
  onChangeRef.current = onChange;
  onCursorLineChangeRef.current = onCursorLineChange;

  const contentAttributes = useMemo(
    () =>
      EditorView.contentAttributes.of({
        'aria-label': ariaLabel,
        spellcheck: 'false'
      }),
    [ariaLabel]
  );

  useEffect(() => {
    if (shouldUsePlainTextarea) {
      return;
    }
    if (!hostRef.current) {
      return;
    }

    const updateListener = EditorView.updateListener.of((update) => {
      if (!update.docChanged || applyingExternalChangeRef.current) {
        if (!update.selectionSet) {
          return;
        }
      } else {
        onChangeRef.current(update.state.doc.toString());
      }

      const selectionLine = update.state.doc.lineAt(update.state.selection.main.head).number;
      onCursorLineChangeRef.current?.(selectionLine);
    });

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [...baseExtensions, contentAttributes, updateListener]
    });

    const view = new EditorView({
      state,
      parent: hostRef.current
    });

    viewRef.current = view;

    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, [contentAttributes, shouldUsePlainTextarea]);

  useEffect(() => {
    return () => {
      if (clearHighlightTimerRef.current !== null) {
        window.clearTimeout(clearHighlightTimerRef.current);
        clearHighlightTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!shouldUsePlainTextarea) {
      return;
    }
    const textarea = textareaRef.current;
    if (!textarea || !jumpToLineRequest) {
      return;
    }

    const lines = textarea.value.split('\n');
    const lineNumber = Math.max(1, Math.min(jumpToLineRequest.line, Math.max(1, lines.length)));
    let cursor = 0;
    for (let lineIndex = 0; lineIndex < lineNumber - 1; lineIndex += 1) {
      cursor += lines[lineIndex]?.length ?? 0;
      cursor += 1;
    }
    textarea.focus();
    textarea.setSelectionRange(cursor, cursor);
    onCursorLineChangeRef.current?.(lineNumber);
  }, [jumpToLineRequest, shouldUsePlainTextarea]);

  useEffect(() => {
    if (shouldUsePlainTextarea) {
      return;
    }
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const current = view.state.doc.toString();
    if (current === value) {
      return;
    }
    applyingExternalChangeRef.current = true;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value }
    });
    applyingExternalChangeRef.current = false;
  }, [shouldUsePlainTextarea, value]);

  useEffect(() => {
    if (shouldUsePlainTextarea) {
      return;
    }
    const view = viewRef.current;
    if (!view || !jumpToLineRequest) {
      return;
    }

    const maxLine = view.state.doc.lines;
    if (maxLine < 1) {
      return;
    }

    const lineNumber = Math.max(1, Math.min(jumpToLineRequest.line, maxLine));
    const line = view.state.doc.line(lineNumber);

    view.dispatch({
      selection: { anchor: line.from },
      effects: [
        setHighlightedLineEffect.of(lineNumber),
        EditorView.scrollIntoView(line.from, { y: 'center' })
      ]
    });
    view.focus();

    if (clearHighlightTimerRef.current !== null) {
      window.clearTimeout(clearHighlightTimerRef.current);
    }
    clearHighlightTimerRef.current = window.setTimeout(() => {
      const activeView = viewRef.current;
      if (!activeView) {
        return;
      }
      activeView.dispatch({
        effects: [setHighlightedLineEffect.of(null)]
      });
    }, 1800);
  }, [jumpToLineRequest, shouldUsePlainTextarea]);

  if (shouldUsePlainTextarea) {
    return (
      <Textarea
        ref={textareaRef}
        aria-label={ariaLabel}
        className={cn('h-72 resize-none font-mono text-xs leading-5', className)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onClick={(event) => {
          const textarea = event.currentTarget;
          const cursor = textarea.selectionStart ?? 0;
          const line = textarea.value.slice(0, cursor).split('\n').length;
          onCursorLineChangeRef.current?.(line);
        }}
        onKeyUp={(event) => {
          const textarea = event.currentTarget;
          const cursor = textarea.selectionStart ?? 0;
          const line = textarea.value.slice(0, cursor).split('\n').length;
          onCursorLineChangeRef.current?.(line);
        }}
      />
    );
  }

  return (
    <div
      className={cn(
        'h-72 overflow-hidden rounded-md border border-input bg-background text-xs shadow-sm ring-offset-background transition-[box-shadow,border-color] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
        className
      )}
    >
      <div ref={hostRef} className="h-full w-full" />
    </div>
  );
}
