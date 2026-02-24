export const ROTATION_X_MIN = -90;
export const ROTATION_X_MAX = 90;
export const CAMERA_RADIUS_MIN = 1;
export const CAMERA_RADIUS_MAX = 4;
export const ZOOM_PERCENT_STEP = 10;
export const KEYBOARD_ROTATION_STEP = 5;

export function wrapRotationY(value: number): number {
  let wrapped = value;
  while (wrapped > 180) {
    wrapped -= 360;
  }
  while (wrapped < -180) {
    wrapped += 360;
  }
  return Number(wrapped.toFixed(3));
}

export function clampRotationX(value: number): number {
  return Math.max(ROTATION_X_MIN, Math.min(ROTATION_X_MAX, value));
}

export function clampCameraRadius(value: number): number {
  return Math.max(CAMERA_RADIUS_MIN, Math.min(CAMERA_RADIUS_MAX, value));
}

export function clampZoomPercent(value: number): number {
  return Math.max((CAMERA_RADIUS_MIN / CAMERA_RADIUS_MAX) * 100, Math.min(100, value));
}

export function radiusToZoomPercent(radius: number): number {
  const safeRadius = clampCameraRadius(radius);
  return clampZoomPercent((CAMERA_RADIUS_MIN / safeRadius) * 100);
}

export function zoomPercentToRadius(percent: number): number {
  const safePercent = clampZoomPercent(percent);
  return clampCameraRadius((CAMERA_RADIUS_MIN * 100) / safePercent);
}

export function formatRotationValue(value: number): string {
  return Number(value.toFixed(3)).toString();
}

export function formatZoomPercentValue(value: number): string {
  return Math.round(value).toString();
}
