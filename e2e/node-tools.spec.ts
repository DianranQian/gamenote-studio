import { expect, test, type Download } from '@playwright/test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';
import { parse as parseYaml } from 'yaml';

async function addNode(page: import('@playwright/test').Page, label: string) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: label }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  const created = page.locator('.react-flow__node').last();
  await created.dblclick();
  return created;
}

async function saveCanvas(page: import('@playwright/test').Page) {
  await page.getByTitle('保存到项目文件夹').click();
  await expect(page.locator('.statusbar')).toContainText(
    /已保存到画布|已写入内容文件/,
  );
  const raw = await readFixtureFile(page, 'canvas.gnote.json');
  return JSON.parse(raw as string) as { nodes: { type?: string; data: Record<string, unknown> }[] };
}

async function downloadText(download: Download): Promise<string> {
  const target = await download.path();
  return readFile(target!, 'utf8');
}

test.describe('节点工具：数据表 / 曲线 / 结构图 / 音频', () => {
  let dir: string;

  test.beforeEach(async ({ page }) => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'gamenote-node-tools-'));
    await openSampleProject(page);
  });

  test.afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('数据表可以导入 CSV、导出 CSV 并写回节点', async ({ page }) => {
    await addNode(page, '数据表');
    const editor = page.getByRole('dialog', { name: '数据表编辑器' });
    await expect(editor).toBeVisible();

    const csv = path.join(dir, 'balance.csv');
    await writeFile(csv, '角色,攻击,防御\n史莱姆,3,1\n石像鬼,8,6\n');
    await editor.locator('input[type="file"]').setInputFiles(csv);

    await expect(editor.locator('[data-col-header="0"]')).toHaveValue('角色');
    await expect(editor.locator('[data-col-header="2"]')).toHaveValue('防御');
    await expect(editor.locator('[data-cell="1-0"]')).toHaveValue('石像鬼');
    await expect(editor.locator('[data-cell="0-1"]')).toHaveValue('3');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByTitle('导出 CSV').click(),
    ]);
    const exported = await downloadText(download);
    expect(exported).toContain('角色,攻击,防御');
    expect(exported).toContain('石像鬼,8,6');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    const canvas = await saveCanvas(page);
    const table = findCanvasNode(canvas, 'datatable');
    expect(table).toBeTruthy();
    const data = await readNodeData(page, table!);
    expect(data.columns).toEqual(['角色', '攻击', '防御']);
    expect((data.rows as string[][])[1]).toEqual(['石像鬼', '8', '6']);
  });

  test('数值曲线可以用 mathjs 表达式生成采样点', async ({ page }) => {
    await addNode(page, '数值曲线');
    const editor = page.getByRole('dialog', { name: '游戏设计节点编辑器' });
    await expect(editor).toBeVisible();

    await editor
      .getByPlaceholder('x * (1 - x / 100)')
      .fill('sqrt(x) * 10');
    await editor.getByLabel('横轴最小值').fill('0');
    await editor.getByLabel('横轴最大值').fill('100');
    await editor.getByRole('button', { name: '求值并生成曲线' }).click();
    // 第一个采样点是 sqrt(0)*10，最后一个是 sqrt(100)*10。
    const values = editor.locator('.formula-value-grid input');
    await expect(values.first()).toHaveValue('0');
    await expect(values.last()).toHaveValue('100');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    const canvas = await saveCanvas(page);
    const formula = findCanvasNode(canvas, 'formula');
    expect(formula).toBeTruthy();
    const data = await readNodeData(page, formula!);
    expect(data.expression).toBe('sqrt(x) * 10');
    expect((data.values as number[])[0]).toBe(0);
    expect((data.values as number[]).at(-1)).toBe(100);
  });

  test('结构图可以导出 / 导入 YAML 并自动排布', async ({ page }) => {
    await addNode(page, '架构图');
    const editor = page.getByRole('dialog', { name: '架构图编辑器' });
    await expect(editor).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByTitle('导出为 YAML').click(),
    ]);
    const yaml = parseYaml(await downloadText(download)) as {
      items?: { label?: string }[];
    };
    expect(yaml.items?.length).toBeGreaterThan(0);

    const file = path.join(dir, 'flow.yaml');
    await writeFile(
      file,
      [
        'title: 导入后的架构',
        'items:',
        '  - id: a',
        '    label: 开始',
        '    kind: start',
        '    x: 20',
        '    y: 20',
        '  - id: b',
        '    label: 结算',
        '    kind: end',
        '    x: 80',
        '    y: 70',
        'links:',
        '  - id: l1',
        '    from: a',
        '    to: b',
        '    label: 完成',
      ].join('\n'),
    );
    const input = editor.locator('input[type="file"]');
    await input.setInputFiles(file);
    await expect(editor.locator('.structured-item', { hasText: '开始' })).toBeVisible();
    await expect(editor.locator('.structured-item', { hasText: '结算' })).toBeVisible();

    await editor.getByTitle('自动排布节点').click();
    const xs = await editor.locator('.structured-item').evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).textContent ?? ''),
    );
    expect(xs.join(' ')).toContain('开始');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    const canvas = await saveCanvas(page);
    const flow = findCanvasNode(canvas, 'architecture');
    expect(flow).toBeTruthy();
    const data = await readNodeData(page, flow!);
    expect((data.items as { label: string }[]).map((item) => item.label)).toEqual([
      '开始',
      '结算',
    ]);
  });

  test('视频节点可以打开剪辑器并保存播放设置', async ({ page }) => {
    const node = page.locator('.react-flow__node-video').first();
    await expect(node).toBeVisible();
    await expect(node.getByTitle('剪辑视频')).toBeVisible({ timeout: 20_000 });
    await node.getByTitle('剪辑视频').click();

    const editor = page.getByRole('dialog', { name: '视频编辑器' });
    await expect(editor).toBeVisible();
    await expect(editor.getByTitle('把当前时间设为入点')).toBeVisible();
    await expect(editor.getByTitle('循环播放')).toBeVisible();
    await editor.getByTitle('循环播放').click();
    await editor.getByRole('button', { name: '保存剪辑' }).click();
    await expect(editor).toHaveCount(0);

    const canvas = await saveCanvas(page);
    const video = findCanvasNode(canvas, 'video');
    expect(video).toBeTruthy();
    const data = await readNodeData(page, video!);
    expect(data.loop).toBe(true);
  });

  test('音频节点可以打开波形、框选片段并保存剪辑点', async ({ page }) => {
    const node = page.locator('.react-flow__node-audio').first();
    await expect(node).toBeVisible();
    await expect(node.getByTitle('剪辑音频')).toBeVisible({ timeout: 20_000 });
    await node.dblclick();

    const editor = page.getByRole('dialog', { name: '音频编辑器' });
    await expect(editor).toBeVisible();
    await expect(editor.locator('.audio-play')).toBeEnabled({ timeout: 20_000 });

    const seek = editor.locator('.audio-seek');
    const moveTo = async (fraction: number) => {
      await seek.evaluate((element, value) => {
        const input = element as HTMLInputElement;
        const next = String(Number(input.max) * value);
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )?.set;
        setter?.call(input, next);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, fraction);
      await expect(seek).not.toHaveValue('0');
    };

    await moveTo(0.25);
    await editor.getByTitle('把当前时间设为入点').click();
    await moveTo(0.75);
    await editor.getByTitle('把当前时间设为出点').click();
    await expect(editor.locator('.audio-editor-selection')).toContainText('剪辑片段');

    await editor.getByRole('button', { name: '保存剪辑' }).click();
    await expect(editor).toHaveCount(0);
    const canvas = await saveCanvas(page);
    const audio = findCanvasNode(canvas, 'audio');
    expect(audio).toBeTruthy();
    const data = await readNodeData(page, audio!);
    expect(data.trimStart as number).toBeGreaterThan(0);
    expect(data.trimEnd as number).toBeGreaterThan(data.trimStart as number);
  });
});
