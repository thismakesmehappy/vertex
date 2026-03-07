import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DirectionalLight as ThreeDirectionalLight,
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3
} from 'three';

export function OrbitCamera({
  center,
  radius,
  rotationX,
  rotationY,
  cameraRadiusScale,
  fitMargin = 1.1
}: {
  center: Vector3;
  radius: number;
  rotationX: number;
  rotationY: number;
  cameraRadiusScale: number;
  fitMargin?: number;
}): null {
  const { camera, size } = useThree();

  useEffect(() => {
    const paddedRadius = Math.max(radius * fitMargin, 0.01);
    const orbitScale = Math.max(0.12, cameraRadiusScale);
    const yaw = MathUtils.degToRad(rotationY);
    const pitch = MathUtils.degToRad(MathUtils.clamp(rotationX, -90, 90));
    const cosPitch = Math.cos(pitch);
    const direction = new Vector3(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch).normalize();

    if (camera instanceof PerspectiveCamera) {
      const fovRadians = MathUtils.degToRad(camera.fov || 50);
      const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
      const halfVerticalFov = Math.max(fovRadians / 2, 0.01);
      const halfHorizontalFov = Math.max(2 * Math.atan(Math.tan(halfVerticalFov) * Math.max(aspect, 0.01)) * 0.5, 0.01);
      const fitDistanceVertical = paddedRadius / Math.sin(halfVerticalFov);
      const fitDistanceHorizontal = paddedRadius / Math.sin(halfHorizontalFov);
      const fitDistance = Math.max(fitDistanceVertical, fitDistanceHorizontal);
      const distance = fitDistance * orbitScale;
      camera.position.copy(center.clone().add(direction.multiplyScalar(distance)));
      camera.near = Math.max(0.01, distance - paddedRadius * 2.2);
      camera.far = Math.max(1000, distance + paddedRadius * 20);
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      return;
    }

    if (camera instanceof OrthographicCamera) {
      const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
      const safeAspect = Math.max(aspect, 0.01);
      const orthoHalfHeight = safeAspect < 1 ? (paddedRadius * orbitScale) / safeAspect : paddedRadius * orbitScale;
      camera.top = orthoHalfHeight;
      camera.bottom = -orthoHalfHeight;
      camera.right = orthoHalfHeight * safeAspect;
      camera.left = -orthoHalfHeight * safeAspect;
      camera.near = 0.01;
      camera.far = Math.max(1000, paddedRadius * 60);
      camera.position.copy(center.clone().add(direction.multiplyScalar(paddedRadius * 3)));
      camera.lookAt(center);
      camera.updateProjectionMatrix();
    }
  }, [camera, cameraRadiusScale, center, fitMargin, radius, rotationX, rotationY, size.height, size.width]);

  return null;
}

export function CameraRelativeDirectionalLight({
  target,
  offset,
  intensity
}: {
  target: Vector3;
  offset: [number, number, number];
  intensity: number;
}): JSX.Element {
  const { camera, scene } = useThree();
  const lightRef = useRef<ThreeDirectionalLight | null>(null);
  const offsetVector = useMemo(() => new Vector3(offset[0], offset[1], offset[2]), [offset]);
  const worldOffset = useRef(new Vector3());

  useEffect(() => {
    const light = lightRef.current;
    if (!light) {
      return;
    }
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useFrame(() => {
    const light = lightRef.current;
    if (!light) {
      return;
    }

    worldOffset.current.copy(offsetVector).applyQuaternion(camera.quaternion);
    light.position.copy(camera.position).add(worldOffset.current);
    light.target.position.copy(target);
    light.target.updateMatrixWorld();
  });

  return <directionalLight ref={lightRef} intensity={intensity} />;
}
