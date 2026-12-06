import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addTimeline(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '时间线' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '时间线编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('时间线：可直接调整的甘特图', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('拖动条形、拉伸周期、连依赖、今日线并保存', async ({ page }) => {
    const editor = await addTimeline(page);
    const bars = editor.locator('.timeline-bar');
    await expect(bars).toHaveCount(4);
    const namesBefore = await editor.locator('.timeline-row-label').allInnerTexts();

    // 整条右移：开始时间变大。
    const first = await bars.nth(0).boundingBox();
    await page.mouse.move(
      first!.x + first!.width / 2,
      first!.y + first!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      first!.x + first!.width / 2 + 120,
      first!.y + first!.height / 2,
      { steps: 8 },
    );
    await page.mouse.up();

    // 拉右端：周期变长。
    const endHandle = await bars.nth(0).locator('.timeline-bar-handle.at-end').boundingBox();
    await page.mouse.move(endHandle!.x + 3, endHandle!.y + endHandle!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      endHandle!.x + 90,
      endHandle!.y + endHandle!.height / 2,
      { steps: 8 },
    );
    await page.mouse.up();

    // 从第一条的右侧圆点拉依赖到第二条。
    await bars.nth(0).hover();
    const port = await bars.nth(0).locator('.timeline-bar-port').boundingBox();
    const second = await bars.nth(1).boundingBox();
    await page.mouse.move(port!.x + port!.width / 2, port!.y + port!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      second!.x + second!.width / 2,
      second!.y + second!.height / 2,
      { steps: 10 },
    );
    await page.mouse.up();
    await expect(editor.locator('.timeline-link')).toHaveCount(1);

    // 设置起始日期后显示「今天」线。
    const origin = new Date(Date.now() - 14 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    await editor.locator('.timeline-origin input').fill(origin);
    await expect(editor.locator('.timeline-today')).toBeVisible();

    // 拖动第一行标签到第二行，阶段顺序互换。
    const label = await editor.locator('.timeline-row-label').first().boundingBox();
    await page.mouse.move(label!.x + 30, label!.y + label!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      label!.x + 30,
      label!.y + label!.height / 2 + 34,
      { steps: 8 },
    );
    await page.mouse.up();
    const namesAfter = await editor.locator('.timeline-row-label').allInnerTexts();
    expect(namesAfter[0]).toBe(namesBefore[1]);

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const timeline = findCanvasNode(canvas, 'timeline');
    expect(timeline).toBeTruthy();
    const data = await readNodeData(page, timeline!);
    const phases = data.phases as {
      id: string;
      name: string;
      start: number;
      end: number;
      deps?: string[];
    }[];
    expect(phases[0].name).toBe(namesBefore[1]);
    const moved = phases.find((phase) => phase.name === namesBefore[0]);
    expect(moved!.start).toBeGreaterThan(0);
    expect(moved!.end - moved!.start).toBeGreaterThan(4);
    const dependent = phases.find((phase) => phase.name === namesBefore[1]);
    expect(dependent!.deps).toContain(moved!.id);
  });
});
