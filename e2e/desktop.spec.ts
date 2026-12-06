import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

/**
 * 用假的桌面桥接模拟 Electron 原生菜单和文件唤起。
 * Web 端本身没有这些事件，所以测试只验证渲染进程这一侧的分发。
 */
test.describe('桌面菜单与文件关联', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const menuListeners = new Set<(command: string) => void>();
      const fileListeners = new Set<(request: unknown) => void>();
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
      };
      target.__gamenoteDesktop = {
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

  test('未知文件夹唤起的画布会提示先接入项目', async ({ page }) => {    await openSampleProject(page);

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
