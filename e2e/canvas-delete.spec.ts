import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { openCanvasFromSwitcher, openSampleProject } from './helpers';

test.describe('画布文件管理', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('删除画布文件前先切走，并需要二次确认', async ({ page }) => {
    // 新建一张画布并打开。
    await page.getByTitle('新建一张独立画布并立即打开').click();
    const prompt = page.getByRole('dialog', { name: '新建画布' });
    await prompt.getByPlaceholder('画布名称').fill('要删除的画布');
    await prompt.getByRole('button', { name: '创建' }).click();
    await expect(page.locator('.statusbar')).toContainText('0 个节点');
    const path = 'canvases/要删除的画布.gnote.json';
    expect(await readFixtureFile(page, path)).toBeTruthy();

    // 打开资源库，找到这张画布。
    if (!(await page.locator('.project-panel').isVisible())) {
      await page.getByTitle('项目资源').click();
    }
    // 画布行只显示前缀，后缀 .gnote.json 由软件维护。
    const row = page.locator('.asset-row.canvas-asset', {
      hasText: '要删除的画布',
    });
    await expect(row).toHaveCount(1);

    // 正在看这张画布时不允许删：文件还在，页面也没跳走。
    // 提示条是短暂的，断言持久状态比追 toast 更稳。
    await row.hover();
    await row.locator('.asset-delete').click();
    expect(await readFixtureFile(page, path)).toBeTruthy();
    await expect(page.locator('.statusbar')).toContainText('要删除的画布');

    // 切回总览后再删，确认后真实文件也被删除。
    await openCanvasFromSwitcher(page, '项目总览');
    await expect(page.locator('.react-flow__node')).toHaveCount(16, {
      timeout: 20_000,
    });
    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept());
    await row.locator('.asset-delete').click();
    await expect(page.locator('.toast')).toContainText('已删除「要删除的画布.gnote.json」');
    await expect(row).toHaveCount(0);
    await expect
      .poll(() => readFixtureFile(page, path))
      .toBeNull();
  });
});
