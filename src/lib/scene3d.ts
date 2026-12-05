/* ------------------------------------------------------------------ */
/* 3D 场景：设计阶段的体块与轻量对象                                    */
/* ------------------------------------------------------------------ */

import * as THREE from 'three';
import type { SceneObject, SceneObjectKind } from '../types';

export type SceneKindMeta = {
  kind: SceneObjectKind;
  label: string;
  color: string;
};

export const SCENE_KIND_META: SceneKindMeta[] = [
  { kind: 'box', label: '方块', color: '#cf9b6b' },
  { kind: 'cylinder', label: '圆柱', color: '#8fb6c4' },
  { kind: 'cone', label: '圆锥', color: '#7fae67' },
  { kind: 'sphere', label: '球体', color: '#e2a94a' },
];

export const SCENE_COLORS = [
  '#cf9b6b',
  '#e2a94a',
  '#cf755e',
  '#7fae67',
  '#8fb6c4',
  '#c9b6e4',
];

export function createSceneObject(
  kind: SceneObjectKind,
  index = 0,
): SceneObject {
  const meta = SCENE_KIND_META.find((item) => item.kind === kind);
  const column = index % 3;
  const row = Math.floor(index / 3) % 4;
  return {
    id: `scene-${crypto.randomUUID()}`,
    kind,
    name: `${meta?.label ?? kind} ${index + 1}`,
    position: [(column - 1) * 1.7, 0.5, row * 1.7],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    color: meta?.color ?? '#cf9b6b',
  };
}

function geometryFor(kind: SceneObjectKind): THREE.BufferGeometry {
  switch (kind) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
    case 'cone':
      return new THREE.ConeGeometry(0.55, 1, 14);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 18, 14);
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function sceneMesh(object: SceneObject): THREE.Mesh {
  const mesh = new THREE.Mesh(
    geometryFor(object.kind),
    new THREE.MeshStandardMaterial({
      color: object.color,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  mesh.position.set(...object.position);
  mesh.rotation.set(...object.rotation);
  mesh.scale.set(...object.scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.sceneId = object.id;
  mesh.userData.kind = object.kind;
  mesh.userData.name = object.name;
  mesh.userData.color = object.color;
  return mesh;
}

export function buildSceneGroup(objects: SceneObject[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gamenote-scene';
  for (const object of objects) {
    group.add(sceneMesh(object));
  }
  return group;
}

export function sceneBounds(objects: SceneObject[]): THREE.Box3 | null {
  if (objects.length === 0) return null;
  const box = new THREE.Box3();
  for (const object of objects) {
    const mesh = sceneMesh(object);
    mesh.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(mesh));
    mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material.dispose();
  }
  return box;
}
