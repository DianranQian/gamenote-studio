import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildNodeContentFiles,
  contentFormatForNode,
  contentPathFor,
  readContentMarker,
} from '../src/lib/node-file-paths.ts';
import { hydrateNodeContents } from '../src/lib/node-files.ts';
import type { AppNode } from '../src/types.ts';

const node = (id: string, type: string, data: Record<string, unknown>): AppNode =>
  ({
    id,
    type,
    position: { x: 0, y: 0 },
    data,
  }) as unknown as AppNode;

function fileMap(files: { path: string; text: string }[]): Map<string, string> {
  return new Map(files.map((file) => [file.path, file.text]));
}

describe('节点内容文件化', () => {
  it('标题文字存成 nodes/heading/<标题>.txt 短文本', () => {
    const heading = node('h1', 'heading', {
      text: '第一章 · 资源与引用',
      size: 'l',
      align: 'left',
    });
    assert.equal(contentFormatForNode(heading), 'txt');

    const { files, nodes } = buildNodeContentFiles([heading], true);
    assert.deepEqual(files.map((file) => file.path), [
      'nodes/heading/第一章 · 资源与引用.txt',
    ]);
    assert.equal(fileMap(files).get(files[0].path), '第一章 · 资源与引用\n');

    // 正文搬走，排版信息留在画布。
    const data = nodes[0].data as Record<string, unknown>;
    assert.equal(data.text, undefined);
    assert.equal(data.size, 'l');
    assert.deepEqual(data.__content, {
      path: 'nodes/heading/第一章 · 资源与引用.txt',
      format: 'txt',
    });
  });

  it('文本节点按类型进 nodes/text/，仍是 Markdown', () => {
    const text = node('t1', 'text', { title: '开场白', body: '正文' });
    const { files } = buildNodeContentFiles([text], true);
    assert.deepEqual(files.map((file) => file.path), [
      'nodes/text/开场白.md',
    ]);
    assert.equal(fileMap(files).get('nodes/text/开场白.md'), '正文\n');
  });

  it('便签和评论用正文首行命名，也用类型目录', () => {
    const note = node('n1', 'note', { text: '待办：补音效\n第二行' });
    const { files } = buildNodeContentFiles([note], true);
    assert.deepEqual(files.map((file) => file.path), [
      'nodes/note/待办：补音效.md',
    ]);
  });

  it('结构化节点整份数据进 nodes/<类型>/<标题>.json', () => {
    const level = node('l1', 'level2d', {
      label: '工作台布局草图',
      rows: ['####'],
    });
    const { files, nodes } = buildNodeContentFiles([level], true);
    const map = fileMap(files);
    const path = 'nodes/level2d/工作台布局草图.json';

    assert.ok(map.has(path));
    const parsed = JSON.parse(map.get(path)!) as Record<string, unknown>;
    assert.equal(parsed.label, '工作台布局草图');
    assert.deepEqual(parsed.rows, ['####']);
    assert.deepEqual(nodes[0].data, {
      __content: { path, format: 'json' },
    });
  });

  it('同名节点落到同一目录的不同文件，不会互相覆盖', () => {
    const a = node('a', 'text', { title: '物品卡', body: 'A' });
    const b = node('b', 'text', { title: '物品卡', body: 'B' });
    const { files } = buildNodeContentFiles([a, b], true);
    const paths = files.map((file) => file.path);

    assert.deepEqual(paths, [
      'nodes/text/物品卡.md',
      'nodes/text/物品卡-2.md',
    ]);
    assert.equal(new Set(paths).size, paths.length);
  });

  it('不同类型可以同名，各自待在自己的目录里', () => {
    const a = node('a', 'text', { title: '关卡', body: 'A' });
    const b = node('b', 'level2d', { label: '关卡' });
    const { files } = buildNodeContentFiles([a, b], true);
    assert.deepEqual(files.map((file) => file.path).sort(), [
      'nodes/level2d/关卡.json',
      'nodes/text/关卡.md',
    ]);
  });

  it('读回时短文本、Markdown、结构化数据都能还原', async () => {
    const input = [
      node('h', 'heading', { text: '开场白', size: 'm' }),
      node('t', 'text', { title: '正文', body: '第一段' }),
      node('l', 'level2d', { label: '草图', rows: ['####'] }),
    ];
    const { nodes, files } = buildNodeContentFiles(input, true);
    const map = fileMap(files);

    const hydrated = await hydrateNodeContents(
      nodes,
      async (path) => map.get(path) ?? null,
    );

    assert.equal((hydrated[0].data as Record<string, unknown>).text, '开场白');
    assert.equal((hydrated[0].data as Record<string, unknown>).size, 'm');
    assert.equal((hydrated[1].data as Record<string, unknown>).body, '第一段');
    assert.equal((hydrated[2].data as Record<string, unknown>).label, '草图');
    assert.deepEqual((hydrated[2].data as Record<string, unknown>).rows, ['####']);
    // 引用标记不进运行时数据。
    for (const item of hydrated) {
      assert.equal((item.data as Record<string, unknown>).__content, undefined);
    }
  });

  it('内容文件缺失时保留画布里的元数据，不丢节点', async () => {
    const input = [node('h', 'heading', { text: '标题', size: 'xl' })];
    const { nodes } = buildNodeContentFiles(input, true);

    const hydrated = await hydrateNodeContents(nodes, async () => null);
    assert.equal((hydrated[0].data as Record<string, unknown>).size, 'xl');
    assert.equal(readContentMarker(hydrated[0]), null);
  });

  it('关闭文件化时全部内联，不产生任何文件', () => {
    const text = node('t', 'text', { title: '留在画布', body: '正文' });
    const { nodes, files } = buildNodeContentFiles([text], false);
    assert.equal(files.length, 0);
    assert.equal((nodes[0].data as Record<string, unknown>).body, '正文');
    assert.equal(readContentMarker(nodes[0]), null);
  });

  it('引用项目文件的节点不生成内容副本', () => {
    const markdown = node('m', 'markdown', {
      source: '# 产品愿景',
      ref: { path: 'docs/产品愿景.md' },
    });
    const { files, nodes } = buildNodeContentFiles([markdown], true);
    assert.equal(files.length, 0);
    assert.equal(readContentMarker(nodes[0]), null);
  });

  it('已经带引用的节点沿用旧路径，改标题也不漂移', () => {
    const existing = node('h', 'heading', {
      text: '新标题',
      __content: { path: 'nodes/heading/旧标题.txt', format: 'txt' },
    });
    assert.equal(
      contentPathFor(existing, 'txt', new Set()),
      'nodes/heading/旧标题.txt',
    );
  });
});
