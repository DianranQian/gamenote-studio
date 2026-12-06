import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

test.describe('图片编辑器', () => {
  test('打开裁剪器、翻转并导出 PNG', async ({ page }) => {
    await openSampleProject(page);

    const node = page.locator('.react-flow__node-image').first();
    await expect(node).toBeVisible();
    await node.dblclick();

    const editor = page.getByRole('dialog', { name: '图片编辑器' });
    await expect(editor).toBeVisible();
    const stage = editor.locator('.image-editor-stage');
    await expect(stage).toBeVisible();
    // Cropper 会在图片上盖一层容器，说明库已经接管。
    await expect(stage.locator('.cropper-container')).toBeVisible();

    await editor.getByRole('button', { name: '水平翻转' }).click();
    await editor.getByRole('button', { name: '右转 90°' }).click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByRole('button', { name: '导出 PNG' }).click(),
    ]);
    expect(download.suggestedFilename().endsWith('.png')).toBe(true);
  });
});
