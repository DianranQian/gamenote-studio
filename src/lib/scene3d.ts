/* ------------------------------------------------------------------ */
/* 3D 场景：设计阶段的体块与轻量对象                                    */
/* ------------------------------------------------------------------ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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

export const SCENE_KIND_LABELS: Record<SceneObjectKind, string> = {
  box: '方块',
  cylinder: '圆柱',
  cone: '圆锥',
  sphere: '球体',
  model: '道具',
};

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

function applyObjectTransform(root: THREE.Object3D, object: SceneObject): void {
  root.position.set(...object.position);
  root.rotation.set(...object.rotation);
  root.scale.set(...object.scale);
}

function markObject(root: THREE.Object3D, object: SceneObject): void {
  root.userData.sceneId = object.id;
  root.userData.kind = object.kind;
  root.userData.name = object.name;
  root.userData.color = object.color;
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
  applyObjectTransform(mesh, object);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  markObject(mesh, object);
  return mesh;
}

/** 3D 关卡里的一个对象：体块直接返回 Mesh，GLB 道具返回可变换的 Group。 */
export function sceneObjectRoot(object: SceneObject): THREE.Object3D {
  if (object.kind !== 'model') return sceneMesh(object);

  const root = new THREE.Group();
  applyObjectTransform(root, object);
  markObject(root, object);

  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.2, 1.2),
    new THREE.MeshStandardMaterial({
      color: object.color,
      roughness: 0.9,
      transparent: true,
      opacity: 0.35,
      wireframe: true,
    }),
  );
  placeholder.userData.sceneId = object.id;
  root.add(placeholder);
  return root;
}

function disposeMaterial(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const value of Object.values(record)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.userData.disposed = true;
  root.traverse((child) => {
    child.userData.disposed = true;
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

/** 把 GLB / glTF 载入到一个已经存在的道具 Group；失败时保留占位方框。 */
export async function attachSceneModel(
  root: THREE.Object3D,
  object: SceneObject,
): Promise<void> {
  if (object.kind !== 'model' || !object.src) return;
  try {
    const gltf = await new GLTFLoader().loadAsync(object.src);
    const model = gltf.scene;
    if (root.userData.disposed || !root.parent) {
      disposeObject3D(model);
      return;
    }

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    const pivot = new THREE.Group();
    pivot.scale.setScalar(longest > 0 ? 1.8 / longest : 1);
    model.position.sub(center);
    model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.sceneId = object.id;
      }
    });
    pivot.add(model);
    pivot.userData.sceneId = object.id;

    for (const child of [...root.children]) {
      root.remove(child);
      disposeObject3D(child);
    }
    root.add(pivot);
  } catch {
    // 保留占位方框，让场景其余部分继续可用。
  }
}

export function buildSceneGroup(objects: SceneObject[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gamenote-scene';
  for (const object of objects) {
    const root = sceneObjectRoot(object);
    group.add(root);
    if (object.kind === 'model') void attachSceneModel(root, object);
  }
  return group;
}

export function sceneBounds(objects: SceneObject[]): THREE.Box3 | null {
  if (objects.length === 0) return null;
  const box = new THREE.Box3();
  for (const object of objects) {
    const root = sceneObjectRoot(object);
    root.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(root));
    disposeObject3D(root);
  }
  return box;
}
