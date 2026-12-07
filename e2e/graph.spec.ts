import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

/**
 * 关系图谱：把当前画布的节点、[[引用]] 和画布连线画成一张图，
 * 点节点能跳回画布。孤立节点会单独统计。
 */
test.describe('关系图谱', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  async function addText(
    page: import('@playwright/test').Page,
    title: string,
    body: string,
    ratio: number,
  ) {
    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ hasText: /^文本/ })
      .first()
      .click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(box!.x + box!.width * ratio, box!.y + box!.height * 0.5);

    const node = page.locator('.react-flow__node-text').last();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '文本编辑器' });
    await editor.getByPlaceholder('标题').fill(title);
    await editor.getByPlaceholder('写下正文……').fill(body);
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
  }

  test('图谱显示节点与引用边，点节点能跳回画布', async ({ page }) => {
    await addText(page, '图谱甲', '指向 [[图谱乙]]。', 0.35);
    await addText(page, '图谱乙', '被指向的节点。', 0.62);

    await page.getByTitle('关系图谱').click();
    const panel = page.getByRole('dialog', { name: '关系图谱' });
    await expect(panel).toBeVisible();
    await expect(panel.locator('.graph-node', { hasText: '图谱甲' })).toBeVisible();
    await expect(panel.locator('.graph-node', { hasText: '图谱乙' })).toBeVisible();
    // 至少一条虚线引用边。
    await expect(panel.locator('.graph-edge.kind-reference').first()).toBeVisible();

    await panel.locator('.graph-node', { hasText: '图谱乙' }).click();
    await expect(panel).toHaveCount(0);
    await expect(
      page.locator('.react-flow__node-text.selected'),
    ).toContainText('图谱乙');
  });

  test('按模块筛选图谱节点', async ({ page }) => {
    await page.getByTitle('关系图谱').click();
    const panel = page.getByRole('dialog', { name: '关系图谱' });
    await expect(panel).toBeVisible();

    const total = await panel.locator('.graph-node').count();
    expect(total).toBeGreaterThan(0);

    // 只有一个模块时，筛选后节点数不变；换个模块应该变少或不变。
    const filters = panel.locator('.graph-filter');
    await expect(filters.first()).toHaveText(/全部/);
    await filters.nth(1).click();
    const filtered = await panel.locator('.graph-node').count();
    expect(filtered).toBeLessThanOrEqual(total);
  });
});
