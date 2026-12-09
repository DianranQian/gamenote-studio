import { expect, test } from '@playwright/test';
import { clickTopbarMenu, openSampleProject } from './helpers';

/**
 * 用假的桌面桥接模拟 Electron 原生菜单和文件唤起。
 * Web 端本身没有这些事件，所以测试只验证渲染进程这一侧的分发。
 */
test.describe('桌面菜单与文件关联', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const menuListeners = new Set<(command: string) => void>();
      const fileListeners = new Set<(request: unknown) => void>();
      const savedExports: string[] = [];
      const target = window as unknown as {
        gamenote: unknown;
        __gamenoteDesktop: unknown;
      };
      target.gamenote = {
        isDesktop: true,
        platform: 'linux',
        onMenuCommand(callback: (command: string) => void) {
          menuListeners.add(callback);
          return () => menuListeners.delete(callback);
        },
        onOpenProjectFile(callback: (request: unknown) => void) {
          fileListeners.add(callback);
          return () => fileListeners.delete(callback);
        },
        setMenuLanguage() {},
        saveExport(payload: { fileName: string }) {
          savedExports.push(payload.fileName);
          return Promise.resolve({
            canceled: false,
            path: `/tmp/gamenote-export/${payload.fileName}`,
          });
        },
        getAppInfo() {
          return Promise.resolve({ version: '0.1.0', platform: 'linux' });
        },
        openExternal() {
          return Promise.resolve(true);
        },
      };
      target.__gamenoteDesktop = {
        savedExports,
        emitMenu(command: string) {
          for (const callback of menuListeners) callback(command);
        },
        emitOpenFile(request: unknown) {
          for (const callback of fileListeners) callback(request);
        },
      };
    });
  });

  test('原生菜单命令复用页面里的面板与保存逻辑', async ({ page }) => {
    await openSampleProject(page);

    await page.evaluate(() =>
      (
        window as unknown as {
          __gamenoteDesktop: { emitMenu: (command: string) => void };
        }
      ).__gamenoteDesktop.emitMenu('file:manager'),
    );
    await expect(page.locator('.manager-backdrop')).toBeVisible();
    await page.getByTitle('关闭项目管理').click();
    await expect(page.locator('.manager-backdrop')).toHaveCount(0);

    await page.evaluate(() =>
      (
        window as unknown as {
          __gamenoteDesktop: { emitMenu: (command: string) => void };
        }
      ).__gamenoteDesktop.emitMenu('view:settings'),
    );
    await expect(page.locator('.settings-backdrop')).toBeVisible();
    await page.getByTitle('关闭设置').click();
    await expect(page.locator('.settings-backdrop')).toHaveCount(0);
  });

  test('已知文件夹唤起的画布会打开对应项目', async ({ page }) => {
    await openSampleProject(page);
    await expect(page.locator('.toast')).toHaveCount(0);

    await page.evaluate(() =>
      (
        window as unknown as {
          __gamenoteDesktop: { emitOpenFile: (request: unknown) => void };
        }
      ).__gamenoteDesktop.emitOpenFile({
        path: '/tmp/fixture-project/canvas.gnote.json',
        fileName: 'canvas.gnote.json',
        name: 'fixture-project',
      }),
    );

    await expect(page.locator('.react-flow__node')).toHaveCount(16);
    await expect(page.locator('.toast')).toHaveCount(0);
  });

  test('更新偏好持久化', async ({ page }) => {
    await openSampleProject(page);
    await clickTopbarMenu(page, '设置');
    await expect(page.locator('.settings-panel')).toBeVisible();

    const toggle = page
      .locator('.setting-row')
      .filter({ hasText: '自动检查更新' })
      .locator('input');
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
    await page.getByRole('button', { name: '测试版', exact: true }).click();
    await expect(page.getByText('v0.1.0')).toBeVisible();

    await page.getByTitle('关闭设置').click();
    await page.reload();
    await clickTopbarMenu(page, '设置');
    await expect(
      page
        .locator('.setting-row')
        .filter({ hasText: '自动检查更新' })
        .locator('input'),
    ).not.toBeChecked();
    await expect(
      page.getByRole('button', { name: '测试版', exact: true }),
    ).toHaveClass(/active/);
  });

  test('桌面端导出走原生保存对话框', async ({ page }) => {
    await openSampleProject(page);
    await clickTopbarMenu(page, /^导出画布$/);
    await expect(page.locator('.export-panel')).toBeVisible();
    await page.locator('.export-format', { hasText: 'PNG' }).click();
    await page.locator('.export-actions .primary-button').click();
    await expect(page.locator('.export-panel')).toHaveCount(0);

    const saved = await page.evaluate(
      () =>
        (
          window as unknown as {
            __gamenoteDesktop: { savedExports: string[] };
          }
        ).__gamenoteDesktop.savedExports,
    );
    expect(saved.some((name) => name.endsWith('.png'))).toBe(true);
  });

  test('顶栏在宽屏下不溢出，项目名完整显示在状态栏', async ({ page }) => {
    await openSampleProject(page);

    for (const width of [1280, 1680, 1920]) {
      await page.setViewportSize({ width, height: 900 });

      // 顶栏极简后任何宽度都不该出现横向溢出。
      const bar = await page.locator('.topbar').evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth + 1);

      // 项目名和画布名在底部状态栏，宽度够读。
      const nameBox = await page.locator('.statusbar-project').boundingBox();
      expect(nameBox?.width ?? 0).toBeGreaterThanOrEqual(40);
      await expect(page.locator('.statusbar-project')).not.toHaveText('');
    }
  });

  test('未知文件夹唤起的画布会提示先接入项目', async ({ page }) => {
    await openSampleProject(page);

    // 等生成画布时的提示条退场，避免它把后面的提示覆盖掉。
    await expect(page.locator('.toast')).toHaveCount(0);

    await page.evaluate(() =>
      (
        window as unknown as {
          __gamenoteDesktop: { emitOpenFile: (request: unknown) => void };
        }
      ).__gamenoteDesktop.emitOpenFile({
        path: '/tmp/not-connected/canvas.gnote.json',
        fileName: 'canvas.gnote.json',
        name: 'not-connected',
      }),
    );

    await expect(page.locator('.toast')).toContainText(
      '未找到「not-connected」对应的项目',
    );
  });
});
