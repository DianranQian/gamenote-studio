import { expect, test } from '@playwright/test';
import { openSampleProject } from '../e2e/helpers';

/**
 * 录制 README 首屏的操作动图。
 * 平时不参与测试；需要重新录制时复制到 e2e/ 再运行：
 *   npx playwright test readme-demo.spec.ts
 * 视频落在 test-results/，再用 scripts/readme-demo.sh 转成 GIF。
 */

test.use({
  video: { mode: 'on', size: { width: 1280, height: 800 } },
});

/** 慢速移动，录出来才看得清。 */
async function glide(
  page: import('@playwright/test').Page,
  x: number,
  y: number,
) {
  await page.mouse.move(x, y, { steps: 18 });
  await page.waitForTimeout(260);
}

test('README 操作演示', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSampleProject(page);
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  await page.waitForTimeout(1200);

  const canvas = await page.locator('.canvas-wrap').boundingBox();
  const cx = canvas!.x + canvas!.width / 2;
  const cy = canvas!.y + canvas!.height / 2;

  // 1. 在画布上缓慢平移，展示无限画布。
  await glide(page, cx - 220, cy - 120);
  await page.mouse.down();
  await glide(page, cx - 60, cy - 40);
  await page.mouse.up();
  await page.waitForTimeout(600);

  // 2. 选中一个节点，右侧检查器展开。
  const node = page.locator('.react-flow__node').first();
  const box = await node.boundingBox();
  if (!box) return;
  await glide(page, box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.inspector')).toBeVisible();
  await page.waitForTimeout(1400);

  // 3. 打开节点库，拖一个新节点到画布。
  await page.getByTitle(/打开节点库/).first().click();
  const item = page
    .locator('.node-library-item')
    .filter({ hasText: /^文本/ })
    .first();
  await expect(item).toBeVisible();
  const itemBox = await item.boundingBox();
  if (itemBox) {
    await glide(page, itemBox.x + 30, itemBox.y + itemBox.height / 2);
    await page.mouse.down();
    await glide(page, cx + 60, cy + 90);
    await page.mouse.up();
  }
  await page.waitForTimeout(1200);

  // 4. 打开关系图谱，悬停一个节点看高亮。
  await page.getByTitle('关系图谱').click();
  const panel = page.getByRole('dialog', { name: '关系图谱' });
  await expect(panel).toBeVisible();
  await page.waitForTimeout(900);
  const graphNode = panel.locator('.graph-node').first();
  const graphBox = await graphNode.boundingBox();
  if (graphBox) {
    await glide(
      page,
      graphBox.x + graphBox.width / 2,
      graphBox.y + graphBox.height / 2,
    );
  }
  await page.waitForTimeout(1600);

  // 5. 回到画布收尾。
  await panel.getByRole('button', { name: '返回画布' }).click();
  await page.waitForTimeout(800);
});
