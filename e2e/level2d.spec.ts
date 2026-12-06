import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { expectCanvasSaved, openSampleProject, readNodeData } from './helpers';

test.describe('2D 关卡：无限地图与图层', () => {
  test('平移缩放、新建图层、绘制并保存', async ({ page }) => {
    await openSampleProject(page);

    const node = page.locator('.react-flow__node-level2d').first();
    await expect(node).toBeVisible();
    await node.dblclick();

    const editor = page.getByRole('dialog', { name: '2D 关卡编辑器' });
    await expect(editor).toBeVisible();
    const viewport = editor.locator('.level-viewport');
    await expect(viewport).toBeVisible();

    // 初始至少有一个图层。
    const layers = editor.locator('.level-layer');
    await expect(layers).toHaveCount(1);

    // 新建第二层后开始画。
    await editor.getByTitle('新建图层').click();
    await expect(layers).toHaveCount(2);

    const box = await viewport.boundingBox();
    const startX = box!.x + box!.width * 0.42;
    const startY = box!.y + box!.height * 0.45;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 84, startY + 36, { steps: 8 });
    await page.mouse.up();

    // 滚轮缩放与空格平移不应报错，也不改变图层数。
    await page.mouse.move(startX, startY);
    await page.mouse.wheel(0, -240);
    await page.keyboard.down('Space');
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 60, startY - 20, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Space');
    await expect(layers).toHaveCount(2);

    await editor.getByRole('button', { name: '保存关卡' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const level = canvas.nodes.find(
      (entry: { type?: string }) => entry.type === 'level2d',
    );
    expect(level).toBeTruthy();
    const data = await readNodeData(page, level);
    const savedLayers = data.layers as
      | { id: string; tiles: Record<string, string> }[]
      | undefined;
    expect(savedLayers).toHaveLength(2);
    const painted = savedLayers!.reduce(
      (count, layer) => count + Object.keys(layer.tiles).length,
      0,
    );
    expect(painted).toBeGreaterThan(0);
  });
});
