import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

test.describe('崩溃恢复', () => {
  test('刷新后恢复未写入项目的改动，并能保存或丢弃', async ({ page }) => {
    await openSampleProject(page);

    // 放一个新节点，只进本机缓存，不写项目。
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '文本' }).first().click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.45,
      canvasBox!.y + canvasBox!.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);
    await expect(page.locator('.statusbar')).toContainText('仅存在本机缓存');

    // 等缓存和恢复标记落盘，再模拟异常退出后的重新打开。
    await page.waitForTimeout(900);
    await page.reload();

    await expect(page.locator('.react-flow__node')).toHaveCount(17);
    await expect(page.locator('.recovery-banner')).toBeVisible();
    await expect(page.locator('.recovery-banner')).toContainText(
      '已恢复上次未保存的画布改动',
    );

    await expect(page.locator('.statusbar-project')).not.toHaveText(
      '未命名工作区',
    );
    await page
      .locator('.recovery-banner')
      .getByRole('button', { name: '保存到项目', exact: true })
      .click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    await expect(page.locator('.recovery-banner')).toHaveCount(0);

    // 保存之后重新打开，不应该再提示恢复。
    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);
    await expect(page.locator('.recovery-banner')).toHaveCount(0);
  });
});
