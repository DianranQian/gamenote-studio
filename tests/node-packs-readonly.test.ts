import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/*
 * 节点包的边界：只读、声明式。
 * 包只能描述节点长什么样，写入项目文件必须由核心统一处理。
 * 这里做源码级守卫：以后有人给包加载器加上写盘能力，测试会先挡下来。
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(
  path.join(root, 'src', 'lib', 'node-packs.ts'),
  'utf8',
);

describe('节点包只读边界', () => {
  it('包加载器不引用任何写盘 API', () => {
    const forbidden = [
      'createWritable',
      'getFileHandle',
      'removeEntry',
      'writeProjectText',
      'writeProjectFile',
      'saveProject',
      'localStorage',
      'sessionStorage',
      'fetch(',
      'new Function',
      'eval(',
    ];
    for (const name of forbidden) {
      assert.ok(
        !source.includes(name),
        `node-packs.ts 不应该出现 ${name}：包不能写文件、联网或执行代码`,
      );
    }
  });

  it('包加载器只从 project 模块导入读取函数', () => {
    const imports = [...source.matchAll(/import\s*{([^}]*)}[^;]*from\s*'\.\/project'/g)]
      .flatMap((match) => match[1].split(','))
      .map((name) => name.trim())
      .filter(Boolean);
    for (const name of imports) {
      assert.ok(
        name === 'readProjectText' ||
          name === 'ProjectEntry' ||
          name === 'ProjectFile' ||
          name === 'ProjectFolder',
        `node-packs.ts 从 project 导入了 ${name}，包加载器只应该读取`,
      );
    }
  });

  it('清单里的能力声明是纯文本，没有可执行的权限对象', () => {
    assert.ok(
      source.includes('capabilities: string[]'),
      'capabilities 应该保持为字符串声明',
    );
  });
});
