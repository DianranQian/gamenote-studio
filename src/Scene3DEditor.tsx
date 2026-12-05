import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Circle,
  Copy,
  Cylinder,
  Focus,
  Grid3x3,
  Magnet,
  Maximize2,
  Move,
  RotateCw,
  Trash2,
  Triangle,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { AppNode, Model3DData, SceneObject, SceneObjectKind } from './types';
import { useI18n } from './lib/i18n';
import {
  createSceneObject,
  SCENE_COLORS,
  SCENE_KIND_META,
  sceneMesh,
} from './lib/scene3d';

type Scene3DEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
};

type TransformMode = 'translate' | 'rotate' | 'scale';
type CameraPreset = 'iso' | 'top' | 'front';

type Engine = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  transform: TransformControls;
  group: THREE.Group;
  meshes: Map<string, THREE.Mesh>;
};

const SCENE_KIND_ICONS = {
  box: Box,
  cylinder: Cylinder,
  cone: Triangle,
  sphere: Circle,
} as const;

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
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
      ? [Number(object.position[0]) || 0, Number(object.position[1]) || 0, Number(object.position[2]) || 0]
      : [0, 0.5, 0],
    rotation: Array.isArray(object.rotation)
      ? [Number(object.rotation[0]) || 0, Number(object.rotation[1]) || 0, Number(object.rotation[2]) || 0]
      : [0, 0, 0],
    scale: Array.isArray(object.scale)
      ? [Number(object.scale[0]) || 1, Number(object.scale[1]) || 1, Number(object.scale[2]) || 1]
      : [1, 1, 1],
    color: object.color || '#cf9b6b',
  }));
}

export function Scene3DEditor({ node, onChange, onClose }: Scene3DEditorProps) {
  const { t } = useI18n();
  const data = node.data as Model3DData;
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
  const [label, setLabel] = useState(data.label || t('3D 场景'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<TransformMode>('translate');
  const [snap, setSnap] = useState(true);

  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const engineRef = useRef<Engine | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const dirty = useMemo(
    () => JSON.stringify(objects) !== initialKey || label !== (data.label || t('3D 场景')),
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

    const meshes = new Map<string, THREE.Mesh>();
    for (const object of objectsRef.current) {
      const mesh = sceneMesh(object);
      meshes.set(object.id, mesh);
      group.add(mesh);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.8, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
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

    const syncFromMeshes = () => {
      const next = objectsRef.current.map((object) => {
        const mesh = meshes.get(object.id);
        if (!mesh) return object;
        return {
          ...object,
          position: tuple(mesh.position),
          rotation: [round(mesh.rotation.x), round(mesh.rotation.y), round(mesh.rotation.z)] as [number, number, number],
          scale: tuple(mesh.scale),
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
        syncFromMeshes();
      });
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downAt = 0;

    const onPointerDown = (event: PointerEvent) => {
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (performance.now() - downAt > 650) return;
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > 5) return;
      if (transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...meshes.values()], false);
      setSelectedId((hits[0]?.object.userData.sceneId as string | undefined) ?? null);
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
      meshes,
    };

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      transform.detach();
      transform.dispose();
      controls.dispose();
      scene.traverse((child) => {
        const object = child as THREE.Mesh & { material?: THREE.Material | THREE.Material[] };
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          if (Array.isArray(object.material)) {
            object.material.forEach((material) => material.dispose());
          } else {
            object.material.dispose();
          }
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      engineRef.current = null;
    };
  }, []);

  /* ----------------------------- 选择与变换 ----------------------------- */

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const mesh = selectedId ? engine.meshes.get(selectedId) : null;
    if (mesh) engine.transform.attach(mesh);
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

  const addObject = useCallback(
    (kind: SceneObjectKind) => {
      const engine = engineRef.current;
      if (!engine) return;
      const object = createSceneObject(kind, objectsRef.current.length);
      const mesh = sceneMesh(object);
      engine.meshes.set(object.id, mesh);
      engine.group.add(mesh);
      deck([...objectsRef.current, object]);
      setSelectedId(object.id);
    },
    [deck],
  );

  const deleteSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selectedId) return;
    const mesh = engine.meshes.get(selectedId);
    if (mesh) {
      engine.transform.detach();
      engine.group.remove(mesh);
      engine.meshes.delete(selectedId);
      mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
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
      position: [source.position[0] + 0.9, source.position[1], source.position[2] + 0.9],
    };
    const mesh = sceneMesh(copy);
    engine.meshes.set(copy.id, mesh);
    engine.group.add(mesh);
    deck([...objectsRef.current, copy]);
    setSelectedId(copy.id);
  }, [deck, selectedId]);

  const recolor = useCallback(
    (color: string) => {
      const engine = engineRef.current;
      if (!engine || !selectedId) return;
      const mesh = engine.meshes.get(selectedId);
      const material = mesh?.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.set(color);
        material.needsUpdate = true;
      }
      deck(
        objectsRef.current.map((object) =>
          object.id === selectedId ? { ...object, color } : object,
        ),
      );
    },
    [deck, selectedId],
  );

  const clearScene = useCallback(() => {
    if (objectsRef.current.length === 0) return;
    if (!window.confirm(t('清空整个场景？'))) return;
    const engine = engineRef.current;
    if (engine) {
      engine.transform.detach();
      for (const mesh of engine.meshes.values()) {
        engine.group.remove(mesh);
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
      engine.meshes.clear();
    }
    deck([]);
    setSelectedId(null);
  }, [deck, t]);

  const focusSelected = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const mesh = selectedId ? engine.meshes.get(selectedId) : null;
    const target = new THREE.Box3();
    if (mesh) {
      target.setFromObject(mesh);
    } else {
      for (const item of engine.meshes.values()) target.union(new THREE.Box3().setFromObject(item));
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
    engine.camera.position.copy(center).add(new THREE.Vector3(1, 0.85, 1).normalize().multiplyScalar(distance));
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

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    onChange(node.id, { label: label.trim() || t('3D 场景'), scene: objects });
    onClose();
  }, [label, node.id, objects, onChange, onClose, t]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        save();
        return;
      }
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
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, deleteSelected, duplicateSelected, focusSelected, save]);

  const selected = objects.find((object) => object.id === selectedId) ?? null;

  return (
    <div
      className="editor-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className="level-editor scene-editor"
        role="dialog"
        aria-label={t('3D 场景编辑器')}
      >
        <header className="editor-head">
          <div className="editor-head-title">
            <span className="editor-type type-scene">
              <Box size={15} />
            </span>
            <div>
              <strong>{t('3D 场景编辑器')}</strong>
              <span className="editor-source">
                {t('{count} 个对象 · 双击节点重新打开', { count: objects.length })}
              </span>
            </div>
          </div>
          <button className="icon-button" onClick={close} title={t('关闭编辑器')}>
            <X size={16} />
          </button>
        </header>

        <div className="level-editor-body">
          <aside className="level-editor-side scene-side">
            <label className="level-name">
              <span>{t('场景名称')}</span>
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t('3D 场景')}
              />
            </label>

            <div>
              <span className="level-side-title">{t('放置体块')}</span>
              <div className="scene-add-row">
                {SCENE_KIND_META.map((meta) => {
                  const Icon = SCENE_KIND_ICONS[meta.kind];
                  return (
                    <button
                      key={meta.kind}
                      className="scene-add"
                      onClick={() => addObject(meta.kind)}
                      title={t('添加{label}', { label: t(meta.label) })}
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
              </div>
            </div>

            <div className="scene-objects">
              <div className="scene-objects-head">
                <span className="level-side-title">{t('场景对象')}</span>
                <span>{objects.length}</span>
              </div>
              {objects.length === 0 ? (
                <p className="scene-empty">{t('从上面选一个体块，放进场景。')}</p>
              ) : (
                <div className="scene-object-list">
                  {objects.map((object) => (
                    <button
                      key={object.id}
                      className={`scene-object ${selectedId === object.id ? 'active' : ''}`}
                      onClick={() => setSelectedId(object.id)}
                    >
                      <span
                        className="level-swatch"
                        style={{ background: object.color }}
                      />
                      <span className="scene-object-name">{object.name}</span>
                      <code>{t(object.kind === 'box' ? '方块' : object.kind === 'cylinder' ? '圆柱' : object.kind === 'cone' ? '圆锥' : '球体')}</code>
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
                <strong>{selected.name}</strong>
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
              </div>
            )}

            <div className="level-tool-row">
              <button className="level-tool" onClick={clearScene}>
                <Trash2 size={14} />
                {t('清空场景')}
              </button>
            </div>

            <p className="level-hint">
              {t('拖动旋转视角 · 滚轮缩放 · 点击选择 · 拖拽轴变换')}
            </p>
          </aside>

          <main className="scene-main">
            <div ref={mountRef} className="scene-viewport" />
            <div className="scene-overlay">
              <span>
                <Grid3x3 size={12} />
                {t('{count} 个对象', { count: objects.length })}
              </span>
              <span>{t('W 移动 · E 旋转 · R 缩放 · F 聚焦')}</span>
            </div>
          </main>
        </div>

        <footer className="editor-foot">
          <span className="level-foot-hint">
            {t('保存后写回节点；旧节点没有 scene 时继续显示原来的模型。')}
          </span>
          <div className="level-foot-actions">
            <button className="ghost-button" onClick={close}>
              {t('取消')}
            </button>
            <button className="primary-button" onClick={save}>
              <Check size={14} />
              {t('保存场景')}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
