import { expect, test } from '@playwright/test';
import { openProjectMenu, openSampleProject } from './helpers';

test.describe('最近项目', () => {
  test('打开项目后记录最近时间，刷新后仍然保留', async ({ page }) => {
    await openSampleProject(page);

    const menu = await openProjectMenu(page);
    await menu.getByTitle('项目管理').click();
    const item = page.locator('.manager-item').first();
    await expect(item).toBeVisible();
    await expect(item.locator('.manager-recent')).toContainText('最近打开');

    await page.reload();
    const reopened = await openProjectMenu(page);
    await reopened.getByTitle('项目管理').click();
    await expect(
      page.locator('.manager-item').first().locator('.manager-recent'),
    ).toContainText('最近打开');
  });
});
