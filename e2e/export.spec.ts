import { expect, test, type Download, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  clickTopbarMenu,
  findCanvasNode,
  openSampleProject,
  readFixtureFile,
  readNodeData,
} from './helpers';

/**
 * 导出与分享（P2-3）。
 *
 * 这里验三件最要紧的事：
 * 1. 七种格式都能真的下载出文件，且文件本身可读（PNG 有 PNG 头、PDF 有 %PDF）；
 * 2. Markdown 保留标题 / 正文 / 来源，JSON 能原样再打开；
 * 3. 只导出选中部分时，范围真的被裁掉。
 */

async function saveDownload(download: Download, dir: string): Promise<string> {
  const target = path.join(dir, download.suggestedFilename());
  await download.saveAs(target);
  return target;
}

/**
 * 读我们导出的 ZIP。
 *
 * 导出器只存储不压缩，本地文件头后面就是原始字节，所以不用拉 zip 库：
 * 按 `PK\x03\x04` 走一遍，读名字长度和内容长度即可。
 */
function unzipStored(bytes: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (bytes.readUInt32LE(offset) !== 0x04034b50) break;
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const size = bytes.readUInt32LE(offset + 18);
    const name = bytes
      .subarray(offset + 30, offset + 30 + nameLength)
      .toString('utf8');
    const start = offset + 30 + nameLength + extraLength;
    files.set(name, bytes.subarray(start, start + size).toString('utf8'));
    offset = start + size;
  }
  return files;
}

async function openExport(page: Page): Promise<void> {
  await clickTopbarMenu(page, /^导出画布$/);
  await expect(page.locator('.export-panel')).toBeVisible();
}

async function exportAs(
  page: Page,
  label: string,
  dir: string,
): Promise<string> {
  if ((await page.locator('.export-panel').count()) === 0) {
    await openExport(page);
  }
  await page.locator('.export-format', { hasText: label }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 45_000 }),
    page.locator('.export-actions .primary-button').click(),
  ]);
  const file = await saveDownload(download, dir);
  // 导出成功后会自动关闭面板。
  await expect(page.locator('.export-panel')).toHaveCount(0);
  return file;
}

test.describe('导出与分享', () => {
  let dir: string;

  test.beforeEach(async ({ page }) => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'gamenote-export-'));
    await openSampleProject(page);
  });

  test.afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('七种格式都能导出成可打开的文件', async ({ page }) => {
    await openExport(page);
    // 默认整张画布，七个格式按钮都在。
    await expect(page.locator('.export-format')).toHaveCount(7);
    await expect(page.locator('.export-preview img')).toBeVisible();

    const png = await exportAs(page, 'PNG 图片', dir);
    const pngBytes = readFileSync(png);
    expect(pngBytes.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect(pngBytes.length).toBeGreaterThan(20_000);

    const pdf = await exportAs(page, 'PDF 文档', dir);
    expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');

    const svg = await exportAs(page, 'SVG 矢量图', dir);
    const svgText = readFileSync(svg, 'utf8');
    expect(svgText).toContain('<svg');
    expect(svgText).toContain('游戏手记');

    const md = await exportAs(page, 'Markdown 文档', dir);
    const mdText = readFileSync(md, 'utf8');
    // 标题、来源、连线三样都要在。
    expect(mdText).toContain('# 项目总览');
    expect(mdText).toContain('来源：`docs/产品愿景.md`');
    expect(mdText).toContain('## 连线关系');

    const json = await exportAs(page, '画布 JSON', dir);
    const parsed = JSON.parse(readFileSync(json, 'utf8')) as {
      format: string;
      nodes: unknown[];
      edges: unknown[];
    };
    expect(parsed.format).toBe('gamenote/canvas');
    expect(parsed.nodes).toHaveLength(16);
    expect(parsed.edges.length).toBeGreaterThan(0);

    const zip = await exportAs(page, '打包 ZIP', dir);
    const zipBytes = readFileSync(zip);
    expect(zipBytes.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(zipBytes.length).toBeGreaterThan(1000);

    // 节点原生格式整张画布导出时也是一个 ZIP。
    const native = await exportAs(page, '节点原生格式', dir);
    expect(readFileSync(native).subarray(0, 2).toString('latin1')).toBe('PK');
  });

  test('只导出选中部分时范围会收窄', async ({ page }) => {
    // 先选中两个节点。
    const cards = page.locator('.react-flow__node');
    await cards.nth(0).click();
    await cards.nth(1).click({ modifiers: ['Control'] });
    await expect(page.locator('.selection-bar')).toBeVisible();

    await openExport(page);
    const selectionScope = page.getByRole('button', { name: /选中部分/ });
    await selectionScope.click();
    await expect(selectionScope).toContainText('2 个节点');
    await expect(page.locator('.export-foot')).toContainText('选中部分');

    const json = await exportAs(page, '画布 JSON', dir);
    const parsed = JSON.parse(readFileSync(json, 'utf8')) as {
      nodes: unknown[];
    };
    expect(parsed.nodes).toHaveLength(2);
  });

  test('导出的画布 JSON 能重新写回项目并原样打开', async ({ page }) => {
    const json = await exportAs(page, '画布 JSON', dir);
    const exported = JSON.parse(readFileSync(json, 'utf8')) as {
      title: string;
      nodes: { id: string }[];
      edges: unknown[];
    };

    // 把导出的文件当成外部编辑写回画布，刷新后应该能读到同样的节点。
    await page.evaluate(
      async ({ text }) => {
        const root = await navigator.storage.getDirectory();
        const project = await root.getDirectoryHandle('fixture-project');
        const handle = await project.getFileHandle('canvas.gnote.json');
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
      },
      { text: readFileSync(json, 'utf8') },
    );

    await page.reload();
    await expect(page.locator('.statusbar')).toContainText(
      `${exported.nodes.length} 个节点`,
      { timeout: 30_000 },
    );
  });

  test('节点原生格式：单个关卡出 .glevel.json，多个节点打包带清单', async ({
    page,
  }) => {
    // 选中一个 2D 关卡节点，单独导出应该直接得到 .glevel.json。
    await page.locator('.react-flow__node-level2d').first().click();
    await openExport(page);
    await page.locator('.export-format', { hasText: '节点原生格式' }).click();
    await page.getByRole('button', { name: /选中部分/ }).click();
    await expect(page.locator('.export-name')).toContainText('glevel.json');

    const [single] = await Promise.all([
      page.waitForEvent('download', { timeout: 45_000 }),
      page.locator('.export-actions .primary-button').click(),
    ]);
    const levelFile = await saveDownload(single, dir);
    expect(levelFile.endsWith('.glevel.json')).toBe(true);
    const payload = JSON.parse(readFileSync(levelFile, 'utf8')) as {
      rows: string[];
      width: number;
      height: number;
    };
    expect(payload.rows.length).toBe(payload.height);
    expect(payload.rows[0].length).toBe(payload.width);

    // 整张画布导出：一个 ZIP，里面有 manifest 和每个节点一份原生格式文件。
    await openExport(page);
    await page.locator('.export-format', { hasText: '节点原生格式' }).click();
    const [bundle] = await Promise.all([
      page.waitForEvent('download', { timeout: 45_000 }),
      page.locator('.export-actions .primary-button').click(),
    ]);
    const zipFile = await saveDownload(bundle, dir);
    const archive = unzipStored(readFileSync(zipFile));
    expect(archive.has('manifest.json')).toBe(true);
    const manifest = JSON.parse(archive.get('manifest.json')!) as {
      nodes: { file: string; source?: string }[];
    };
    expect(manifest.nodes.length).toBe(16);
    // 清单里每条都要能在包里找到对应文件，并且带上来源路径。
    for (const entry of manifest.nodes) {
      expect(archive.has(entry.file)).toBe(true);
    }
    expect(manifest.nodes.some((entry) => entry.source?.endsWith('.md'))).toBe(
      true,
    );
    // 关卡节点按自己的格式落盘。
    expect(
      [...archive.keys()].some((name) => name.endsWith('.glevel.json')),
    ).toBe(true);
    expect([...archive.keys()].some((name) => name.endsWith('.g3d.json'))).toBe(
      true,
    );
    // 媒体节点不能把 base64 塞进导出文件。
    const media = [...archive.entries()].find(([name]) =>
      name.includes('brand-book'),
    );
    if (media) expect(media[1]).not.toContain('base64,');
  });

  test('2D 关卡导出后能重新导入', async ({ page }) => {
    const levelNode = page.locator('.react-flow__node-level2d').first();
    await expect(levelNode).toBeVisible();
    await levelNode.dblclick();

    const editor = page.getByRole('dialog', { name: '2D 关卡编辑器' });
    await expect(editor).toBeVisible();

    // 先涂一格事件，确保导出的是改动后的地图。
    await editor.locator('.level-palette-item', { hasText: '事件 / 记忆' }).click();
    const viewport = await editor.locator('.level-viewport').boundingBox();
    await page.mouse.click(
      viewport!.x + viewport!.width * 0.5,
      viewport!.y + viewport!.height * 0.5,
    );

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByTitle('导出 .glevel.json').click(),
    ]);
    const levelFile = await saveDownload(download, dir);
    const payload = JSON.parse(readFileSync(levelFile, 'utf8')) as {
      rows: string[];
      layers: { tiles: Record<string, string> }[];
    };
    expect(payload.rows.length).toBeGreaterThan(0);
    expect(payload.layers.length).toBeGreaterThan(0);
    const eventCount = payload.layers.reduce(
      (count, layer) =>
        count + Object.values(layer.tiles).filter((char) => char === 'x').length,
      0,
    );
    expect(eventCount).toBeGreaterThan(0);

    // 清空当前图层，再用导出的文件导入，事件格子应该回来。
    page.once('dialog', (dialog) => void dialog.accept());
    await editor.getByTitle('清空当前图层').click();

    page.once('dialog', (dialog) => void dialog.accept());
    await editor.locator('input[type="file"]').setInputFiles(levelFile);
    // 导入是异步读取文件，等编辑器处理完再保存。
    await page.waitForTimeout(600);

    await editor.getByRole('button', { name: '保存关卡' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await page.waitForTimeout(500);
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const level = findCanvasNode(canvas, 'level2d');
    const data = await readNodeData(page, level!);
    // 导入后至少事件格子回来了；layers 是主数据，rows 是兼容预览。
    expect((data.rows as string[]).join('')).toContain('x');
    const layers = data.layers as
      | { tiles: Record<string, string> }[]
      | undefined;
    if (layers) {
      const restored = layers.reduce(
        (count, layer) =>
          count +
          Object.values(layer.tiles).filter((char) => char === 'x').length,
        0,
      );
      expect(restored).toBe(eventCount);
    }
  });
});
