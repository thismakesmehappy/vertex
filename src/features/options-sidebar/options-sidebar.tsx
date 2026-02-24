import { useMemo, type CSSProperties } from 'react';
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
  TriangleAlert
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarSeparator,
  SidebarTrigger
} from '../../components/ui/sidebar';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
import { ScrollArea } from '../../components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip';

type ProjectionMode = 'perspective' | 'orthographic';
type CullingMode = 'none' | 'back' | 'front';
type HandednessMode = 'right-handed' | 'left-handed';
type WindingMode = 'CCW' | 'CW';
type ShadingMode = 'unlit' | 'flat' | 'smooth';
type ColorMode = 'solid' | 'per-vertex' | 'normals';

type IconOption<TValue extends string> = {
  value: TValue;
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
};

type SolidColorPreset = {
  id: string;
  label: string;
  color: string;
};

type SolidColorControlsProps = {
  optionsPanelOpen: boolean;
  solidColorPresets: readonly SolidColorPreset[];
  solidColorPreset: string;
  solidColor: string;
  solidColorInputRef: { current: HTMLInputElement | null };
  onSolidColorPresetChange: (id: string) => void;
  onSolidColorChange: (value: string) => void;
};

type DebugControlsProps = {
  optionsPanelOpen: boolean;
  debugWireframe: boolean;
  debugWireframeOnly: boolean;
  debugShowVertexIndices: boolean;
  debugShowFaceIndices: boolean;
  debugHighlightOrphans: boolean;
  debugHighlightDegenerates: boolean;
  hasIndexedFaces: boolean;
  onDebugWireframeChange: (value: boolean) => void;
  onDebugWireframeOnlyChange: (value: boolean) => void;
  onDebugShowVertexIndicesChange: (value: boolean) => void;
  onDebugShowFaceIndicesChange: (value: boolean) => void;
  onDebugHighlightOrphansChange: (value: boolean) => void;
  onDebugHighlightDegeneratesChange: (value: boolean) => void;
  onClearDebug: () => void;
};

type OptionsSidebarProps = {
  optionsPanelOpen: boolean;
  projection: ProjectionMode;
  onProjectionChange: (value: ProjectionMode) => void;
  shading: ShadingMode;
  onShadingChange: (value: ShadingMode) => void;
  culling: CullingMode;
  onCullingChange: (value: CullingMode) => void;
  handedness: HandednessMode;
  onHandednessChange: (value: HandednessMode) => void;
  winding: WindingMode;
  onWindingChange: (value: WindingMode) => void;
  colorMode: ColorMode;
  onColorModeChange: (value: ColorMode) => void;
  hasVertexColor: boolean;
  hasNormals: boolean;
  solidColorPresets: readonly SolidColorPreset[];
  solidColorPreset: string;
  solidColor: string;
  solidColorInputRef: { current: HTMLInputElement | null };
  onSolidColorPresetChange: (id: string) => void;
  onSolidColorChange: (value: string) => void;
  debugWireframe: boolean;
  debugWireframeOnly: boolean;
  debugShowVertexIndices: boolean;
  debugShowFaceIndices: boolean;
  debugHighlightOrphans: boolean;
  debugHighlightDegenerates: boolean;
  hasIndexedFaces: boolean;
  onDebugWireframeChange: (value: boolean) => void;
  onDebugWireframeOnlyChange: (value: boolean) => void;
  onDebugShowVertexIndicesChange: (value: boolean) => void;
  onDebugShowFaceIndicesChange: (value: boolean) => void;
  onDebugHighlightOrphansChange: (value: boolean) => void;
  onDebugHighlightDegeneratesChange: (value: boolean) => void;
  onClearDebug: () => void;
};

function SolidColorControls({
  optionsPanelOpen,
  solidColorPresets,
  solidColorPreset,
  solidColor,
  solidColorInputRef,
  onSolidColorPresetChange,
  onSolidColorChange
}: SolidColorControlsProps): JSX.Element {
  return (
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
            onSolidColorPresetChange(value);
          }}
          className={optionsPanelOpen ? 'justify-start gap-0 flex-nowrap' : 'flex-col items-center gap-0'}
        >
          {solidColorPresets.map((preset) => {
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
          onChange={(event) => onSolidColorChange(event.target.value)}
          className="sr-only"
        />
      </div>
    </div>
  );
}

function DebugControls({
  optionsPanelOpen,
  debugWireframe,
  debugWireframeOnly,
  debugShowVertexIndices,
  debugShowFaceIndices,
  debugHighlightOrphans,
  debugHighlightDegenerates,
  hasIndexedFaces,
  onDebugWireframeChange,
  onDebugWireframeOnlyChange,
  onDebugShowVertexIndicesChange,
  onDebugShowFaceIndicesChange,
  onDebugHighlightOrphansChange,
  onDebugHighlightDegeneratesChange,
  onClearDebug
}: DebugControlsProps): JSX.Element {
  const debugGroupValue = [
    debugWireframe ? 'wireframe' : '',
    debugWireframeOnly ? 'wireframe-only' : '',
    debugShowVertexIndices ? 'vertex' : '',
    debugShowFaceIndices ? 'face' : '',
    debugHighlightOrphans ? 'orphans' : '',
    debugHighlightDegenerates ? 'degenerates' : ''
  ].filter((value) => value.length > 0);

  return (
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
          onDebugWireframeChange(nextWireframe);
          onDebugWireframeOnlyChange(nextWireframe && next.has('wireframe-only'));
          onDebugShowVertexIndicesChange(next.has('vertex'));
          onDebugShowFaceIndicesChange(next.has('face') && hasIndexedFaces);
          onDebugHighlightOrphansChange(next.has('orphans'));
          onDebugHighlightDegeneratesChange(next.has('degenerates'));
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
            onClick={onClearDebug}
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
              onClick={onClearDebug}
              disabled={debugGroupValue.length === 0}
            >
              <CircleOff className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Clear Debug</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

export function OptionsSidebar({
  optionsPanelOpen,
  projection,
  onProjectionChange,
  shading,
  onShadingChange,
  culling,
  onCullingChange,
  handedness,
  onHandednessChange,
  winding,
  onWindingChange,
  colorMode,
  onColorModeChange,
  hasVertexColor,
  hasNormals,
  solidColorPresets,
  solidColorPreset,
  solidColor,
  solidColorInputRef,
  onSolidColorPresetChange,
  onSolidColorChange,
  debugWireframe,
  debugWireframeOnly,
  debugShowVertexIndices,
  debugShowFaceIndices,
  debugHighlightOrphans,
  debugHighlightDegenerates,
  hasIndexedFaces,
  onDebugWireframeChange,
  onDebugWireframeOnlyChange,
  onDebugShowVertexIndicesChange,
  onDebugShowFaceIndicesChange,
  onDebugHighlightOrphansChange,
  onDebugHighlightDegeneratesChange,
  onClearDebug
}: OptionsSidebarProps): JSX.Element {
  const projectionOptions: IconOption<ProjectionMode>[] = useMemo(
    () => [
      { value: 'perspective', label: 'Perspective', icon: Eye },
      { value: 'orthographic', label: 'Orthographic', icon: Square }
    ],
    []
  );
  const shadingOptions: IconOption<ShadingMode>[] = useMemo(
    () => [
      { value: 'unlit', label: 'Unlit', icon: Sun },
      { value: 'flat', label: 'Flat', icon: Square },
      { value: 'smooth', label: 'Smooth', icon: Circle }
    ],
    []
  );
  const cullingOptions: IconOption<CullingMode>[] = useMemo(
    () => [
      { value: 'none', label: 'None', icon: CircleOff },
      { value: 'back', label: 'Back', icon: Shield },
      { value: 'front', label: 'Front', icon: ShieldOff }
    ],
    []
  );
  const handednessOptions: IconOption<HandednessMode>[] = useMemo(
    () => [
      { value: 'right-handed', label: 'Right', icon: ArrowRight },
      { value: 'left-handed', label: 'Left', icon: ArrowLeft }
    ],
    []
  );
  const windingOptions: IconOption<WindingMode>[] = useMemo(
    () => [
      { value: 'CCW', label: 'CCW', icon: RotateCcw },
      { value: 'CW', label: 'CW', icon: RotateCw }
    ],
    []
  );
  const colorModeOptions: IconOption<ColorMode>[] = useMemo(
    () => [
      { value: 'per-vertex', label: 'Vertex', icon: Palette, disabled: !hasVertexColor },
      { value: 'normals', label: 'Normal', icon: Scan, disabled: !hasNormals },
      { value: 'solid', label: 'Solid', icon: Droplets }
    ],
    [hasNormals, hasVertexColor]
  );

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
          style={{ gridTemplateColumns: `repeat(${config.options.length}, minmax(0, 1fr))` } as CSSProperties}
        >
          {config.options.map((option) => renderToggleItem(config.groupLabel, option, config.value === option.value))}
        </ToggleGroup>
      </div>
    );
  }

  return (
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
              onValueChange: onProjectionChange,
              options: projectionOptions
            })}

            {renderOptionSection({
              groupLabel: 'Shading',
              groupIcon: Sun,
              value: shading,
              onValueChange: onShadingChange,
              options: shadingOptions
            })}

            {renderOptionSection({
              groupLabel: 'Culling',
              groupIcon: Shield,
              value: culling,
              onValueChange: onCullingChange,
              options: cullingOptions
            })}

            {renderOptionSection({
              groupLabel: 'Handedness',
              groupIcon: ArrowLeftRight,
              value: handedness,
              onValueChange: onHandednessChange,
              options: handednessOptions
            })}

            {renderOptionSection({
              groupLabel: 'Winding',
              groupIcon: RotateCcw,
              value: winding,
              onValueChange: onWindingChange,
              options: windingOptions
            })}

            {renderOptionSection({
              groupLabel: 'Color Mode',
              groupIcon: Palette,
              value: colorMode,
              onValueChange: onColorModeChange,
              options: colorModeOptions
            })}

            {colorMode === 'solid' ? (
              <SolidColorControls
                optionsPanelOpen={optionsPanelOpen}
                solidColorPresets={solidColorPresets}
                solidColorPreset={solidColorPreset}
                solidColor={solidColor}
                solidColorInputRef={solidColorInputRef}
                onSolidColorPresetChange={onSolidColorPresetChange}
                onSolidColorChange={onSolidColorChange}
              />
            ) : null}

            <SidebarSeparator />

            <DebugControls
              optionsPanelOpen={optionsPanelOpen}
              debugWireframe={debugWireframe}
              debugWireframeOnly={debugWireframeOnly}
              debugShowVertexIndices={debugShowVertexIndices}
              debugShowFaceIndices={debugShowFaceIndices}
              debugHighlightOrphans={debugHighlightOrphans}
              debugHighlightDegenerates={debugHighlightDegenerates}
              hasIndexedFaces={hasIndexedFaces}
              onDebugWireframeChange={onDebugWireframeChange}
              onDebugWireframeOnlyChange={onDebugWireframeOnlyChange}
              onDebugShowVertexIndicesChange={onDebugShowVertexIndicesChange}
              onDebugShowFaceIndicesChange={onDebugShowFaceIndicesChange}
              onDebugHighlightOrphansChange={onDebugHighlightOrphansChange}
              onDebugHighlightDegeneratesChange={onDebugHighlightDegeneratesChange}
              onClearDebug={onClearDebug}
            />
          </div>
        </ScrollArea>
      </SidebarContent>
    </Sidebar>
  );
}
