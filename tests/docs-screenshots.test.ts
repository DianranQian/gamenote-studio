import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 文档里所有 `![alt](path)` 形式的本地图片引用。 */
function imageRefs(text: string): string[] {
  const refs: string[] = [];
  const pattern = /!\[[^\]]*\]\(([^)\s]+)\)/g;
  for (const match of text.matchAll(pattern)) {
    const target = match[1];
    if (!target || /^https?:\/\//i.test(target)) continue;
    refs.push(target.replace(/^\.\//, ''));
  }
  return refs;
}

function readmeFiles(): string[] {
  return fs
    .readdirSync(root)
    .filter((name) => /^README.*\.md$/i.test(name))
    .map((name) => path.join(root, name));
}

describe('文档截图', () => {
  it('README 引用的图片都存在且不是空文件', () => {
    for (const file of readmeFiles()) {
      const refs = imageRefs(fs.readFileSync(file, 'utf8'));
      assert.ok(
        refs.length > 0,
        `${path.basename(file)} 一张图都没有，检查是不是写坏了`,
      );
      for (const ref of refs) {
        const target = path.join(root, ref);
        assert.ok(
          fs.existsSync(target),
          `${path.basename(file)} 引用了不存在的图片：${ref}`,
        );
        assert.ok(
          fs.statSync(target).size > 1024,
          `${path.basename(file)} 引用的图片是空的：${ref}`,
        );
      }
    }
  });

  it('docs/screenshots 里没有无人引用的孤儿截图', () => {
    const dir = path.join(root, 'docs', 'screenshots');
    const allText = [
      ...readmeFiles(),
      ...fs
        .readdirSync(path.join(root, 'docs'))
        .filter((name) => name.endsWith('.md'))
        .map((name) => path.join(root, 'docs', name)),
    ]
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n');

    for (const name of fs.readdirSync(dir)) {
      if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(name)) continue;
      assert.ok(
        allText.includes(name),
        `docs/screenshots/${name} 没有被任何文档引用，删掉或写进文档`,
      );
    }
  });

  it('GIF 动图控制在 4MB 以内，README 不会拖垮加载', () => {
    const dir = path.join(root, 'docs', 'screenshots');
    for (const name of fs.readdirSync(dir)) {
      if (!name.toLowerCase().endsWith('.gif')) continue;
      const size = fs.statSync(path.join(dir, name)).size;
      assert.ok(
        size <= 4 * 1024 * 1024,
        `${name} 有 ${(size / 1024 / 1024).toFixed(1)}MB，压缩到 4MB 以内`,
      );
    }
  });
});
