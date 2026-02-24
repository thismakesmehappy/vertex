import { Html } from '@react-three/drei';
import { useMemo } from 'react';
import { Color, Object3D } from 'three';
import { VIEWPORT_STYLE } from '../viewportStyle';

const HTML_OVERLAY_Z_INDEX_RANGE: [number, number] = [10, 0];

export function AxisTicks({
  extent,
  divisions = 10
}: {
  extent: number;
  divisions?: number;
}): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [];
    const colorValues: number[] = [];
    const highlightedTicks = VIEWPORT_STYLE.axes.ticks.highlightValues;
    const steps = Math.max(2, divisions);
    const step = extent / steps;
    const tickHalf = Math.max(VIEWPORT_STYLE.axes.ticks.halfSizeMin, extent * VIEWPORT_STYLE.axes.ticks.halfSizeScale);
    const tickHalfHighlighted = Math.max(
      VIEWPORT_STYLE.axes.ticks.highlightHalfSizeMin,
      extent * VIEWPORT_STYLE.axes.ticks.highlightHalfSizeScale
    );

    function pushLine(
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      color: [number, number, number]
    ): void {
      positionValues.push(ax, ay, az, bx, by, bz);
      colorValues.push(color[0], color[1], color[2], color[0], color[1], color[2]);
    }

    for (let i = -steps; i <= steps; i += 1) {
      if (i === 0) {
        continue;
      }

      const tick = i * step;
      pushLine(tick, -tickHalf, 0, tick, tickHalf, 0, VIEWPORT_STYLE.axes.x.tickColor);
      pushLine(-tickHalf, tick, 0, tickHalf, tick, 0, VIEWPORT_STYLE.axes.y.tickColor);
      pushLine(0, -tickHalf, tick, 0, tickHalf, tick, VIEWPORT_STYLE.axes.z.tickColor);
    }

    for (const tick of highlightedTicks) {
      if (Math.abs(tick) > extent) {
        continue;
      }
      pushLine(tick, -tickHalfHighlighted, 0, tick, tickHalfHighlighted, 0, VIEWPORT_STYLE.axes.x.tickHighlightColor);
      pushLine(-tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, 0, VIEWPORT_STYLE.axes.y.tickHighlightColor);
      pushLine(0, -tickHalfHighlighted, tick, 0, tickHalfHighlighted, tick, VIEWPORT_STYLE.axes.z.tickHighlightColor);
    }

    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [divisions, extent]);

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial linewidth={VIEWPORT_STYLE.axes.ticks.lineWidth} vertexColors toneMapped={false} />
    </lineSegments>
  );
}

export function AxisLines({ extent }: { extent: number }): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [
      -extent,
      0,
      0,
      extent,
      0,
      0,
      0,
      -extent,
      0,
      0,
      extent,
      0,
      0,
      0,
      -extent,
      0,
      0,
      extent
    ];
    const colorValues: number[] = [
      ...VIEWPORT_STYLE.axes.x.lineColor,
      ...VIEWPORT_STYLE.axes.x.lineColor,
      ...VIEWPORT_STYLE.axes.y.lineColor,
      ...VIEWPORT_STYLE.axes.y.lineColor,
      ...VIEWPORT_STYLE.axes.z.lineColor,
      ...VIEWPORT_STYLE.axes.z.lineColor
    ];
    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [extent]);

  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial linewidth={VIEWPORT_STYLE.axes.lineWidth} vertexColors toneMapped={false} />
    </lineSegments>
  );
}

function AxisLabelTag({
  text,
  color,
  position,
  occludeTargets,
  styleRev
}: {
  text: string;
  color: string;
  position: [number, number, number];
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
}): JSX.Element {
  const style = VIEWPORT_STYLE.axes.labels;

  return (
    <Html
      key={`${text}-${styleRev}`}
      position={position}
      center
      transform={false}
      zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
      occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
    >
      <div
        style={{
          color,
          background: style.backgroundColor,
          border: `${style.borderWidthPx}px solid ${style.borderColor}`,
          borderRadius: `${style.borderRadiusPx}px`,
          padding: `${style.paddingYPx}px ${style.paddingXPx}px`,
          fontFamily: style.fontFamily,
          fontWeight: style.fontWeight,
          fontSize: `${style.fontSizePx}px`,
          lineHeight: 1,
          transform: `translateY(${style.textYOffsetPx}px)`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          userSelect: 'none'
        }}
      >
        {text}
      </div>
    </Html>
  );
}

export function AxisDirectionLabels({
  extent,
  occludeTargets,
  styleRev
}: {
  extent: number;
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
}): JSX.Element {
  const axisEnd = extent + Math.max(VIEWPORT_STYLE.axes.labels.axisEndOffsetMin, extent * VIEWPORT_STYLE.axes.labels.axisEndOffsetScale);

  return (
    <>
      <AxisLabelTag text="+X" color={VIEWPORT_STYLE.axes.x.labelColor} position={[axisEnd, 0, 0]} occludeTargets={occludeTargets} styleRev={styleRev} />
      <AxisLabelTag text="-X" color={VIEWPORT_STYLE.axes.x.labelColor} position={[-axisEnd, 0, 0]} occludeTargets={occludeTargets} styleRev={styleRev} />
      <AxisLabelTag text="+Y" color={VIEWPORT_STYLE.axes.y.labelColor} position={[0, axisEnd, 0]} occludeTargets={occludeTargets} styleRev={styleRev} />
      <AxisLabelTag text="-Y" color={VIEWPORT_STYLE.axes.y.labelColor} position={[0, -axisEnd, 0]} occludeTargets={occludeTargets} styleRev={styleRev} />
      <AxisLabelTag text="+Z" color={VIEWPORT_STYLE.axes.z.labelColor} position={[0, 0, axisEnd]} occludeTargets={occludeTargets} styleRev={styleRev} />
      <AxisLabelTag text="-Z" color={VIEWPORT_STYLE.axes.z.labelColor} position={[0, 0, -axisEnd]} occludeTargets={occludeTargets} styleRev={styleRev} />
    </>
  );
}

export function PlaneGrid({
  size,
  divisions,
  majorColor,
  minorColor,
  opacity,
  lineWidth,
  rotation,
  position,
  skipOriginMajorLine
}: {
  size: number;
  divisions: number;
  majorColor: string;
  minorColor: string;
  opacity: number;
  lineWidth: number;
  rotation: [number, number, number];
  position: [number, number, number];
  skipOriginMajorLine: boolean;
}): JSX.Element {
  const { positions, colors } = useMemo(() => {
    const positionValues: number[] = [];
    const colorValues: number[] = [];

    const safeDivisions = Math.max(1, divisions);
    const half = size * 0.5;
    const step = size / safeDivisions;
    const major = new Color(majorColor);
    const minor = new Color(minorColor);
    const originTolerance = step * 0.25;

    function pushLine(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: Color): void {
      positionValues.push(ax, ay, az, bx, by, bz);
      colorValues.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }

    for (let i = 0; i <= safeDivisions; i += 1) {
      const coord = -half + i * step;
      const isOrigin = Math.abs(coord) <= originTolerance;
      if (skipOriginMajorLine && isOrigin) {
        continue;
      }
      const color = isOrigin ? major : minor;
      pushLine(-half, 0, coord, half, 0, coord, color);
      pushLine(coord, 0, -half, coord, 0, half, color);
    }

    return {
      positions: new Float32Array(positionValues),
      colors: new Float32Array(colorValues)
    };
  }, [divisions, majorColor, minorColor, size, skipOriginMajorLine]);

  return (
    <lineSegments position={position} rotation={rotation}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <lineBasicMaterial linewidth={lineWidth} opacity={opacity} transparent={opacity < 1} vertexColors toneMapped={false} />
    </lineSegments>
  );
}
