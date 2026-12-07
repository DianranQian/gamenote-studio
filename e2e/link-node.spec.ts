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
    await node.locator('.link-url-input').fill('example.com/abc');
    await node.locator('.link-title-input').fill('示例站点');
    await expect(node.locator('.link-domain-copy span')).toHaveText(
      'example.com',
    );
    await expect(node.locator('.link-avatar')).toHaveText('E');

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
