import { expect, test } from '@playwright/test';
import {
  readFixtureFile,
  writeFixtureFile,
} from './fixtures';
import { expectCanvasSaved, openSampleProject } from './helpers';

/**
 * P3-1：未知节点先保证不丢数据。
 *
 * 这里模拟一个未来节点包提供的节点类型：当前版本不认识它，
 * 但打开、显示、保存都应该保留原始 type 和 data。
 */
test.describe('节点包基础', () => {
  test('未知节点显示缺少节点包，并原样保存回画布', async ({ page }) => {
    await openSampleProject(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    canvas.nodes.push({
      id: 'future-node',
      type: 'future-pack-node',
      position: { x: 40, y: 40 },
      style: { width: 320, height: 220 },
      data: {
        packId: 'studio.example.future',
        kind: 'timeline-plus',
        schemaVersion: 3,
        title: '未来节点',
        custom: { nested: true, count: 7 },
      },
    });
    await writeFixtureFile(
      page,
      'canvas.gnote.json',
      `${JSON.stringify(canvas, null, 2)}\n`,
    );

    // MCP 入口收在顶栏「更多」菜单里。
    await page.getByTitle(/^更多操作/).click();
    await page.getByRole('menuitem', { name: 'MCP 协作' }).click();
    await expect(page.locator('.mcp-panel')).toBeVisible();
    await page.getByRole('button', { name: '从磁盘载入' }).click();

    await expect(page.locator('.react-flow__node')).toHaveCount(17);
    const missing = page.locator('.missing-node').first();
    await expect(missing).toBeVisible();
    await expect(missing).toContainText(
      'studio.example.future:timeline-plus',
    );

    await page.getByTitle('关闭 MCP 协作').click();
    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const after = JSON.parse(
      (await readFixtureFile(page, 'canvas.gnote.json')) as string,
    );
    const future = after.nodes.find(
      (node: { id?: string }) => node.id === 'future-node',
    );
    expect(future).toBeTruthy();
    expect(future.type).toBe('future-pack-node');
    expect(future.data.custom).toEqual({ nested: true, count: 7 });
    expect(future.data.packId).toBe('studio.example.future');
  });
});

test.describe('声明式节点包', () => {
  test('示例包节点可以放置、编辑并保存回画布', async ({ page }) => {
    await openSampleProject(page);

    await page.getByTitle(/打开节点库/).first().click();
    await page.getByRole('tab', { name: '节点包' }).click();
    await page
      .locator('.node-library-pack-item')
      .filter({ has: page.locator('strong', { hasText: '场景' }) })
      .first()
      .click();
    await expect(page.locator('.placement-layer')).toBeVisible();

    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.5,
      canvasBox!.y + canvasBox!.height * 0.65,
    );
    await page.mouse.down();
    await page.mouse.up();

    const node = page.locator('.pack-node').first();
    await expect(node).toBeVisible();
    await expect(node).toContainText('场景');

    await node.dblclick();
    const editor = page.locator('.pack-editor');
    await expect(editor).toBeVisible();
    await editor.locator('[data-pack-field="purpose"]').fill('让主角第一次看见海。');
    await editor.locator('[data-pack-field="location"]').fill('北岸灯塔');
    await editor.locator('[data-pack-field="mood"]').selectOption('tense');
    await editor
      .locator('[data-pack-field="cast"]')
      .fill('阿岚\n老周');
    await editor.locator('[data-pack-field="wordTarget"]').fill('1200');
    await editor.locator('[data-pack-field="done"]').check();
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const after = JSON.parse(
      (await readFixtureFile(page, 'canvas.gnote.json')) as string,
    );
    const saved = after.nodes.find(
      (entry: { type?: string }) => entry.type === 'packnode',
    );
    expect(saved).toBeTruthy();
    expect(saved.data.packId).toBe('studio.gamenote.writing');
    expect(saved.data.kind).toBe('scene');
    expect(saved.data.fields.purpose).toBe('让主角第一次看见海。');
    expect(saved.data.fields.mood).toBe('tense');
    expect(saved.data.fields.cast).toEqual(['阿岚', '老周']);
    expect(saved.data.fields.wordTarget).toBe(1200);
    expect(saved.data.fields.done).toBe(true);
  });
});
