import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Circle,
  CircleOff,
  Droplets,
  Eye,
  Palette,
  RotateCcw,
  RotateCw,
  Scan,
  Shield,
  ShieldOff,
  Square,
  Sun
} from 'lucide-react';
import type {
  ColorMode,
  CullingMode,
  HandednessMode,
  ProjectionMode,
  ShadingMode,
  WindingMode
} from '../viewer-types';

export type IconOption<TValue extends string> = {
  value: TValue;
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
};

export const PROJECTION_OPTIONS: readonly IconOption<ProjectionMode>[] = [
  { value: 'perspective', label: 'Perspective', icon: Eye },
  { value: 'orthographic', label: 'Orthographic', icon: Square }
];

export const SHADING_OPTIONS: readonly IconOption<ShadingMode>[] = [
  { value: 'unlit', label: 'Unlit', icon: Sun },
  { value: 'flat', label: 'Flat', icon: Square },
  { value: 'smooth', label: 'Smooth', icon: Circle }
];

export const CULLING_OPTIONS: readonly IconOption<CullingMode>[] = [
  { value: 'none', label: 'None', icon: CircleOff },
  { value: 'back', label: 'Back', icon: Shield },
  { value: 'front', label: 'Front', icon: ShieldOff }
];

export const HANDEDNESS_OPTIONS: readonly IconOption<HandednessMode>[] = [
  { value: 'right-handed', label: 'Right', icon: ArrowRight },
  { value: 'left-handed', label: 'Left', icon: ArrowLeft }
];

export const WINDING_OPTIONS: readonly IconOption<WindingMode>[] = [
  { value: 'CCW', label: 'CCW', icon: RotateCcw },
  { value: 'CW', label: 'CW', icon: RotateCw }
];

export function getColorModeOptions(hasVertexColor: boolean, hasNormals: boolean): readonly IconOption<ColorMode>[] {
  return [
    { value: 'per-vertex', label: 'Vertex', icon: Palette, disabled: !hasVertexColor },
    { value: 'normals', label: 'Normal', icon: Scan, disabled: !hasNormals },
    { value: 'solid', label: 'Solid', icon: Droplets }
  ];
}

export const HANDEDNESS_GROUP_ICON = ArrowLeftRight;
