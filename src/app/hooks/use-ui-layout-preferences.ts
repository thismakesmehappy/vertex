import type { PointerEvent as ReactPointerEvent } from 'react';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  clearStoredUiPreferences,
  readStoredDebugSettings,
  readStoredLeftPanelWidth,
  readStoredRememberUiPreference,
  writeStoredDebugSettings,
  writeStoredLeftPanelWidth,
  writeStoredRememberUiPreference
} from '../ui-preferences';

export type DebugUiFlags = {
  wireframe: boolean;
  wireframeOnly: boolean;
  vertexLabels: boolean;
  faceLabels: boolean;
  orphans: boolean;
  degenerates: boolean;
};

export type DebugUiSetters = {
  setWireframe: (value: boolean) => void;
  setWireframeOnly: (value: boolean) => void;
  setVertexLabels: (value: boolean) => void;
  setFaceLabels: (value: boolean) => void;
  setOrphans: (value: boolean) => void;
  setDegenerates: (value: boolean) => void;
};

export function useLeftPanelResizer({
  defaultWidth,
  clickDragThresholdPx
}: {
  defaultWidth: number;
  clickDragThresholdPx: number;
}): {
  leftPanelWidth: number;
  setLeftPanelWidth: (value: number | ((current: number) => number)) => void;
  isLeftPanelResizing: boolean;
  clampLeftPanelWidth: (width: number) => number;
  getLeftPanelExpandedWidth: () => number;
  handleLeftPanelResizePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
} {
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(() => {
    if (typeof window === 'undefined') {
      return defaultWidth;
    }
    return Math.max(defaultWidth, Math.floor(window.innerWidth * 0.5));
  });
  const [isLeftPanelResizing, setIsLeftPanelResizing] = useState<boolean>(false);

  const getLeftPanelExpandedWidth = useCallback((): number => {
    if (typeof window === 'undefined') {
      return defaultWidth;
    }
    return Math.max(defaultWidth, Math.floor(window.innerWidth * 0.5));
  }, [defaultWidth]);

  const clampLeftPanelWidth = useCallback(
    (width: number): number => {
      const expandedWidth = getLeftPanelExpandedWidth();
      return Math.max(defaultWidth, Math.min(expandedWidth, Math.round(width)));
    },
    [defaultWidth, getLeftPanelExpandedWidth]
  );

  useEffect(() => {
    const handleResize = (): void => {
      setLeftPanelWidth((current) => clampLeftPanelWidth(current));
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [clampLeftPanelWidth]);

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
        if (!didDrag && Math.abs(delta) >= clickDragThresholdPx) {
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
          const isExpanded = Math.abs(current - expandedWidth) <= clickDragThresholdPx;
          return isExpanded ? defaultWidth : expandedWidth;
        });
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp, { once: true });
    },
    [clampLeftPanelWidth, clickDragThresholdPx, defaultWidth, getLeftPanelExpandedWidth, leftPanelWidth]
  );

  return {
    leftPanelWidth,
    setLeftPanelWidth,
    isLeftPanelResizing,
    clampLeftPanelWidth,
    getLeftPanelExpandedWidth,
    handleLeftPanelResizePointerDown
  };
}

export function usePersistedUiLayoutAndDebugPreferences({
  clampLeftPanelWidth,
  leftPanelWidth,
  setLeftPanelWidth,
  debugFlags,
  debugSetters
}: {
  clampLeftPanelWidth: (width: number) => number;
  leftPanelWidth: number;
  setLeftPanelWidth: (value: number | ((current: number) => number)) => void;
  debugFlags: DebugUiFlags;
  debugSetters: DebugUiSetters;
}): {
  rememberUiPreferences: boolean;
  setRememberUiPreferences: (value: boolean) => void;
  uiPrefsHydrated: boolean;
} {
  const [rememberUiPreferences, setRememberUiPreferences] = useState<boolean>(() => readStoredRememberUiPreference());
  const [uiPrefsHydrated, setUiPrefsHydrated] = useState<boolean>(false);
  const {
    setWireframe,
    setWireframeOnly,
    setVertexLabels,
    setFaceLabels,
    setOrphans,
    setDegenerates
  } = debugSetters;
  const { wireframe, wireframeOnly, vertexLabels, faceLabels, orphans, degenerates } = debugFlags;

  useLayoutEffect(() => {
    if (rememberUiPreferences) {
      const storedWidth = readStoredLeftPanelWidth();
      if (storedWidth !== null) {
        setLeftPanelWidth(clampLeftPanelWidth(storedWidth));
      }

      const storedDebug = readStoredDebugSettings();
      if (storedDebug) {
        setWireframe(Boolean(storedDebug.wireframe));
        setWireframeOnly(Boolean(storedDebug.wireframe) && Boolean(storedDebug.wireframeOnly));
        setVertexLabels(Boolean(storedDebug.vertexLabels));
        setFaceLabels(Boolean(storedDebug.faceLabels));
        setOrphans(Boolean(storedDebug.orphans));
        setDegenerates(Boolean(storedDebug.degenerates));
      }
    }

    setUiPrefsHydrated(true);
  }, [
    clampLeftPanelWidth,
    setDegenerates,
    setFaceLabels,
    setOrphans,
    setVertexLabels,
    setWireframe,
    setWireframeOnly,
    rememberUiPreferences,
    setLeftPanelWidth
  ]);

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
    writeStoredLeftPanelWidth(clampLeftPanelWidth(leftPanelWidth));
  }, [clampLeftPanelWidth, leftPanelWidth, rememberUiPreferences, uiPrefsHydrated]);

  useEffect(() => {
    if (!uiPrefsHydrated || !rememberUiPreferences) {
      return;
    }
    writeStoredDebugSettings({ wireframe, wireframeOnly, vertexLabels, faceLabels, orphans, degenerates });
  }, [
    degenerates,
    faceLabels,
    orphans,
    vertexLabels,
    wireframe,
    wireframeOnly,
    rememberUiPreferences,
    uiPrefsHydrated
  ]);

  return {
    rememberUiPreferences,
    setRememberUiPreferences,
    uiPrefsHydrated
  };
}
