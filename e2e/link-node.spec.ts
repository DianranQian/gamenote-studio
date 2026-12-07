import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject } from './helpers';

test.describe('网址链接节点', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('从节点库放置、编辑标题和网址并保存', async ({ page }) => {
    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ hasText: /^网址链接/ })
      .first()
      .click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      box!.x + box!.width * 0.5,
      box!.y + box!.height * 0.5,
    );

    const node = page.locator('.react-flow__node-link').first();
    await expect(node).toBeVisible();

    // 网址默认是只读文本，双击才变成输入框。
    await expect(node.locator('.link-url-input')).toHaveCount(0);
    await node.locator('.link-url-text').dblclick();
    await node.locator('.link-url-input').fill('example.com/abc');
    await node.locator('.link-url-input').press('Enter');
    await expect(node.locator('.link-url-input')).toHaveCount(0);
    await expect(node.locator('.link-url-text')).toHaveText('example.com/abc');

    await node.locator('.link-title-input').fill('示例站点');
    await expect(node.locator('.link-domain-copy span')).toHaveText(
      'example.com',
    );
    await expect(node.locator('.link-avatar')).toHaveText('E');

    // 双击卡片直接打开链接（URL 行里只保留复制按钮）。
    await expect(node.locator('.link-url-row .link-mini')).toHaveCount(1);
    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      node.locator('.link-avatar').dblclick(),
    ]);
    await popup
      .waitForURL(/example\.com/, { timeout: 5000 })
      .catch(() => {});
    expect(popup.url()).toContain('example.com');
    await popup.close();

    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const link = findCanvasNode(parsed, 'link');
    expect(link).toBeTruthy();
    expect(link!.data.title).toBe('示例站点');
    expect(link!.data.url).toBe('example.com/abc');
  });
});
