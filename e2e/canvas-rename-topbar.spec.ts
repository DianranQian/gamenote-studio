import { expect, test } from '@playwright/test';
import { readFixtureFile, waitForFixtureFile } from './fixtures';
import {
  createCanvasAndOpen,
  openCanvasFromSwitcher,
  openSampleProject,
  openSideNav,
} from './helpers';

/**
 * 顶栏画布名是唯一的改名入口：
 * 双击 → 就地编辑 → Enter 落盘。普通画布改文件名，入口画布改文件内标题。
 */
test.describe('顶栏画布名改名', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('双击当前画布名改名：磁盘文件跟着换，状态栏同步', async ({ page }) => {
    await createCanvasAndOpen(page);
    const prompt = page.getByRole('dialog', { name: '新建画布' });
    await prompt.getByPlaceholder('画布名称').fill('改名前');
    await prompt.getByRole('button', { name: '创建' }).click();
    await expect(page.locator('.topbar-title-text')).toContainText('改名前');
    await expect(page.locator('.statusbar')).toContainText('0 个节点');

    // 双击标题进入编辑。
    await page.locator('.topbar-title-text').dblclick();
    const input = page.locator('.topbar-title-input');
    await expect(input).toBeVisible();
    await input.fill('改名后');
    await input.press('Enter');

    await expect(page.locator('.topbar-title-text')).toContainText('改名后');
    await expect(page.locator('.statusbar')).toContainText('改名后');

    // 磁盘上换成了新文件名，旧文件不再存在，内容也落盘了。
    await expect
      .poll(async () => {
        const raw = await readFixtureFile(page, 'canvases/改名后.gnote.json');
        return raw ? JSON.parse(raw).title : null;
      })
      .toBe('改名后');
    expect(await readFixtureFile(page, 'canvases/改名前.gnote.json')).toBeNull();
  });

  test('Esc 取消编辑，不改名字', async ({ page }) => {
    await createCanvasAndOpen(page);
    const prompt = page.getByRole('dialog', { name: '新建画布' });
    await prompt.getByPlaceholder('画布名称').fill('别改我');
    await prompt.getByRole('button', { name: '创建' }).click();
    await expect(page.locator('.topbar-title-text')).toContainText('别改我');

    await page.locator('.topbar-title-text').dblclick();
    const input = page.locator('.topbar-title-input');
    await input.fill('改了但取消');
    await input.press('Escape');

    await expect(page.locator('.topbar-title-text')).toContainText('别改我');
    expect(await waitForFixtureFile(page, 'canvases/别改我.gnote.json')).toBeTruthy();
    expect(await readFixtureFile(page, 'canvases/改了但取消.gnote.json')).toBeNull();
  });

  test('入口画布改名写进文件标题，文件名保持不变', async ({ page }) => {
    const title = page.locator('.topbar-title-text');
    const before = (await title.textContent())?.trim() ?? '';
    expect(before).toBe('项目总览');

    await title.dblclick();
    const input = page.locator('.topbar-title-input');
    await input.fill('项目总览（改）');
    await input.press('Enter');

    await expect(title).toContainText('项目总览（改）');

    // 画布树里也是新标题。
    await openSideNav(page, '场景');
    await expect(page.locator('.side-nav .canvas-panel')).toContainText(
      '项目总览（改）',
    );

    // 入口画布文件名固定，改的是文件内标题。
    await page.getByTitle('保存到项目文件夹').click();
    await expect
      .poll(async () => {
        const raw = await readFixtureFile(page, 'canvas.gnote.json');
        return raw ? JSON.parse(raw).title : null;
      })
      .toBe('项目总览（改）');

    // 切走再切回来，标题还在。
    await openCanvasFromSwitcher(page, '项目总览（改）');
    await expect(page.locator('.topbar-title-text')).toContainText(
      '项目总览（改）',
    );
  });
});
