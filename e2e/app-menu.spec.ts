import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

/**
 * 原生菜单栏在 Windows / Linux 上已移除，文件 / 编辑 / 视图 / 帮助
 * 全部收进顶栏的应用菜单。这里验证菜单真的能打开面板、弹关于框。
 */
test.describe('应用菜单', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('包含四组菜单，并能执行命令', async ({ page }) => {
    const openMenu = async () => {
      await page.locator('.app-menu-button').click();
      const menu = page.getByRole('menu', { name: '应用菜单' });
      await expect(menu).toBeVisible();
      return menu;
    };

    let menu = await openMenu();
    for (const group of ['文件', '编辑', '视图', '帮助']) {
      await expect(
        menu.locator('.app-menu-group-title', { hasText: group }),
      ).toHaveCount(1);
    }

    // 文件 → 项目管理：打开项目管理面板。
    await menu.getByRole('menuitem', { name: '项目管理' }).click();
    await expect(page.locator('.manager-backdrop')).toBeVisible();
    await page.getByTitle('关闭项目管理').click();
    await expect(page.locator('.manager-backdrop')).toHaveCount(0);

    // 帮助 → 关于：应用内弹窗，不再用系统消息框。
    menu = await openMenu();
    await menu.getByRole('menuitem', { name: '关于游戏手记' }).click();
    const about = page.getByRole('dialog', { name: '关于游戏手记' });
    await expect(about).toBeVisible();
    await expect(about).toContainText('GameNote Studio');
    await about.getByRole('button', { name: '关闭' }).click();
    await expect(about).toHaveCount(0);

    // 视图 → 项目面板：切换资源面板的显示。
    const panel = page.locator('.project-panel');
    const before = await panel.count();
    menu = await openMenu();
    await menu.getByRole('menuitem', { name: '项目面板' }).click();
    await expect(panel).toHaveCount(before ? 0 : 1);
  });
});
