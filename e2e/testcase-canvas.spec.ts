import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addTestCase(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '测试用例' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '测试用例编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('测试用例：步骤与执行状态', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('模板生成步骤、标记结果并保存', async ({ page }) => {
    const editor = await addTestCase(page);
    const canvas = editor.locator('.testcase-canvas');
    await expect(canvas).toBeVisible();

    // 模板一键生成步骤。
    await canvas.getByRole('button', { name: '功能测试' }).click();
    const stepRows = canvas.locator(
      '.testcase-step-row:not(.testcase-step-head)',
    );
    await expect(stepRows).toHaveCount(3);
    await expect(canvas).toContainText('已通过 0/3');

    // 第一条标记通过，进度更新。
    await stepRows.first().locator('.testcase-step-status').click();
    await expect(canvas).toContainText('已通过 1/3');

    // 改第一条操作文字，再加一步。
    await stepRows.first().locator('input').first().fill('打开主菜单');
    await canvas.getByRole('button', { name: '添加步骤' }).click();
    await expect(stepRows).toHaveCount(4);

    // 整体状态改为失败。
    await canvas.locator('.testcase-status select').selectOption('failed');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const testcase = findCanvasNode(parsed, 'testcase');
    expect(testcase).toBeTruthy();
    const data = await readNodeData(page, testcase!);
    const steps = data.steps as { action: string; status?: string }[];
    expect(steps).toHaveLength(4);
    expect(steps[0].action).toBe('打开主菜单');
    expect(steps[0].status).toBe('passed');
    expect(data.status).toBe('failed');
  });
});
