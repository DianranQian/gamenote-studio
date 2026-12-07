import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { openSampleProject } from './helpers';

/** 资源库里的改名、移动和删除，以及磁盘上真的跟着变。 */
test.describe('资源库文件操作', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
    if (!(await page.locator('.project-panel').isVisible())) {
      await page.getByTitle('项目资源').click();
    }
  });

  /** 展开一个根级文件夹并返回它的行。 */
  async function folder(page: import('@playwright/test').Page, name: string) {
    const row = page.locator('.asset-row.folder', { hasText: name }).first();
    if ((await row.getAttribute('title')) && !(await row.locator('svg').first().getAttribute('data-open'))) {
      await row.click();
    }
    return row;
  }

  test('改名后磁盘路径跟着变，旧文件消失', async ({ page }) => {
    await folder(page, 'notes');
    const row = page.locator('.asset-row.file', { hasText: '设计原则.txt' });
    await expect(row).toHaveCount(1);

    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept('notes/设计原则-改名.txt'));
    await row.locator('.asset-action:not(.asset-delete)').click();

    await expect(
      page.locator('.asset-row.file', { hasText: '设计原则-改名.txt' }),
    ).toHaveCount(1);
    await expect(
      page.locator('.asset-row.file', { hasText: '设计原则.txt' }),
    ).toHaveCount(0);
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeNull();
    expect(
      await readFixtureFile(page, 'notes/设计原则-改名.txt'),
    ).toBeTruthy();
  });

  test('移动到别的文件夹，内容不变', async ({ page }) => {
    const before = await readFixtureFile(page, 'docs/产品愿景.md');
    await folder(page, 'notes');
    const row = page.locator('.asset-row.file', { hasText: '产品愿景.md' });
    await expect(row).toHaveCount(1);

    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept('notes/产品愿景.md'));
    await row.locator('.asset-action:not(.asset-delete)').click();

    await expect(
      page.locator('.asset-row.file', { hasText: '产品愿景.md' }),
    ).toHaveCount(1);
    expect(await readFixtureFile(page, 'docs/产品愿景.md')).toBeNull();
    expect(await readFixtureFile(page, 'notes/产品愿景.md')).toBe(before);
  });

  test('删除文件需要确认，确认后从磁盘移除', async ({ page }) => {
    await folder(page, 'notes');
    const row = page.locator('.asset-row.file', { hasText: '设计原则.txt' });

    // 取消时什么都不动。
    await row.hover();
    page.once('dialog', (dialog) => void dialog.dismiss());
    await row.locator('.asset-delete').click();
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeTruthy();

    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept());
    await row.locator('.asset-delete').click();
    await expect(row).toHaveCount(0);
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeNull();
  });

  test('不合法的路径被拒绝，文件原样保留', async ({ page }) => {
    await folder(page, 'notes');
    const row = page.locator('.asset-row.file', { hasText: '设计原则.txt' });
    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept('../逃出去.txt'));
    await row.locator('.asset-action:not(.asset-delete)').click();

    await expect(
      page.locator('.asset-row.file', { hasText: '设计原则.txt' }),
    ).toHaveCount(1);
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeTruthy();
  });
});
