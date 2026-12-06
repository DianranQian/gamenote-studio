import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addWorldMap(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '世界地图' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '世界地图编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('世界地图：可拖拽的地图画布', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('拖动标记、双击新建、导入底图并保存', async ({ page }) => {
    const editor = await addWorldMap(page);
    const canvas = editor.locator('.world-map-canvas');
    const markers = canvas.locator('.world-map-marker');
    const count = await markers.count();
    expect(count).toBeGreaterThan(2);

    // 拖动第一个标记，右侧百分比同步变化。
    const first = markers.first();
    const box = await first.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      box!.x + box!.width / 2 + 90,
      box!.y + box!.height / 2 + 40,
      { steps: 8 },
    );
    await page.mouse.up();
    const xField = editor.locator('input[data-field="x"]');
    await expect(xField).toHaveValue(/[1-9]/);

    // 双击空白处新建地点，并同步选中左侧列表。
    const viewport = canvas.locator('.world-map-viewport');
    const viewBox = await viewport.boundingBox();
    await page.mouse.dblclick(
      viewBox!.x + viewBox!.width * 0.1,
      viewBox!.y + viewBox!.height * 0.1,
    );
    await expect(markers).toHaveCount(count + 1);
    await expect(
      editor.locator('.structured-item-main[aria-selected="true"]'),
    ).toContainText('新地点');

    // 导入 SVG 底图。
    await canvas.locator('input[type="file"]').setInputFiles({
      name: 'map.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#eee"/></svg>',
      ),
    });
    await expect(canvas.locator('.world-map-base')).toBeVisible();

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const map = findCanvasNode(parsed, 'worldmap');
    expect(map).toBeTruthy();
    const data = await readNodeData(page, map!);
    expect((data.regions as unknown[]).length).toBe(count + 1);
    expect(String(data.mapImage)).toContain('data:image/svg');
  });
});
