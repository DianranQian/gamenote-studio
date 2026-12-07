import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function placeNode(page: import('@playwright/test').Page, label: string) {
  await page.getByTitle(/打开节点库/).first().click();
  await page
    .locator('.node-library-item')
    .filter({ hasText: new RegExp(`^${label}`) })
    .first()
    .click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.5,
    box!.y + box!.height * 0.5,
  );
}

test.describe('节点库拖拽与自定义模板', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('从节点库直接拖到画布生成节点', async ({ page }) => {
    await expect(page.locator('.react-flow__node')).toHaveCount(16);
    await page.getByTitle(/打开节点库/).first().click();
    const item = page
      .locator('.node-library-item')
      .filter({ hasText: /^文本/ })
      .first();
    // 用原生拖拽事件模拟从资源库拖到画布。
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    await item.dispatchEvent('dragstart', { dataTransfer });
    const canvas = page.locator('.canvas-wrap');
    const box = await canvas.boundingBox();
    const point = {
      clientX: box!.x + box!.width * 0.5,
      clientY: box!.y + box!.height * 0.5,
    };
    await canvas.dispatchEvent('dragover', { dataTransfer, ...point });
    await canvas.dispatchEvent('drop', { dataTransfer, ...point });
    await item.dispatchEvent('dragend', { dataTransfer });
    await expect(page.locator('.react-flow__node')).toHaveCount(17);
  });

  test('自定义模组的字段支持类型与下拉选项', async ({ page }) => {
    await placeNode(page, '自定义模组');
    await page.locator('.react-flow__node').last().dblclick();
    const editor = page.getByRole('dialog', { name: '自定义模组编辑器' });
    const card = editor.locator('.profile-card');
    await expect(card).toBeVisible();

    // 选中第一个分区，添加一个下拉字段。
    await editor.locator('.structured-item-main').first().click();
    await editor
      .locator('.structured-extras-head')
      .getByRole('button', { name: '添加' })
      .click();
    const row = editor.locator('.structured-extras-row').last();
    await row.locator('input').first().fill('等级');
    await row.locator('select').selectOption('select');
    await row.locator('.structured-extras-options').fill('S, A, B');

    // 中间卡片立刻变成下拉框，并能选值。
    const cardSelect = card.locator('.profile-row-select').last();
    await expect(cardSelect).toBeVisible();
    await cardSelect.selectOption('A');

    // 保存后重新打开，类型、选项和值都还在。
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.locator('.react-flow__node').last().dblclick();
    const reopened = page.getByRole('dialog', { name: '自定义模组编辑器' });
    await reopened.locator('.structured-item-main').first().click();
    const savedRow = reopened.locator('.structured-extras-row').last();
    await expect(savedRow.locator('select')).toHaveValue('select');
    await expect(savedRow.locator('.structured-extras-options')).toHaveValue(
      'S, A, B',
    );
    await expect(
      reopened.locator('.profile-card .profile-row-select').last(),
    ).toHaveValue('A');
  });

  test('自定义模组可以存成模板并一键套用', async ({ page }) => {
    await placeNode(page, '自定义模组');
    await page.locator('.react-flow__node').last().dblclick();
    const editor = page.getByRole('dialog', { name: '自定义模组编辑器' });
    await expect(editor).toBeVisible();
    const sectionCount = await editor.locator('.structured-item-main').count();
    expect(sectionCount).toBeGreaterThan(0);

    // 存模板。
    const bar = editor.locator('.custom-template-bar');
    await bar.locator('input').fill('打怪掉落');
    await bar.getByRole('button', { name: '存为模板' }).click();
    await expect(
      bar.locator('.custom-template-chip', { hasText: '打怪掉落' }),
    ).toHaveCount(1);

    // 先删光现有分区，再套模板恢复。
    for (let guard = 0; guard < 20; guard += 1) {
      const remove = editor.locator('.structured-item-remove').first();
      if ((await editor.locator('.structured-item-remove').count()) === 0) {
        break;
      }
      await remove.click();
    }
    await expect(editor.locator('.structured-item-main')).toHaveCount(0);
    await bar
      .locator('.custom-template-chip', { hasText: '打怪掉落' })
      .getByRole('button')
      .first()
      .click();
    await expect(editor.locator('.structured-item-main')).toHaveCount(
      sectionCount,
    );

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const custom = findCanvasNode(parsed, 'custom');
    expect(custom).toBeTruthy();
    const data = await readNodeData(page, custom!);
    expect((data.sections as unknown[]).length).toBe(sectionCount);
  });
});
