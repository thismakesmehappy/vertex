export type PersistedDebugSettings = {
  wireframe?: boolean;
  wireframeOnly?: boolean;
  vertexLabels?: boolean;
  faceLabels?: boolean;
  orphans?: boolean;
  degenerates?: boolean;
};

const REMEMBER_UI_STORAGE_KEY = 'vertex:remember-ui';
const LEFT_PANEL_WIDTH_STORAGE_KEY = 'vertex:left-panel-width';
const DEBUG_SETTINGS_STORAGE_KEY = 'vertex:debug-settings';

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
}

export function canUseUiPersistence(): boolean {
  return typeof window !== 'undefined' && !isJsdomEnvironment();
}

export function readStoredLeftPanelWidth(): number | null {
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

export function writeStoredLeftPanelWidth(width: number): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(LEFT_PANEL_WIDTH_STORAGE_KEY, String(Math.round(width)));
  } catch {
    // ignore storage failures
  }
}

export function readStoredDebugSettings(): PersistedDebugSettings | null {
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

export function writeStoredDebugSettings(settings: PersistedDebugSettings): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(DEBUG_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage failures
  }
}

export function readStoredRememberUiPreference(): boolean {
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

export function writeStoredRememberUiPreference(enabled: boolean): void {
  if (!canUseUiPersistence()) {
    return;
  }
  try {
    window.localStorage.setItem(REMEMBER_UI_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage failures
  }
}

export function clearStoredUiPreferences(): void {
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
