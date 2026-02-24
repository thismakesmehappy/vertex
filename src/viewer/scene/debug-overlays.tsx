import { Html } from '@react-three/drei';
import { useMemo, useState } from 'react';
import { Object3D, Quaternion, Vector3 } from 'three';
import { readPosition, type RenderData } from '../render-data';
import { VIEWPORT_STYLE } from '../viewportStyle';
import type { DebugLabelPick } from '../../features/viewer-types';

const HTML_OVERLAY_Z_INDEX_RANGE: [number, number] = [10, 0];

export function DebugIndexOverlay({
  renderData,
  showVertexLabels,
  showFaceLabels,
  occludeTargets,
  styleRev,
  labelSourceRowsEnabled = false,
  onLabelPick
}: {
  renderData: RenderData;
  showVertexLabels: boolean;
  showFaceLabels: boolean;
  occludeTargets?: Array<{ current: Object3D | null }>;
  styleRev: string;
  labelSourceRowsEnabled?: boolean;
  onLabelPick?: (pick: DebugLabelPick) => void;
}): JSX.Element {
  const [hoveredLabelId, setHoveredLabelId] = useState<string | null>(null);
  const { vertexLabels, faceLabels } = useMemo(() => {
    const vertexEntries: Array<{
      id: string;
      kind: 'vertex';
      index: number;
      sourceLine: number | null;
      position: [number, number, number];
      baseText: string;
    }> = [];
    const faceEntries: Array<{
      id: string;
      kind: 'face';
      index: number;
      sourceLine: number | null;
      position: [number, number, number];
      baseText: string;
    }> = [];
    const center = renderData.center;
    const biasDistance = Math.max(
      renderData.radius * VIEWPORT_STYLE.debug.indices.occlusionBiasScale,
      VIEWPORT_STYLE.debug.indices.occlusionBiasMin
    );

    function outwardBias(position: [number, number, number]): [number, number, number] {
      const dx = position[0] - center.x;
      const dy = position[1] - center.y;
      const dz = position[2] - center.z;
      const length = Math.hypot(dx, dy, dz);
      if (length === 0) {
        return position;
      }
      const scale = biasDistance / length;
      return [position[0] + dx * scale, position[1] + dy * scale, position[2] + dz * scale];
    }

    if (showVertexLabels) {
      const vertexLimit = Math.min(renderData.positions.length / 3, VIEWPORT_STYLE.debug.indices.maxVertexLabels);
      for (let vertexIndex = 0; vertexIndex < vertexLimit; vertexIndex += 1) {
        const position = readPosition(renderData.positions, vertexIndex);
        const sourceLine = renderData.vertexSourceLines[vertexIndex];
        vertexEntries.push({
          id: `v-${vertexIndex}`,
          kind: 'vertex',
          index: vertexIndex,
          sourceLine: Number.isInteger(sourceLine) && sourceLine > 0 ? sourceLine : null,
          position: outwardBias(position),
          baseText: `v${vertexIndex}`
        });
      }
    }

    if (showFaceLabels) {
      const faceLimit = Math.min(renderData.triangles.length / 3, VIEWPORT_STYLE.debug.indices.maxFaceLabels);
      for (let faceIndex = 0; faceIndex < faceLimit; faceIndex += 1) {
        const cursor = faceIndex * 3;
        const a = renderData.triangles[cursor];
        const b = renderData.triangles[cursor + 1];
        const c = renderData.triangles[cursor + 2];
        const av = readPosition(renderData.positions, a);
        const bv = readPosition(renderData.positions, b);
        const cv = readPosition(renderData.positions, c);
        const centroid: [number, number, number] = [
          (av[0] + bv[0] + cv[0]) / 3,
          (av[1] + bv[1] + cv[1]) / 3,
          (av[2] + bv[2] + cv[2]) / 3
        ];
        const sourceLine = renderData.faceSourceLines[faceIndex];
        faceEntries.push({
          id: `f-${faceIndex}`,
          kind: 'face',
          index: faceIndex,
          sourceLine: Number.isInteger(sourceLine) && sourceLine > 0 ? sourceLine : null,
          position: outwardBias(centroid),
          baseText: `f${faceIndex}`
        });
      }
    }

    return { vertexLabels: vertexEntries, faceLabels: faceEntries };
  }, [
    renderData.center,
    renderData.faceSourceLines,
    renderData.positions,
    renderData.radius,
    renderData.triangles,
    renderData.vertexSourceLines,
    showFaceLabels,
    showVertexLabels
  ]);

  return (
    <>
      {vertexLabels.map((entry) => (
        <Html
          key={`${entry.id}-${styleRev}`}
          position={entry.position}
          center
          transform={false}
          zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
          occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
        >
          <div
            onPointerDown={(event) => event.stopPropagation()}
            onPointerEnter={() => setHoveredLabelId(entry.id)}
            onPointerLeave={() => setHoveredLabelId((current) => (current === entry.id ? null : current))}
            onClick={(event) => {
              event.stopPropagation();
              if (!labelSourceRowsEnabled || !entry.sourceLine || !onLabelPick) {
                return;
              }
              onLabelPick({ kind: entry.kind, index: entry.index, sourceLine: entry.sourceLine });
            }}
            style={{
              color: VIEWPORT_STYLE.debug.indices.vertexTextColor,
              background: VIEWPORT_STYLE.debug.indices.backgroundColor,
              borderRadius: `${VIEWPORT_STYLE.debug.indices.borderRadiusPx}px`,
              padding: `${VIEWPORT_STYLE.debug.indices.paddingYPx}px ${VIEWPORT_STYLE.debug.indices.paddingXPx}px`,
              fontFamily: VIEWPORT_STYLE.debug.indices.fontFamily,
              fontWeight: VIEWPORT_STYLE.debug.indices.fontWeight,
              fontSize: `${VIEWPORT_STYLE.debug.indices.vertexFontSizePx}px`,
              lineHeight: 1,
              border: `1px solid ${VIEWPORT_STYLE.debug.indices.borderColor}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              whiteSpace: 'nowrap',
              pointerEvents: 'auto',
              userSelect: 'none',
              cursor: labelSourceRowsEnabled && entry.sourceLine ? 'pointer' : 'default'
            }}
          >
            {entry.baseText}
            {labelSourceRowsEnabled && entry.sourceLine && hoveredLabelId === entry.id ? ` @ L${entry.sourceLine}` : ''}
          </div>
        </Html>
      ))}
      {faceLabels.map((entry) => (
        <Html
          key={`${entry.id}-${styleRev}`}
          position={entry.position}
          center
          transform={false}
          zIndexRange={HTML_OVERLAY_Z_INDEX_RANGE}
          occlude={occludeTargets && occludeTargets.length > 0 ? (occludeTargets as never) : false}
        >
          <div
            onPointerDown={(event) => event.stopPropagation()}
            onPointerEnter={() => setHoveredLabelId(entry.id)}
            onPointerLeave={() => setHoveredLabelId((current) => (current === entry.id ? null : current))}
            onClick={(event) => {
              event.stopPropagation();
              if (!labelSourceRowsEnabled || !entry.sourceLine || !onLabelPick) {
                return;
              }
              onLabelPick({ kind: entry.kind, index: entry.index, sourceLine: entry.sourceLine });
            }}
            style={{
              color: VIEWPORT_STYLE.debug.indices.faceTextColor,
              background: VIEWPORT_STYLE.debug.indices.backgroundColor,
              borderRadius: `${VIEWPORT_STYLE.debug.indices.borderRadiusPx}px`,
              padding: `${VIEWPORT_STYLE.debug.indices.paddingYPx}px ${VIEWPORT_STYLE.debug.indices.paddingXPx}px`,
              fontFamily: VIEWPORT_STYLE.debug.indices.fontFamily,
              fontWeight: VIEWPORT_STYLE.debug.indices.fontWeight,
              fontSize: `${VIEWPORT_STYLE.debug.indices.faceFontSizePx}px`,
              lineHeight: 1,
              border: `1px solid ${VIEWPORT_STYLE.debug.indices.borderColor}`,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              whiteSpace: 'nowrap',
              pointerEvents: 'auto',
              userSelect: 'none',
              cursor: labelSourceRowsEnabled && entry.sourceLine ? 'pointer' : 'default'
            }}
          >
            {entry.baseText}
            {labelSourceRowsEnabled && entry.sourceLine && hoveredLabelId === entry.id ? ` @ L${entry.sourceLine}` : ''}
          </div>
        </Html>
      ))}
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
