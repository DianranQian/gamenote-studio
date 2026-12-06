import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addFormula(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '数值曲线' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '游戏设计节点编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('数值曲线：交互式图表', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('自适应刻度、悬停读数、拖点、加点与多曲线', async ({ page }) => {
    const editor = await addFormula(page);
    const canvas = editor.locator('.formula-canvas');
    await expect(canvas).toBeVisible();

    // Y 轴和 X 轴都有刻度文字。
    expect(await canvas.locator('.formula-axis-label').count()).toBeGreaterThan(4);

    // 悬停显示十字线和读数。
    const plot = canvas.locator('.formula-plot');
    const plotBox = await plot.boundingBox();
    await page.mouse.move(
      plotBox!.x + plotBox!.width * 0.5,
      plotBox!.y + plotBox!.height * 0.5,
    );
    await expect(canvas.locator('.formula-crosshair')).toHaveCount(1);
    await expect(canvas.locator('.formula-tooltip')).toContainText('攻击力');

    // 拖动第一个采样点：表单里的数值同步变化。
    const valueInput = editor.locator('.formula-value-grid input').first();
    const before = await valueInput.inputValue();
    const point = canvas.locator('.formula-point').first();
    const pointBox = await point.boundingBox();
    await page.mouse.move(
      pointBox!.x + pointBox!.width / 2,
      pointBox!.y + pointBox!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      pointBox!.x + pointBox!.width / 2,
      pointBox!.y + pointBox!.height / 2 + 60,
      { steps: 6 },
    );
    await page.mouse.up();
    await expect(valueInput).not.toHaveValue(before);

    // 双击图表插入采样点。
    const pointsBefore = await canvas.locator('.formula-point').count();
    await page.mouse.dblclick(
      plotBox!.x + plotBox!.width * 0.6,
      plotBox!.y + plotBox!.height * 0.5,
    );
    await expect(canvas.locator('.formula-point')).toHaveCount(pointsBefore + 1);

    // 添加一条对比曲线。
    await canvas.locator('.formula-series-add').click();
    await expect(canvas.locator('.formula-series-chip')).toHaveCount(2);
    await expect(
      canvas.locator('.formula-series-chip').nth(1),
    ).toContainText('曲线 2');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const canvasRaw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(canvasRaw as string);
    const formula = findCanvasNode(parsed, 'formula');
    expect(formula).toBeTruthy();
    const data = await readNodeData(page, formula!);
    expect(data.mode).toBe('manual');
    expect((data.series as unknown[]).length).toBe(1);
  });
});
