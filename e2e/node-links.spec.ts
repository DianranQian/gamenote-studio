import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

/**
 * [[节点标题]] 引用：正文里写引用，检查器里能看到「引用了 / 被引用」，
 * 点击可以跳到目标节点。引用按节点 id 解析，改名不会断。
 */
test.describe('节点引用与反向引用', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  /** 在画布上新建一个文本节点并写入正文。 */
  async function addText(
    page: import('@playwright/test').Page,
    title: string,
    body: string,
    offsetX = 0,
  ) {
    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ hasText: /^文本/ })
      .first()
      .click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      box!.x + box!.width * (0.35 + offsetX),
      box!.y + box!.height * 0.45,
    );

    const node = page.locator('.react-flow__node-text').last();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '文本编辑器' });
    await expect(editor).toBeVisible();
    await editor.getByPlaceholder('标题').fill(title);
    await editor.getByPlaceholder('写下正文……').fill(body);
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
  }

  test('正文里的 [[标题]] 会出现在检查器，点击能跳到目标', async ({
    page,
  }) => {
    await addText(page, '星辰法杖', '一把传说法杖。', 0);
    await addText(page, '装备总览', '核心武器是 [[星辰法杖]]。', 0.25);

    // 选中「装备总览」，看它引用了谁。
    await page
      .locator('.react-flow__node-text')
      .filter({ hasText: '装备总览' })
      .first()
      .click();
    const panel = page.locator('.inspector');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.inspector-sublabel')).toContainText(['引用了']);
    await expect(
      panel.locator('.link-chip', { hasText: '星辰法杖' }),
    ).toBeVisible();

    // 跳到被引用节点，它应该显示「被引用」。
    await panel.locator('.link-chip', { hasText: '星辰法杖' }).click();
    await expect(
      page.locator('.react-flow__node-text.selected'),
    ).toContainText('星辰法杖');
    await expect(panel.locator('.link-chip.is-incoming')).toHaveText(
      '装备总览',
    );
  });

  test('引用不存在的节点会标成缺失，不会猜成别的节点', async ({ page }) => {
    await addText(page, '待办笔记', '后面要补 [[还没写的系统]]。');

    await page
      .locator('.react-flow__node-text')
      .filter({ hasText: '待办笔记' })
      .first()
      .click();
    const panel = page.locator('.inspector');
    const chip = panel.locator('.link-chip', { hasText: '还没写的系统' });
    await expect(chip).toHaveClass(/is-missing/);
    await expect(chip).toBeDisabled();
  });

  test('改标题后引用自动跟着改写', async ({ page }) => {
    await addText(page, '旧标题', '目标节点。', 0);
    await addText(page, '引用方', '指向 [[旧标题]]。', 0.25);

    // 把目标节点改名。
    await page
      .locator('.react-flow__node-text')
      .filter({ hasText: '旧标题' })
      .first()
      .dblclick();
    const editor = page.getByRole('dialog', { name: '文本编辑器' });
    await editor.getByPlaceholder('标题').fill('新标题');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    // 引用方的正文被同步改成新标题，引用不断。
    await page
      .locator('.react-flow__node-text')
      .filter({ hasText: '引用方' })
      .first()
      .click();
    const chip = page
      .locator('.inspector .link-chip')
      .filter({ hasText: '新标题' });
    await expect(chip).toBeVisible();
    await expect(chip).not.toHaveClass(/is-missing/);
    await expect(
      page.locator('.inspector .link-chip').filter({ hasText: '旧标题' }),
    ).toHaveCount(0);
  });
});
