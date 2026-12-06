import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Circle,
  Copy,
  Cylinder,
  Download,
  Focus,
  Grid3x3,
  Home,
  Magnet,
  Maximize2,
  Move,
  Package,
  RotateCcw,
  RotateCw,
  Trash2,
  Triangle,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { AppNode, Level3DData, SceneObject, SceneObjectKind } from './types';
import { useI18n } from './lib/i18n';
import { EditorShell } from './EditorShell';
import { readBinaryFile } from './lib/media';
import { saveBlob } from './lib/export';
import { disposeRenderer, disposeScene } from './lib/three-dispose';
import {
  attachSceneModel,
  createSceneObject,
  disposeObject3D,
  SCENE_COLORS,
  SCENE_KIND_LABELS,
  SCENE_KIND_META,
  sceneObjectRoot,
} from './lib/scene3d';

type Scene3DEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type TransformMode = 'translate' | 'rotate' | 'scale';
type CameraPreset = 'iso' | 'top' | 'front';
type TransformKey = 'position' | 'rotation' | 'scale';

type Engine = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  transform: TransformControls;
  group: THREE.Group;
  roots: Map<string, THREE.Object3D>;
};

const SCENE_KIND_ICONS = {
  box: Box,
  cylinder: Cylinder,
  cone: Triangle,
  sphere: Circle,
  model: Package,
} as const;

const AXIS_LABELS = ['X', 'Y', 'Z'] as const;

const TRANSFORM_ROWS: { key: TransformKey; label: string }[] = [
  { key: 'position', label: '位置' },
  { key: 'rotation', label: '旋转' },
  { key: 'scale', label: '缩放' },
];

function round(value: number): number {
  const next = Math.round(value * 1000) / 1000;
  return Object.is(next, -0) ? 0 : next;
}

function tuple(value: THREE.Vector3): [number, number, number] {
  return [round(value.x), round(value.y), round(value.z)];
}

function normalizeScene(scene: SceneObject[] | undefined): SceneObject[] {
  if (!Array.isArray(scene)) return [];
  return scene.map((object, index) => ({
    id: object.id || `scene-${index}-${crypto.randomUUID()}`,
    kind: object.kind ?? 'box',
    name: object.name || `对象 ${index + 1}`,
    position: Array.isArray(object.position)
      ? [
          Number(object.position[0]) || 0,
          Number(object.position[1]) || 0,
          Number(object.position[2]) || 0,
        ]
      : [0, 0.5, 0],
    rotation: Array.isArray(object.rotation)
      ? [
          Number(object.rotation[0]) || 0,
          Number(object.rotation[1]) || 0,
          Number(object.rotation[2]) || 0,
        ]
      : [0, 0, 0],
    scale: Array.isArray(object.scale)
      ? [
          Number(object.scale[0]) || 1,
          Number(object.scale[1]) || 1,
          Number(object.scale[2]) || 1,
        ]
      : [1, 1, 1],
    color: object.color || '#cf9b6b',
    ...(object.src ? { src: object.src } : {}),
    ...(object.sourceName ? { sourceName: object.sourceName } : {}),
  }));
}

function sanitizeFilename(name: string): string {
  return (name || 'level3d').replace(/[\\/:*?"<>|]+/g, '-');
}

export function Scene3DEditor({
  node,
  onChange,
  onClose,
  active = true,
}: Scene3DEditorProps) {
  const { t } = useI18n();
  const data = node.data as Level3DData;
  const initial = useMemo(
    () => normalizeScene(data.scene),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );
  const initialKey = useMemo(
    () => JSON.stringify(initial),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );

  const [objects, setObjects] = useState<SceneObject[]>(initial);
  const [label, setLabel] = useState(data.label || t('3D 关卡'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<TransformMode>('translate');
  const [snap, setSnap] = useState(true);
  const [pendingKind, setPendingKind] = useState<SceneObjectKind | null>(null);

  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    pendingKindRef.current = pendingKind;
  }, [pendingKind]);
  const engineRef = useRef<Engine | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const modelFileRef = useRef<HTMLInputElement>(null);
  const sceneFileRef = useRef<HTMLInputElement>(null);
  const pendingKindRef = useRef<SceneObjectKind | null>(null);
  const placeAtRef = useRef<
    (kind: SceneObjectKind, point: THREE.Vector3) => void
  >(() => {});

  const dirty = useMemo(
    () => JSON.stringify(objects) !== initialKey || label !== (data.label || t('3D 关卡')),
    [objects, initialKey, label, data.label, t],
  );

  /* ----------------------------- 场景初始化 ----------------------------- */

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f7efdf');

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(9, 8, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'scene-canvas';
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff6e5, 0x8a6a4a, 1.15));

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(6, 10, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffd9a0, 0.55);
    fillLight.position.set(-6, 4, -4);
    scene.add(fillLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.MeshStandardMaterial({
        color: 0xf3e6d2,
        roughness: 1,
        metalness: 0,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(32, 32, 0xc9a077, 0xe0cdb0);
    const gridMaterial = grid.material as THREE.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.62;
    grid.position.y = 0.002;
    scene.add(grid);

    const group = new THREE.Group();
    scene.add(group);

    const roots = new Map<string, THREE.Object3D>();
    for (const object of objectsRef.current) {
      const root = sceneObjectRoot(object);
      roots.set(object.id, root);
      group.add(root);
      if (object.kind === 'model') void attachSceneModel(root, object);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.8, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI / 2.02;
    controls.minDistance = 3;
    controls.maxDistance = 46;
    controls.update();

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.9);
    transform.addEventListener('dragging-changed', (event) => {
      controls.enabled = !event.value;
    });
    scene.add(transform.getHelper());

    const syncFromRoots = () => {
      const next = objectsRef.current.map((object) => {
        const root = roots.get(object.id);
        if (!root) return object;
        return {
          ...object,
          position: tuple(root.position),
          rotation: [
            round(root.rotation.x),
            round(root.rotation.y),
            round(root.rotation.z),
          ] as [number, number, number],
          scale: tuple(root.scale),
        };
      });
      objectsRef.current = next;
      setObjects(next);
    };

    let syncQueued = false;
    transform.addEventListener('objectChange', () => {
      if (syncQueued) return;
      syncQueued = true;
      requestAnimationFrame(() => {
        syncQueued = false;
        syncFromRoots();
      });
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let downX = 0;
    let downY = 0;
    let downAt = 0;

    const onPointerDown = (event: PointerEvent) => {
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
    };

    const onPointerUp = (event: PointerEvent) => {
      // 变换控件偶尔会吞掉 pointerup；离开拖拽状态后一定恢复相机操作。
      controls.enabled = true;
      if (performance.now() - downAt > 650) return;
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > 5) return;
      if (transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const kind = pendingKindRef.current;
      if (kind) {
        const point = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(groundPlane, point)) {
          placeAtRef.current(kind, point);
        }
        return;
      }

      const hits = raycaster.intersectObjects([...roots.values()], true);
      const hitId = hits[0]?.object.userData.sceneId as string | undefined;
      setSelectedId((current) => (hitId && current === hitId ? current : hitId ?? null));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (!activeRef.current) return;
      controls.update();
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(animate);

    engineRef.current = {
      scene,
      camera,
      renderer,
      controls,
      transform,
      group,
      roots,
    };

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      transform.detach();
      transform.dispose();
      controls.dispose();
      disposeScene(scene);
      disposeRenderer(renderer);
      engineRef.current = null;
    };
  }, []);

  /* ----------------------------- 选择与变换 ----------------------------- */

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const root = selectedId ? engine.roots.get(selectedId) : null;
    if (root) engine.transform.attach(root);
    else engine.transform.detach();
    engine.transform.setMode(mode);
    engine.transform.setTranslationSnap(snap ? 0.5 : null);
    engine.transform.setRotationSnap(snap ? Math.PI / 12 : null);
    engine.transform.setScaleSnap(snap ? 0.1 : null);
  }, [selectedId, mode, snap]);

  const deck = useCallback((next: SceneObject[]) => {
    objectsRef.current = next;
    setObjects(next);
  }, []);

  const applyTransformToRoot = useCallback((object: SceneObject) => {
    const root = engineRef.current?.roots.get(object.id);
    if (!root) return;
    root.position.set(...object.position);
    root.rotation.set(...object.rotation);
    root.scale.set(...object.scale);
    root.userData.name = object.name;
  }, []);

  const rebuildScene = useCallback(
    (next: SceneObject[]) => {
      const engine = engineRef.current;
      if (engine) {
        engine.transform.detach();
        for (const root of engine.roots.values()) {
          engine.group.remove(root);
          disposeObject3D(root);
        }
        engine.roots.clear();
        for (const object of next) {
          const root = sceneObjectRoot(object);
          engine.roots.set(object.id, root);
          engine.group.add(root);
          if (object.kind === 'model') void attachSceneModel(root, object);
        }
      }
      deck(next);
    },
    [deck],
  );

  const beginPlacement = useCallback((kind: SceneObjectKind) => {
    setSelectedId(null);
    setPendingKind((current) => (current === kind ? null : kind));
  }, []);

  const placeObjectAt = useCallback(
    (kind: SceneObjectKind, point: THREE.Vector3) => {
      const engine = engineRef.current;
      if (!engine) return;
      const object = createSceneObject(kind, objectsRef.current.length);
      object.position = [
        round(Math.max(-15.5, Math.min(15.5, point.x))),
        0.5,
        round(Math.max(-15.5, Math.min(15.5, point.z))),
      ];
      const root = sceneObjectRoot(object);
      engine.roots.set(object.id, root);
      engine.group.add(root);
      if (object.kind === 'model') void attachSceneModel(root, object);
      deck([...objectsRef.current, object]);
      setSelectedId(object.id);
      setPendingKind(null);
    },
    [deck],
  );

  useEffect(() => {
    placeAtRef.current = placeObjectAt;
  }, [placeObjectAt]);

  const deleteSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selectedId) return;
    const root = engine.roots.get(selectedId);
    if (root) {
      engine.transform.detach();
      engine.group.remove(root);
      engine.roots.delete(selectedId);
      disposeObject3D(root);
    }
    deck(objectsRef.current.filter((object) => object.id !== selectedId));
    setSelectedId(null);
  }, [deck, selectedId]);

  const duplicateSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selectedId) return;
    const source = objectsRef.current.find((object) => object.id === selectedId);
    if (!source) return;
    const copy: SceneObject = {
      ...source,
      id: `scene-${crypto.randomUUID()}`,
      name: `${source.name} 副本`,
      position: [
        source.position[0] + 0.9,
        source.position[1],
        source.position[2] + 0.9,
      ],
    };
    const root = sceneObjectRoot(copy);
    engine.roots.set(copy.id, root);
    engine.group.add(root);
    if (copy.kind === 'model') void attachSceneModel(root, copy);
    deck([...objectsRef.current, copy]);
    setSelectedId(copy.id);
  }, [deck, selectedId]);

  const updateSelected = useCallback(
    (patch: Partial<SceneObject>) => {
      if (!selectedId) return;
      const next = objectsRef.current.map((object) =>
        object.id === selectedId ? { ...object, ...patch } : object,
      );
      deck(next);
      const updated = next.find((object) => object.id === selectedId);
      if (updated) applyTransformToRoot(updated);
    },
    [applyTransformToRoot, deck, selectedId],
  );

  const setTransformValue = useCallback(
    (key: TransformKey, axis: number, raw: string) => {
      if (!selectedId) return;
      const source = objectsRef.current.find((object) => object.id === selectedId);
      if (!source) return;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return;
      const vector = [...source[key]] as [number, number, number];
      vector[axis] = key === 'rotation' ? (parsed * Math.PI) / 180 : parsed;
      updateSelected({ [key]: vector } as Partial<SceneObject>);
    },
    [selectedId, updateSelected],
  );

  const recolor = useCallback(
    (color: string) => {
      const source = objectsRef.current.find((object) => object.id === selectedId);
      if (!source || source.kind === 'model') return;
      const root = engineRef.current?.roots.get(selectedId ?? '');
      const material = (root as THREE.Mesh | undefined)?.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.set(color);
        material.needsUpdate = true;
      }
      updateSelected({ color });
    },
    [selectedId, updateSelected],
  );

  const clearScene = useCallback(() => {
    if (objectsRef.current.length === 0) return;
    if (!window.confirm(t('清空整个关卡？'))) return;
    rebuildScene([]);
    setSelectedId(null);
  }, [rebuildScene, t]);

  const focusSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const root = selectedId ? engine.roots.get(selectedId) : null;
    const target = new THREE.Box3();
    if (root) {
      target.setFromObject(root);
    } else {
      for (const item of engine.roots.values()) {
        target.union(new THREE.Box3().setFromObject(item));
      }
    }
    if (target.isEmpty()) {
      engine.controls.target.set(0, 0.8, 0);
      engine.controls.update();
      return;
    }
    const center = target.getCenter(new THREE.Vector3());
    const size = target.getSize(new THREE.Vector3()).length();
    engine.controls.target.copy(center);
    const distance = Math.max(size * 1.6, 5);
    engine.camera.position
      .copy(center)
      .add(new THREE.Vector3(1, 0.85, 1).normalize().multiplyScalar(distance));
    engine.controls.update();
  }, [selectedId]);

  const setCamera = useCallback((preset: CameraPreset) => {
    const engine = engineRef.current;
    if (!engine) return;
    const target = engine.controls.target.clone();
    if (preset === 'top') {
      engine.camera.position.set(target.x, target.y + 16, target.z + 0.001);
    } else if (preset === 'front') {
      engine.camera.position.set(target.x, target.y + 3, target.z + 15);
    } else {
      engine.camera.position.set(target.x + 9, target.y + 8, target.z + 11);
    }
    engine.controls.update();
  }, []);

  const orbitBy = useCallback((delta: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const offset = engine.camera.position
      .clone()
      .sub(engine.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += delta;
    offset.setFromSpherical(spherical);
    engine.camera.position.copy(engine.controls.target).add(offset);
    engine.controls.update();
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const offset = engine.camera.position
      .clone()
      .sub(engine.controls.target);
    const distance = Math.max(
      engine.controls.minDistance,
      Math.min(engine.controls.maxDistance, offset.length() * factor),
    );
    offset.setLength(distance);
    engine.camera.position.copy(engine.controls.target).add(offset);
    engine.controls.update();
  }, []);

  const resetCamera = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.controls.target.set(0, 0.8, 0);
    engine.camera.position.set(9, 8, 11);
    engine.controls.update();
  }, []);

  /* ----------------------------- 导入 / 导出 ----------------------------- */

  const importModel = useCallback(
    async (file: File) => {
      try {
        const binary = await readBinaryFile(file);
        const object: SceneObject = {
          ...createSceneObject('model', objectsRef.current.length),
          name: file.name.replace(/\.(glb|gltf)$/i, ''),
          color: '#c9b6e4',
          src: binary.src,
          sourceName: file.name,
        };
        const engine = engineRef.current;
        if (engine) {
          const root = sceneObjectRoot(object);
          engine.roots.set(object.id, root);
          engine.group.add(root);
          void attachSceneModel(root, object);
        }
        deck([...objectsRef.current, object]);
        setSelectedId(object.id);
      } catch (error) {
        window.alert(
          error instanceof Error ? error.message : t('模型文件读取失败'),
        );
      }
    },
    [deck, t],
  );

  const exportScene = useCallback(() => {
    const payload = {
      format: 'gamenote/level3d',
      version: 1,
      name: label.trim() || t('3D 关卡'),
      objects,
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: 'application/json',
    });
    void saveBlob(`${sanitizeFilename(label)}.g3d.json`, blob);
  }, [label, objects, t]);

  const exportGlb = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.group.updateMatrixWorld(true);
    const exporter = new GLTFExporter();
    exporter.parse(
      engine.group,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([`${JSON.stringify(result, null, 2)}\n`], {
                type: 'model/gltf+json',
              });
        void saveBlob(
          `${sanitizeFilename(label)}${result instanceof ArrayBuffer ? '.glb' : '.gltf'}`,
          blob,
        );
      },
      (error) => {
        window.alert(
          error instanceof Error ? error.message : t('GLB 导出失败'),
        );
      },
      { binary: true, onlyVisible: true },
    );
  }, [label, t]);

  const importScene = useCallback(
    async (file: File) => {
      if (/\.(glb|gltf)$/i.test(file.name)) {
        await importModel(file);
        return;
      }
      try {
        const parsed = JSON.parse(await file.text()) as
          | { name?: unknown; objects?: unknown }
          | unknown[];
        const rawObjects = Array.isArray(parsed) ? parsed : parsed.objects;
        if (!Array.isArray(rawObjects)) {
          throw new Error(t('关卡文件里没有 objects 数组'));
        }
        if (
          objectsRef.current.length > 0 &&
          !window.confirm(t('导入会替换当前关卡，继续吗？'))
        ) {
          return;
        }
        const next = normalizeScene(rawObjects as SceneObject[]);
        const name =
          !Array.isArray(parsed) &&
          typeof parsed.name === 'string' &&
          parsed.name.trim()
            ? parsed.name.trim()
            : '';
        if (name) setLabel(name);
        rebuildScene(next);
        setSelectedId(null);
      } catch (error) {
        window.alert(
          error instanceof Error ? error.message : t('场景文件读取失败'),
        );
      }
    },
    [importModel, rebuildScene, t],
  );

  /* ----------------------------- 保存与快捷键 ----------------------------- */

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    onChange(node.id, { label: label.trim() || t('3D 关卡'), scene: objects });
    onClose();
  }, [label, node.id, objects, onChange, onClose, t]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteSelected();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
      }
      if (event.key.toLowerCase() === 'w') setMode('translate');
      if (event.key.toLowerCase() === 'e') setMode('rotate');
      if (event.key.toLowerCase() === 'r') setMode('scale');
      if (event.key.toLowerCase() === 'f') focusSelected();
      if (event.key === 'Escape') setPendingKind(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, deleteSelected, duplicateSelected, focusSelected]);

  const selected = objects.find((object) => object.id === selectedId) ?? null;

  return (
    <EditorShell
      title={t('3D 关卡编辑器')}
      icon={<Box size={15} />}
      typeClass="type-scene"
      ariaLabel={t('3D 关卡编辑器')}
      className="scene-editor"
      source={t('{count} 个对象 · 双击节点重新打开', {
        count: objects.length,
      })}
      onClose={close}
      onSave={save}
      saveLabel={t('保存关卡')}
      footerHint={t('保存后写回节点；.g3d.json 只用于显式导入 / 导出。')}
      dirty={dirty}
      active={active}
      bodyClassName="level-editor-body"
    >
      <aside className="level-editor-side scene-side">
        <label className="level-name">
          <span>{t('关卡名称')}</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder={t('3D 关卡')}
          />
        </label>

        <div>
          <span className="level-side-title">{t('场景文件')}</span>
          <div className="level-tool-row">
            <button
              className="level-tool"
              onClick={() => sceneFileRef.current?.click()}
              title={t('导入 .g3d.json / GLB / glTF')}
            >
              <Upload size={14} />
              {t('导入')}
            </button>
            <button
              className="level-tool"
              onClick={exportScene}
              title={t('导出 .g3d.json')}
            >
              <Download size={14} />
              {t('导出')}
            </button>
            <button
              className="level-tool"
              onClick={exportGlb}
              title={t('导出 GLB 模型')}
            >
              <Package size={14} />
              {t('GLB')}
            </button>
            <button
              className="level-tool"
              onClick={() => modelFileRef.current?.click()}
              title={t('导入 GLB / glTF 道具')}
            >
              <Package size={14} />
              {t('道具')}
            </button>
          </div>
        </div>

        <div>
          <span className="level-side-title">{t('放置体块')}</span>
          <div className="scene-add-row">
            {SCENE_KIND_META.map((meta) => {
              const Icon = SCENE_KIND_ICONS[meta.kind];
              return (
                <button
                  key={meta.kind}
                  className={`scene-add ${pendingKind === meta.kind ? 'active' : ''}`}
                  onClick={() => beginPlacement(meta.kind)}
                  title={t('放置{label}', { label: t(meta.label) })}
                >
                  <Icon size={15} />
                  <span>{t(meta.label)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="level-side-title">{t('变换')}</span>
          <div className="level-tool-row">
            <button
              className={`level-tool ${mode === 'translate' ? 'active' : ''}`}
              onClick={() => setMode('translate')}
              title={t('移动 (W)')}
            >
              <Move size={14} />
              {t('移动')}
            </button>
            <button
              className={`level-tool ${mode === 'rotate' ? 'active' : ''}`}
              onClick={() => setMode('rotate')}
              title={t('旋转 (E)')}
            >
              <RotateCw size={14} />
              {t('旋转')}
            </button>
            <button
              className={`level-tool ${mode === 'scale' ? 'active' : ''}`}
              onClick={() => setMode('scale')}
              title={t('缩放 (R)')}
            >
              <Maximize2 size={14} />
              {t('缩放')}
            </button>
          </div>
          <div className="level-tool-row">
            <button
              className={`level-tool ${snap ? 'active' : ''}`}
              onClick={() => setSnap((value) => !value)}
              title={t('吸附到 0.5 格')}
            >
              <Magnet size={14} />
              {t('吸附')}
            </button>
            <button className="level-tool" onClick={focusSelected} title={t('聚焦 (F)')}>
              <Focus size={14} />
            </button>
          </div>
        </div>

        <div>
          <span className="level-side-title">{t('相机')}</span>
          <div className="level-tool-row">
            <button className="level-tool" onClick={() => setCamera('iso')}>
              {t('45°')}
            </button>
            <button className="level-tool" onClick={() => setCamera('top')}>
              {t('顶视')}
            </button>
            <button className="level-tool" onClick={() => setCamera('front')}>
              {t('前视')}
            </button>
            <button
              className="level-tool"
              onClick={() => orbitBy(-Math.PI / 8)}
              title={t('向左环绕')}
            >
              <RotateCcw size={14} />
            </button>
            <button
              className="level-tool"
              onClick={() => orbitBy(Math.PI / 8)}
              title={t('向右环绕')}
            >
              <RotateCw size={14} />
            </button>
            <button
              className="level-tool"
              onClick={() => zoomBy(0.82)}
              title={t('放大')}
            >
              <ZoomIn size={14} />
            </button>
            <button
              className="level-tool"
              onClick={() => zoomBy(1.22)}
              title={t('缩小')}
            >
              <ZoomOut size={14} />
            </button>
            <button
              className="level-tool"
              onClick={resetCamera}
              title={t('重置视角')}
            >
              <Home size={14} />
            </button>
          </div>
        </div>

        <div className="scene-objects">
          <div className="scene-objects-head">
            <span className="level-side-title">{t('关卡对象')}</span>
            <span>{objects.length}</span>
          </div>
          {objects.length === 0 ? (
            <p className="scene-empty">{t('从上面选一个体块，或导入 GLB 道具。')}</p>
          ) : (
            <div className="scene-object-list">
              {objects.map((object) => (
                <button
                  key={object.id}
                  className={`scene-object ${selectedId === object.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(object.id)}
                  onDoubleClick={focusSelected}
                >
                  <span
                    className="level-swatch"
                    style={{ background: object.color }}
                  />
                  <span className="scene-object-name">{object.name}</span>
                  <code>{t(SCENE_KIND_LABELS[object.kind])}</code>
                </button>
              ))}
            </div>
          )}
        </div>

        {selected && (
          <div className="scene-selected">
            <div className="scene-selected-head">
              <span className="level-side-title">{t('选中对象')}</span>
              <div>
                <button
                  className="level-tool"
                  onClick={duplicateSelected}
                  title={t('复制对象')}
                >
                  <Copy size={13} />
                </button>
                <button
                  className="level-tool"
                  onClick={deleteSelected}
                  title={t('删除对象')}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <label className="level-name scene-name-field">
              <span>{t('对象名称')}</span>
              <input
                value={selected.name}
                onChange={(event) => updateSelected({ name: event.target.value })}
              />
            </label>

            <div className="scene-transform">
              {TRANSFORM_ROWS.map((row) => (
                <div key={row.key} className="scene-transform-row">
                  <span>{t(row.label)}</span>
                  {AXIS_LABELS.map((axis, index) => {
                    const value = selected[row.key][index];
                    return (
                      <label key={axis}>
                        <em>{axis}</em>
                        <input
                          type="number"
                          step={row.key === 'rotation' ? 1 : 0.1}
                          value={
                            row.key === 'rotation'
                              ? round((value * 180) / Math.PI)
                              : value
                          }
                          onChange={(event) =>
                            setTransformValue(row.key, index, event.target.value)
                          }
                        />
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>

            {selected.kind !== 'model' && (
              <div className="scene-colors">
                {SCENE_COLORS.map((color) => (
                  <button
                    key={color}
                    className={`scene-color ${selected.color === color ? 'active' : ''}`}
                    style={{ background: color }}
                    onClick={() => recolor(color)}
                    title={color}
                  />
                ))}
              </div>
            )}

            {selected.kind === 'model' && (
              <p className="scene-model-source">
                {selected.sourceName || t('GLB 道具')}
              </p>
            )}
          </div>
        )}

        <div className="level-tool-row">
          <button className="level-tool" onClick={clearScene}>
            <Trash2 size={14} />
            {t('清空关卡')}
          </button>
        </div>

        <p className="level-hint">
          {pendingKind
            ? t('在场景中点击地面放置物体 · Esc 取消')
            : t('拖动旋转视角 · 滚轮缩放 · 右键平移 · 点击选择')}
        </p>
      </aside>

      <main className="scene-main">
        <div
          ref={mountRef}
          className={`scene-viewport ${pendingKind ? 'is-placing' : ''}`.trim()}
        />
        <div className="scene-overlay">
          <span>
            <Grid3x3 size={12} />
            {t('{count} 个对象', { count: objects.length })}
          </span>
          <span>
            {pendingKind
              ? t('点击地面放置 · Esc 取消')
              : t('W 移动 · E 旋转 · R 缩放 · F 聚焦')}
          </span>
        </div>
      </main>

      <input
        ref={modelFileRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importModel(file);
        }}
      />
      <input
        ref={sceneFileRef}
        type="file"
        accept=".json,.g3d.json,.glb,.gltf,application/json,model/gltf-binary,model/gltf+json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importScene(file);
        }}
      />
    </EditorShell>
  );
}
