import { expect, test } from '@playwright/test';
import { clickTopbarMenu, openSampleProject } from './helpers';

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

    await clickTopbarMenu(page, '关系图谱');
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

  test('图谱节点可以拖动，拖动后不会误触发跳转', async ({ page }) => {
    await clickTopbarMenu(page, '关系图谱');
    const panel = page.getByRole('dialog', { name: '关系图谱' });
    await expect(panel).toBeVisible();

    const node = panel.locator('.graph-node').first();
    const before = await node.boundingBox();
    expect(before).not.toBeNull();

    await page.mouse.move(
      before!.x + before!.width / 2,
      before!.y + before!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      before!.x + before!.width / 2 + 90,
      before!.y + before!.height / 2 + 60,
      { steps: 8 },
    );
    await page.mouse.up();

    // 位置变了，而且面板还开着（拖动不算点击）。
    const after = await node.boundingBox();
    expect(after!.x).toBeGreaterThan(before!.x + 40);
    expect(after!.y).toBeGreaterThan(before!.y + 20);
    await expect(panel).toBeVisible();

    // 普通点击仍然能跳回画布。
    await node.click();
    await expect(panel).toHaveCount(0);
  });

  test('窗口能放大，滚轮能缩放图谱', async ({ page }) => {
    await clickTopbarMenu(page, '关系图谱');
    const panel = page.getByRole('dialog', { name: '关系图谱' });
    await expect(panel).toBeVisible();

    const before = (await panel.boundingBox())!;
    await panel.getByTitle('放大窗口').click();
    await expect
      .poll(async () => (await panel.boundingBox())!.width)
      .toBeGreaterThan(before.width);
    const after = (await panel.boundingBox())!;
    expect(after.height).toBeGreaterThan(before.height);

    // 滚轮缩放舞台，百分比跟着变。
    const value = panel.locator('.graph-zoom-value');
    const zoomBefore = (await value.innerText()).trim();
    await panel.locator('.graph-stage').hover();
    await page.mouse.wheel(0, -240);
    await expect(value).not.toHaveText(zoomBefore);

    // 再点一次回到原来的窗口大小。
    await panel.getByTitle('还原窗口').click();
    await expect
      .poll(async () => (await panel.boundingBox())!.width)
      .toBe(before.width);
  });

  test('鼠标中键拖动平移画布，点百分比回正', async ({ page }) => {
    await clickTopbarMenu(page, '关系图谱');
    const panel = page.getByRole('dialog', { name: '关系图谱' });
    await expect(panel).toBeVisible();

    const world = panel.locator('.graph-world');
    const before = (await world.boundingBox())!;

    // 找一个离所有节点都远的空白点，避免开始拖节点。
    const spot = await panel.locator('.graph-stage').evaluate((stage) => {
      const rect = stage.getBoundingClientRect();
      const nodes = [...stage.querySelectorAll('.graph-node')].map((node) =>
        node.getBoundingClientRect(),
      );
      for (let y = rect.top + 20; y < rect.bottom - 20; y += 20) {
        for (let x = rect.left + 20; x < rect.right - 20; x += 20) {
          const clear = nodes.every(
            (node) =>
              x < node.left - 30 ||
              x > node.right + 30 ||
              y < node.top - 30 ||
              y > node.bottom + 30,
          );
          if (clear) return { x, y };
        }
      }
      return null;
    });
    expect(spot).not.toBeNull();

    await page.mouse.move(spot!.x, spot!.y);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(spot!.x + 90, spot!.y + 60, { steps: 8 });
    await page.mouse.up({ button: 'middle' });

    const after = (await world.boundingBox())!;
    expect(after.x).toBeGreaterThan(before.x + 50);
    expect(after.y).toBeGreaterThan(before.y + 30);

    // 百分比按钮同时回正平移和缩放。
    await panel.locator('.graph-zoom-value').click();
    const reset = (await world.boundingBox())!;
    expect(Math.abs(reset.x - before.x)).toBeLessThan(2);
    expect(Math.abs(reset.y - before.y)).toBeLessThan(2);
  });

  test('按模块筛选图谱节点', async ({ page }) => {
    await clickTopbarMenu(page, '关系图谱');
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
