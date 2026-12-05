/* 生成示例项目的品牌书本 GLB：一本打开的书 + 一颗星。
   运行：node scripts/make-sample-glb.mjs
   输出：GameStudioDesign/assets/models/brand-book.glb */

import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// GLTFExporter 在 Node 里依赖 FileReader，这里补一个最小实现。
globalThis.FileReader = class FileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.({ target: this });
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((result) => {
      const base64 = Buffer.from(result).toString('base64');
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
      this.onloadend?.({ target: this });
    });
  }
};

const scene = new THREE.Scene();
const root = new THREE.Group();
root.name = 'GameNoteBrandBook';
scene.add(root);

const material = (color, options = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    flatShading: true,
    ...options,
  });

const cover = material(0xcf715e, { roughness: 0.8 });
const coverDark = material(0xa94f40, { roughness: 0.85 });
const page = material(0xf7efdf, { roughness: 0.9 });
const pageEdge = material(0xe8d6b8, { roughness: 0.95 });
const gold = material(0xf6c965, {
  roughness: 0.45,
  metalness: 0.15,
  emissive: 0x6b4a10,
  emissiveIntensity: 0.35,
});
const cream = material(0xfff4d6, { roughness: 0.6 });

const add = (parent, geometry, materialRef, position, rotation) => {
  const mesh = new THREE.Mesh(geometry, materialRef);
  if (position) mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
};

const book = new THREE.Group();
book.name = 'Book';
book.position.y = -0.55;
root.add(book);

// 左右两片书页，形成很浅的 V 形。
for (const side of [-1, 1]) {
  const pageGroup = new THREE.Group();
  pageGroup.position.x = side * 0.7;
  pageGroup.rotation.z = side * -0.055;
  pageGroup.rotation.y = side * 0.02;
  book.add(pageGroup);

  add(pageGroup, new THREE.BoxGeometry(1.42, 0.12, 1.78), cover, [0, -0.06, 0]);
  add(pageGroup, new THREE.BoxGeometry(1.3, 0.16, 1.66), pageEdge, [0, 0.04, 0]);

  for (let index = 0; index < 3; index += 1) {
    add(
      pageGroup,
      new THREE.BoxGeometry(1.24 - index * 0.02, 0.035, 1.58 - index * 0.02),
      page,
      [0, 0.14 + index * 0.045, 0],
    );
  }
}

// 书脊。
add(book, new THREE.BoxGeometry(0.16, 0.24, 1.8), coverDark, [0, 0.04, 0]);

// 书页上的一行行短句，用很薄的米色块暗示。
for (const side of [-1, 1]) {
  for (let line = 0; line < 3; line += 1) {
    add(
      book,
      new THREE.BoxGeometry(0.72 - line * 0.1, 0.012, 0.055),
      pageEdge,
      [side * 0.62, 0.31 + line * 0.01, -0.28 + line * 0.24],
      [0, side * 0.02, side * 0.012],
    );
  }
}

// 五角星。
const starShape = new THREE.Shape();
const outer = 0.58;
const inner = 0.245;
for (let index = 0; index < 10; index += 1) {
  const radius = index % 2 === 0 ? outer : inner;
  const angle = -Math.PI / 2 + (index * Math.PI) / 5;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  if (index === 0) starShape.moveTo(x, y);
  else starShape.lineTo(x, y);
}
starShape.closePath();

const starGeometry = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.16,
  bevelEnabled: true,
  bevelSize: 0.045,
  bevelThickness: 0.045,
  bevelSegments: 1,
});
starGeometry.center();

const star = add(root, starGeometry, gold, [0, 1.22, 0], [-0.18, 0.38, 0.08]);
star.scale.setScalar(0.95);

// 两颗小星屑。
for (const [x, y, z, scale] of [
  [-1.02, 1.04, 0.22, 0.11],
  [0.98, 0.86, -0.16, 0.075],
]) {
  add(
    root,
    new THREE.OctahedronGeometry(scale, 0),
    cream,
    [x, y, z],
    [0.3, 0.5, 0.2],
  );
}

const exporter = new GLTFExporter();
exporter.parse(
  scene,
  (result) => {
    const buffer = Buffer.from(result);
    writeFileSync(
      new URL(
        '../../GameStudioDesign/assets/models/brand-book.glb',
        import.meta.url,
      ),
      buffer,
    );
    console.log(`wrote brand-book.glb (${buffer.length} bytes)`);
  },
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
  { binary: true, onlyVisible: true },
);
