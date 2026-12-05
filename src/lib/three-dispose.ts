import * as THREE from 'three';

/**
 * 释放场景里所有 GPU 资源。
 *
 * three.js 的 geometry / material / texture 都不会被 JS 垃圾回收自动释放，
 * 它们占的是显存。节点反复挂载卸载（切换画布、改数据重渲染）时，
 * 不显式 dispose 就会一直涨。
 */
export function disposeScene(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) {
      material.forEach(disposeMaterial);
    } else if (material) {
      disposeMaterial(material);
    }
  });
}

function disposeMaterial(material: THREE.Material): void {
  // 材质上的贴图要单独释放，material.dispose() 不会管它们。
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

/**
 * 销毁 renderer，并主动丢弃 WebGL 上下文。
 *
 * 浏览器同时能保留的 WebGL 上下文是有限的（通常 16 个），
 * 超出后旧的会被强制丢掉，表现为画布突然变空白。
 * forceContextLoss 让位子立刻还回去。
 */
export function disposeRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
}
