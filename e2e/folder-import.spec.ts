import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { openSampleProject } from './helpers';

test.describe('导入真实代码文件夹', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('复制进项目并跳过缓存目录', async ({ page }) => {
    // 在 OPFS 里造一个“代码工程”，并让文件夹选择器返回它。
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const source = await root.getDirectoryHandle('code-source', {
        create: true,
      });
      const write = async (path: string, text: string) => {
        const parts = path.split('/');
        const name = parts.pop() as string;
        let directory = source;
        for (const part of parts) {
          directory = await directory.getDirectoryHandle(part, {
            create: true,
          });
        }
        const handle = await directory.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
      };
      await write('src/main.ts', 'export const hp = 100;\n');
      await write('README.md', '# 我的游戏代码\n');
      await write('node_modules/pkg/index.js', 'module.exports = 1;\n');
      await write('.git/config', '[core]\n');
      Object.defineProperty(window, 'showDirectoryPicker', {
        configurable: true,
        value: async () => source,
      });
    });

    if (!(await page.locator('.project-panel').isVisible())) {
      await page.getByTitle('项目资源').click();
    }
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByTitle('导入文件夹到项目').click();

    await expect(page.locator('.toast')).toContainText('已导入');
    await expect(page.locator('.project-panel')).toContainText('code-source');
    await expect(page.locator('.project-panel')).toContainText('README.md');

    expect(await readFixtureFile(page, 'code-source/src/main.ts')).toBe(
      'export const hp = 100;\n',
    );
    expect(await readFixtureFile(page, 'code-source/node_modules/pkg/index.js')).toBeNull();
    expect(await readFixtureFile(page, 'code-source/.git/config')).toBeNull();
  });
});
