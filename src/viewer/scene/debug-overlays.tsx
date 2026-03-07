import { Html } from '@react-three/drei';
import { useEffect, useMemo, useState } from 'react';
import { DoubleSide, Quaternion, Vector3 } from 'three';
import { readPosition, type RenderData } from '../render-data';
import { VIEWPORT_STYLE } from '../viewportStyle';
import type { DebugInspectPick, DebugLineImpact, InspectPickMode, SourceMappingConfidence } from '../../features/viewer-types';
import type { MeshSourceFormat } from '../../core/parser/sourceFormat';

const HTML_OVERLAY_Z_INDEX_RANGE: [number, number] = [10, 0];
const LINE_IMPACT_SAMPLE_LIMIT = 8;
const DOT_SIZE_MULTIPLIER = 3;
const DOT_PIXEL_SIZE = {
  vertex: 2.5 * DOT_SIZE_MULTIPLIER,
  focusedVertex: 3.5 * DOT_SIZE_MULTIPLIER,
  focusedFace: 4 * DOT_SIZE_MULTIPLIER,
  activeFace: 4.5 * DOT_SIZE_MULTIPLIER,
  activeVertex: 4.5 * DOT_SIZE_MULTIPLIER
} as const;

type DebugOverlayEntry = {
  kind: 'vertex' | 'face';
  index: number;
  sourceLine: number | null;
  confidence: SourceMappingConfidence;
  relatedSourceLines: number[];
  position: [number, number, number];
  faceIndexHint: number | null;
};

function sameEntry(a: DebugOverlayEntry | null, b: DebugOverlayEntry | null): boolean {
  if (!a || !b) {
    return false;
  }
  return a.kind === b.kind && a.index === b.index && a.faceIndexHint === b.faceIndexHint;
}

function resolveSourceLine(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function resolveFaceVertices(renderData: RenderData, faceIndex: number): [number, number, number] | null {
  const cursor = faceIndex * 3;
  const a = renderData.triangles[cursor];
  const b = renderData.triangles[cursor + 1];
  const c = renderData.triangles[cursor + 2];
  if (typeof a !== 'number' || typeof b !== 'number' || typeof c !== 'number') {
    return null;
  }
  return [a, b, c];
}

export function resolveMappingConfidence(
  sourceFormat: MeshSourceFormat,
  kind: 'vertex' | 'face',
  sourceLine: number | null,
  hasIndexedFaces: boolean
): SourceMappingConfidence {
  if (!sourceLine) {
    return 'unavailable';
  }
  if (sourceFormat === 'unknown') {
    return 'unavailable';
  }
  if (sourceFormat === 'gltf') {
    return 'approximate';
  }
  if (kind === 'face' && !hasIndexedFaces) {
    return 'approximate';
  }
  return 'exact';
}

function buildVertexEntry(
  renderData: RenderData,
  sourceFormat: MeshSourceFormat,
  vertexIndex: number,
  faceIndexHint: number | null
): DebugOverlayEntry {
  const sourceLine = resolveSourceLine(renderData.vertexSourceLines[vertexIndex]);
  const confidence = resolveMappingConfidence(sourceFormat, 'vertex', sourceLine, renderData.hasIndexedFaces);
  return {
    kind: 'vertex',
    index: vertexIndex,
    sourceLine: confidence === 'unavailable' ? null : sourceLine,
    confidence,
    relatedSourceLines: sourceLine ? [sourceLine] : [],
    position: readPosition(renderData.positions, vertexIndex),
    faceIndexHint
  };
}

function buildFaceEntry(renderData: RenderData, sourceFormat: MeshSourceFormat, faceIndex: number): DebugOverlayEntry | null {
  const vertices = resolveFaceVertices(renderData, faceIndex);
  if (!vertices) {
    return null;
  }

  const [a, b, c] = vertices;
  const av = readPosition(renderData.positions, a);
  const bv = readPosition(renderData.positions, b);
  const cv = readPosition(renderData.positions, c);
  const centroid: [number, number, number] = [
    (av[0] + bv[0] + cv[0]) / 3,
    (av[1] + bv[1] + cv[1]) / 3,
    (av[2] + bv[2] + cv[2]) / 3
  ];
  const sourceLine = resolveSourceLine(renderData.faceSourceLines[faceIndex]);
  const confidence = resolveMappingConfidence(sourceFormat, 'face', sourceLine, renderData.hasIndexedFaces);
  const relatedSourceLines = [a, b, c]
    .map((vertexIndex) => resolveSourceLine(renderData.vertexSourceLines[vertexIndex]))
    .filter((line): line is number => Boolean(line));

  return {
    kind: 'face',
    index: faceIndex,
    sourceLine: confidence === 'unavailable' ? null : sourceLine,
    confidence,
    relatedSourceLines: Array.from(new Set(relatedSourceLines)),
    position: centroid,
    faceIndexHint: faceIndex
  };
}

function selectNearestVertexInFace(renderData: RenderData, faceIndex: number, point: Vector3): number | null {
  const vertices = resolveFaceVertices(renderData, faceIndex);
  if (!vertices) {
    return null;
  }
  const [a, b, c] = vertices;
  const av = readPosition(renderData.positions, a);
  const bv = readPosition(renderData.positions, b);
  const cv = readPosition(renderData.positions, c);

  const distA = point.distanceToSquared(new Vector3(av[0], av[1], av[2]));
  const distB = point.distanceToSquared(new Vector3(bv[0], bv[1], bv[2]));
  const distC = point.distanceToSquared(new Vector3(cv[0], cv[1], cv[2]));

  if (distA <= distB && distA <= distC) {
    return a;
  }
  if (distB <= distA && distB <= distC) {
    return b;
  }
  return c;
}

export function resolveRequestedInspectKind(
  inspectPickMode: InspectPickMode,
  showVertexLabels: boolean,
  showFaceLabels: boolean
): 'vertex' | 'face' | null {
  if (inspectPickMode === 'vertex') {
    return showVertexLabels ? 'vertex' : showFaceLabels ? 'face' : null;
  }
  return showFaceLabels ? 'face' : showVertexLabels ? 'vertex' : null;
}

function buildEntryFromFaceHit(
  renderData: RenderData,
  sourceFormat: MeshSourceFormat,
  faceIndex: number,
  point: Vector3,
  requestedKind: 'vertex' | 'face' | null
): DebugOverlayEntry | null {
  if (requestedKind === 'vertex') {
    const vertexIndex = selectNearestVertexInFace(renderData, faceIndex, point);
    if (vertexIndex === null) {
      return null;
    }
    return buildVertexEntry(renderData, sourceFormat, vertexIndex, faceIndex);
  }
  if (requestedKind === 'face') {
    return buildFaceEntry(renderData, sourceFormat, faceIndex);
  }
  return null;
}

function findFirstFaceForVertexIndices(renderData: RenderData, vertexIndices: number[]): number | null {
  if (vertexIndices.length === 0) {
    return null;
  }
  const targetVertices = new Set(vertexIndices);
  const faceCount = Math.floor(renderData.triangles.length / 3);
  for (let faceIndex = 0; faceIndex < faceCount; faceIndex += 1) {
    const cursor = faceIndex * 3;
    const a = renderData.triangles[cursor];
    const b = renderData.triangles[cursor + 1];
    const c = renderData.triangles[cursor + 2];
    if (targetVertices.has(a) || targetVertices.has(b) || targetVertices.has(c)) {
      return faceIndex;
    }
  }
  return null;
}

export function estimateLineImpactFromRenderData(
  renderData: RenderData,
  line: number | null,
  sampleLimit = LINE_IMPACT_SAMPLE_LIMIT
): DebugLineImpact | null {
  if (!Number.isInteger(line) || (line ?? 0) < 1) {
    return null;
  }
  const resolvedLine = line as number;
  const sampleVertexIndices: number[] = [];
  const sampleFaceIndices: number[] = [];
  let vertexCount = 0;
  let faceCount = 0;

  for (let vertexIndex = 0; vertexIndex < renderData.vertexSourceLines.length; vertexIndex += 1) {
    if (renderData.vertexSourceLines[vertexIndex] !== resolvedLine) {
      continue;
    }
    vertexCount += 1;
    if (sampleVertexIndices.length < sampleLimit) {
      sampleVertexIndices.push(vertexIndex);
    }
  }

  for (let faceIndex = 0; faceIndex < renderData.faceSourceLines.length; faceIndex += 1) {
    if (renderData.faceSourceLines[faceIndex] !== resolvedLine) {
      continue;
    }
    faceCount += 1;
    if (sampleFaceIndices.length < sampleLimit) {
      sampleFaceIndices.push(faceIndex);
    }
  }

  return {
    line: resolvedLine,
    vertexCount,
    faceCount,
    sampleVertexIndices,
    sampleFaceIndices
  };
}

function buildPositionsFromVertexIndices(positions: Float32Array, vertexIndices: number[]): Float32Array | null {
  if (vertexIndices.length === 0) {
    return null;
  }
  const output = new Float32Array(vertexIndices.length * 3);
  for (let i = 0; i < vertexIndices.length; i += 1) {
    const position = readPosition(positions, vertexIndices[i]);
    output[i * 3] = position[0];
    output[i * 3 + 1] = position[1];
    output[i * 3 + 2] = position[2];
  }
  return output;
}

function buildFaceCentroidsFromFaceIndices(renderData: RenderData, faceIndices: number[]): Float32Array | null {
  if (faceIndices.length === 0) {
    return null;
  }
  const output = new Float32Array(faceIndices.length * 3);
  let writeCursor = 0;
  for (const faceIndex of faceIndices) {
    const vertices = resolveFaceVertices(renderData, faceIndex);
    if (!vertices) {
      continue;
    }
    const [a, b, c] = vertices;
    const av = readPosition(renderData.positions, a);
    const bv = readPosition(renderData.positions, b);
    const cv = readPosition(renderData.positions, c);
    output[writeCursor] = (av[0] + bv[0] + cv[0]) / 3;
    output[writeCursor + 1] = (av[1] + bv[1] + cv[1]) / 3;
    output[writeCursor + 2] = (av[2] + bv[2] + cv[2]) / 3;
    writeCursor += 3;
  }
  return writeCursor > 0 ? output.slice(0, writeCursor) : null;
}

export function DebugInteractiveOverlay({
  renderData,
  sourceFormat,
  showVertexLabels,
  showFaceLabels,
  inspectSourceLine,
  inspectPickMode = 'vertex',
  styleRev: _styleRev,
  labelSourceRowsEnabled: _labelSourceRowsEnabled = false,
  onInspectPick,
  onInspectHover
}: {
  renderData: RenderData;
  sourceFormat: MeshSourceFormat;
  showVertexLabels: boolean;
  showFaceLabels: boolean;
  inspectSourceLine?: number | null;
  inspectPickMode?: InspectPickMode;
  styleRev: string;
  labelSourceRowsEnabled?: boolean;
  onInspectPick?: (pick: DebugInspectPick) => void;
  onInspectHover?: (pick: DebugInspectPick | null) => void;
}): JSX.Element | null {
  void _styleRev;
  void _labelSourceRowsEnabled;
  const [hoveredEntry, setHoveredEntry] = useState<DebugOverlayEntry | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<DebugOverlayEntry | null>(null);

  useEffect(() => {
    if (!showVertexLabels && !showFaceLabels) {
      setHoveredEntry(null);
      setSelectedEntry(null);
    }
  }, [showFaceLabels, showVertexLabels]);

  const lineImpact = useMemo(
    () => estimateLineImpactFromRenderData(renderData, inspectSourceLine ?? null),
    [inspectSourceLine, renderData]
  );

  const showLineFocus = Boolean(
    lineImpact && (lineImpact.sampleVertexIndices.length > 0 || lineImpact.sampleFaceIndices.length > 0)
  );
  const preferVertexFromLine = inspectPickMode === 'vertex';

  const primaryLineEntry = useMemo(() => {
    if (!lineImpact) {
      return null;
    }

    const preferredVertexIndex = lineImpact.sampleVertexIndices[0];
    const preferredFaceIndex = lineImpact.sampleFaceIndices[0];

    if (preferVertexFromLine) {
      if (typeof preferredVertexIndex === 'number') {
        return buildVertexEntry(renderData, sourceFormat, preferredVertexIndex, null);
      }
      if (typeof preferredFaceIndex === 'number') {
        return buildFaceEntry(renderData, sourceFormat, preferredFaceIndex);
      }
      return null;
    }

    if (typeof preferredFaceIndex === 'number') {
      return buildFaceEntry(renderData, sourceFormat, preferredFaceIndex);
    }
    const faceFromVertex = findFirstFaceForVertexIndices(renderData, lineImpact.sampleVertexIndices);
    if (typeof faceFromVertex === 'number') {
      return buildFaceEntry(renderData, sourceFormat, faceFromVertex);
    }
    if (typeof preferredVertexIndex === 'number') {
      return buildVertexEntry(renderData, sourceFormat, preferredVertexIndex, null);
    }
    return null;
  }, [lineImpact, preferVertexFromLine, renderData, sourceFormat]);

  const showLineVertexSamples = preferVertexFromLine || (lineImpact?.sampleFaceIndices.length ?? 0) === 0;
  const showLineFaceSamples = !preferVertexFromLine || (lineImpact?.sampleVertexIndices.length ?? 0) === 0;

  const focusedVertexBuffer = useMemo(
    () => (showLineVertexSamples ? buildPositionsFromVertexIndices(renderData.positions, lineImpact?.sampleVertexIndices ?? []) : null),
    [lineImpact?.sampleVertexIndices, renderData.positions, showLineVertexSamples]
  );

  const focusedFaceCentroidsBuffer = useMemo(
    () => (showLineFaceSamples ? buildFaceCentroidsFromFaceIndices(renderData, lineImpact?.sampleFaceIndices ?? []) : null),
    [lineImpact?.sampleFaceIndices, renderData, showLineFaceSamples]
  );

  const activeEntry = hoveredEntry ?? primaryLineEntry ?? selectedEntry;
  const activeFaceIndex =
    activeEntry?.kind === 'face'
      ? activeEntry.index
      : activeEntry?.kind === 'vertex'
        ? activeEntry.faceIndexHint
        : null;
  const activeVertexIndex = activeEntry?.kind === 'vertex' ? activeEntry.index : null;

  const activeFaceEdges = useMemo(() => {
    if (activeFaceIndex === null || activeFaceIndex < 0) {
      return null;
    }
    const vertices = resolveFaceVertices(renderData, activeFaceIndex);
    if (!vertices) {
      return null;
    }
    const [a, b, c] = vertices;
    const av = readPosition(renderData.positions, a);
    const bv = readPosition(renderData.positions, b);
    const cv = readPosition(renderData.positions, c);
    return new Float32Array([
      av[0], av[1], av[2],
      bv[0], bv[1], bv[2],
      bv[0], bv[1], bv[2],
      cv[0], cv[1], cv[2],
      cv[0], cv[1], cv[2],
      av[0], av[1], av[2]
    ]);
  }, [activeFaceIndex, renderData]);

  const activeVertexBuffer = useMemo(() => {
    if (activeVertexIndex === null || activeVertexIndex < 0) {
      return null;
    }
    return buildPositionsFromVertexIndices(renderData.positions, [activeVertexIndex]);
  }, [activeVertexIndex, renderData.positions]);

  const activeFaceCentroidBuffer = useMemo(() => {
    if (activeFaceIndex === null || activeFaceIndex < 0) {
      return null;
    }
    return buildFaceCentroidsFromFaceIndices(renderData, [activeFaceIndex]);
  }, [activeFaceIndex, renderData]);

  const emitPick = (entry: DebugOverlayEntry): void => {
    if (!onInspectPick) {
      return;
    }
    onInspectPick({
      kind: entry.kind,
      index: entry.index,
      sourceLine: entry.sourceLine,
      confidence: entry.confidence,
      relatedSourceLines: entry.relatedSourceLines
    });
  };

  useEffect(() => {
    if (!onInspectHover) {
      return;
    }
    if (!hoveredEntry) {
      onInspectHover(null);
      return;
    }
    onInspectHover({
      kind: hoveredEntry.kind,
      index: hoveredEntry.index,
      sourceLine: hoveredEntry.sourceLine,
      confidence: hoveredEntry.confidence,
      relatedSourceLines: hoveredEntry.relatedSourceLines
    });
  }, [hoveredEntry, onInspectHover]);

  const inspectInteractionEnabled = showVertexLabels || showFaceLabels;

  if (!inspectInteractionEnabled && !showLineFocus) {
    return null;
  }

  return (
    <>
      {inspectInteractionEnabled ? (
        <mesh
          geometry={renderData.geometry}
          renderOrder={9}
          onPointerMove={(event) => {
            if ((event.buttons ?? 0) > 0) {
              return;
            }
            if (typeof event.faceIndex !== 'number' || event.faceIndex < 0) {
              setHoveredEntry(null);
              return;
            }

            const requestedKind = resolveRequestedInspectKind(inspectPickMode, showVertexLabels, showFaceLabels);
            const next = buildEntryFromFaceHit(
              renderData,
              sourceFormat,
              event.faceIndex,
              event.point,
              requestedKind
            );
            if (!next) {
              setHoveredEntry((previous) => (previous ? null : previous));
              return;
            }
            setHoveredEntry((previous) => (sameEntry(previous, next) ? previous : next));
          }}
          onPointerOut={() => {
            setHoveredEntry((previous) => (previous ? null : previous));
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (typeof event.faceIndex !== 'number' || event.faceIndex < 0) {
              return;
            }

            const requestedKind = resolveRequestedInspectKind(inspectPickMode, showVertexLabels, showFaceLabels);
            const nextEntry = buildEntryFromFaceHit(
              renderData,
              sourceFormat,
              event.faceIndex,
              event.point,
              requestedKind
            );

            if (!nextEntry) {
              return;
            }

            setSelectedEntry(nextEntry);
            emitPick(nextEntry);
          }}
        >
          <meshBasicMaterial side={DoubleSide} transparent opacity={0} colorWrite={false} depthWrite={false} />
        </mesh>
      ) : null}

      {showVertexLabels ? (
        <points renderOrder={10}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[renderData.positions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={VIEWPORT_STYLE.debug.indices.vertexTextColor}
            size={DOT_PIXEL_SIZE.vertex}
            sizeAttenuation={false}
            opacity={0.82}
            transparent
            depthTest
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ) : null}

      {focusedVertexBuffer ? (
        <points renderOrder={12}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[focusedVertexBuffer, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color="#f97316"
            size={DOT_PIXEL_SIZE.focusedVertex}
            sizeAttenuation={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ) : null}

      {focusedFaceCentroidsBuffer ? (
        <points renderOrder={12}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[focusedFaceCentroidsBuffer, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={VIEWPORT_STYLE.debug.indices.faceTextColor}
            size={DOT_PIXEL_SIZE.focusedFace}
            sizeAttenuation={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ) : null}

      {activeFaceEdges ? (
        <lineSegments renderOrder={13}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[activeFaceEdges, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color={VIEWPORT_STYLE.debug.indices.faceTextColor} depthTest={false} toneMapped={false} />
        </lineSegments>
      ) : null}

      {activeFaceCentroidBuffer ? (
        <points renderOrder={14}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[activeFaceCentroidBuffer, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={VIEWPORT_STYLE.debug.indices.faceTextColor}
            size={DOT_PIXEL_SIZE.activeFace}
            sizeAttenuation={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ) : null}

      {activeVertexBuffer ? (
        <points renderOrder={14}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[activeVertexBuffer, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={VIEWPORT_STYLE.debug.indices.vertexTextColor}
            size={DOT_PIXEL_SIZE.activeVertex}
            sizeAttenuation={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      ) : null}
    </>
  );
}

export function DebugOrphanVertices({
  positions,
  orphanVertexIndices
}: {
  positions: Float32Array;
  orphanVertexIndices: number[];
}): JSX.Element | null {
  const buffer = useMemo(() => {
    if (orphanVertexIndices.length === 0) {
      return null;
    }
    const values = new Float32Array(orphanVertexIndices.length * 3);
    for (let i = 0; i < orphanVertexIndices.length; i += 1) {
      const position = readPosition(positions, orphanVertexIndices[i]);
      values[i * 3] = position[0];
      values[i * 3 + 1] = position[1];
      values[i * 3 + 2] = position[2];
    }
    return values;
  }, [orphanVertexIndices, positions]);

  if (!buffer) {
    return null;
  }

  return (
    <points renderOrder={VIEWPORT_STYLE.debug.orphanVertices.renderOrder}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffer, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={VIEWPORT_STYLE.debug.orphanVertices.color}
        size={VIEWPORT_STYLE.debug.orphanVertices.size}
        toneMapped={false}
      />
    </points>
  );
}

export function DebugDegenerateFaces({
  positions,
  center,
  radius,
  degenerateFaceIndices,
  styleRev
}: {
  positions: Float32Array;
  center: Vector3;
  radius: number;
  degenerateFaceIndices: Array<[number, number, number]>;
  styleRev: string;
}): JSX.Element | null {
  const { segments, markerPositions, lineRadius } = useMemo(() => {
    type DegenerateSegment = {
      key: string;
      midpoint: [number, number, number];
      quaternion: Quaternion;
      length: number;
    };

    const markerBiasDistance = Math.max(
      radius * VIEWPORT_STYLE.debug.degenerateFaces.markerBiasScale,
      VIEWPORT_STYLE.debug.degenerateFaces.markerBiasMin
    );
    const resolvedLineRadius = Math.max(
      radius * VIEWPORT_STYLE.debug.degenerateFaces.lineRadiusScale,
      VIEWPORT_STYLE.debug.degenerateFaces.lineRadiusMin
    );

    function outwardBias(position: [number, number, number]): [number, number, number] {
      const dx = position[0] - center.x;
      const dy = position[1] - center.y;
      const dz = position[2] - center.z;
      const length = Math.hypot(dx, dy, dz);
      if (length === 0) {
        return position;
      }
      const scale = markerBiasDistance / length;
      return [position[0] + dx * scale, position[1] + dy * scale, position[2] + dz * scale];
    }

    const maxVertexIndex = positions.length / 3 - 1;
    const markerIndexSet = new Set<number>();
    const segmentSet = new Set<string>();
    const segmentValues: DegenerateSegment[] = [];
    const upVector = new Vector3(0, 1, 0);

    for (const face of degenerateFaceIndices) {
      const unique = Array.from(new Set(face.filter((index) => index >= 0 && index <= maxVertexIndex)));
      for (const index of unique) {
        markerIndexSet.add(index);
      }

      if (unique.length < 2) {
        continue;
      }

      const a = unique[0];
      const b = unique[1];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (segmentSet.has(key)) {
        continue;
      }
      segmentSet.add(key);

      const start = outwardBias(readPosition(positions, a));
      const end = outwardBias(readPosition(positions, b));
      const startVector = new Vector3(start[0], start[1], start[2]);
      const endVector = new Vector3(end[0], end[1], end[2]);
      const direction = endVector.clone().sub(startVector);
      const length = direction.length();
      if (length <= 1e-6) {
        continue;
      }
      const midpoint = startVector.clone().add(endVector).multiplyScalar(0.5);
      const quaternion = new Quaternion().setFromUnitVectors(upVector, direction.normalize());
      segmentValues.push({
        key,
        midpoint: [midpoint.x, midpoint.y, midpoint.z],
        quaternion,
        length
      });
    }

    const markerValues = Array.from(markerIndexSet)
      .map((index) => outwardBias(readPosition(positions, index)))
      .map((position) => [position[0], position[1], position[2]] as [number, number, number]);

    return {
      segments: segmentValues,
      markerPositions: markerValues,
      lineRadius: resolvedLineRadius
    };
  }, [center, degenerateFaceIndices, positions, radius]);

  if (segments.length === 0 && markerPositions.length === 0) {
    return null;
  }

  return (
    <>
      {segments.map((segment) => (
        <mesh
          key={`deg-segment-${segment.key}-${styleRev}`}
          position={segment.midpoint}
          quaternion={segment.quaternion}
          renderOrder={VIEWPORT_STYLE.debug.degenerateFaces.renderOrder}
        >
          <cylinderGeometry args={[lineRadius, lineRadius, segment.length, 14]} />
          <meshBasicMaterial
            color={VIEWPORT_STYLE.debug.degenerateFaces.lineColor}
            opacity={VIEWPORT_STYLE.debug.degenerateFaces.lineOpacity}
            transparent={VIEWPORT_STYLE.debug.degenerateFaces.lineOpacity < 1}
            depthTest={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      {markerPositions.map((position, index) => (
        <Html key={`deg-marker-${index}-${styleRev}`} position={position} center transform={false} zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}>
          <div
            style={{
              width: `${VIEWPORT_STYLE.debug.degenerateFaces.markerDiameterPx}px`,
              height: `${VIEWPORT_STYLE.debug.degenerateFaces.markerDiameterPx}px`,
              borderRadius: '999px',
              border: `${VIEWPORT_STYLE.debug.degenerateFaces.markerBorderWidthPx}px solid ${VIEWPORT_STYLE.debug.degenerateFaces.markerColor}`,
              background: 'transparent',
              pointerEvents: 'none',
              userSelect: 'none'
            }}
          />
        </Html>
      ))}
    </>
  );
}
