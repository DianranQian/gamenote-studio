import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { expectCanvasSaved, openSampleProject, readNodeData } from './helpers';

test.describe('评论气泡节点', () => {
  test('放置、编辑并保存回画布', async ({ page }) => {
    await openSampleProject(page);

    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ has: page.locator('strong', { hasText: '评论' }) })
      .first()
      .click();
    await expect(page.locator('.placement-layer')).toBeVisible();

    const canvas = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      canvas!.x + canvas!.width * 0.42,
      canvas!.y + canvas!.height * 0.55,
    );

    const bubble = page.locator('.comment-node').first();
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveClass(/comment-node/);

    await bubble.locator('.comment-body').dblclick();
    const input = bubble.locator('.comment-input');
    await expect(input).toBeVisible();
    await input.fill('这一段的节奏太快，建议拆成两场。');
    await input.press('Control+Enter');
    await expect(bubble.locator('.comment-body')).toContainText(
      '这一段的节奏太快',
    );

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvasJson = JSON.parse(raw as string);
    const node = canvasJson.nodes.find(
      (entry: { type?: string }) => entry.type === 'comment',
    );
    expect(node).toBeTruthy();
    const data = await readNodeData(page, node, 'text');
    expect(data.text).toBe('这一段的节奏太快，建议拆成两场。');
    expect(typeof data.author).toBe('string');
  });
});
