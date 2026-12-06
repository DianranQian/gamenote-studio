import { expect, test } from '@playwright/test';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';
import { readFixtureFile } from './fixtures';

async function addUiNode(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: 'UI 布局' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(box!.x + box!.width * 0.52, box!.y + box!.height * 0.52);
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: 'UI 布局设计器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('UI 布局：元素编辑', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('添加、拖动、缩放、嵌套并保存元素', async ({ page }) => {
    const editor = await addUiNode(page);

    // 新节点先按模板生成元素树，打开即可编辑。
    await expect(editor.locator('.ui-el').first()).toBeVisible();
    await expect(editor.locator('.ui-layer-row').first()).toContainText('侧栏');

    // 添加一个容器并改名字。
    await editor.getByTitle('添加容器').click();
    const nameField = editor
      .locator('.ui-prop-field')
      .filter({ hasText: /^名称/ })
      .locator('input');
    await nameField.fill('主卡片');
    await expect(editor.locator('.ui-layer-row', { hasText: '主卡片' })).toHaveCount(1);

    // 添加一个文本元素，拖进主卡片。
    await editor.getByTitle('添加文本').click();
    const textField = editor
      .locator('.ui-prop-field')
      .filter({ hasText: /^文本/ })
      .locator('input');
    await textField.fill('标题文字');
    const textEl = editor.locator('.ui-el.is-selected').first();
    const cardEl = editor.locator('.ui-el[data-ui-id]').filter({ has: page.locator('.ui-el') }).last();
    const textBox = await textEl.boundingBox();
    const cardBox = await cardEl.boundingBox();
    await page.mouse.move(textBox!.x + 10, textBox!.y + 10);
    await page.mouse.down();
    await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2, { steps: 8 });
    await page.mouse.up();

    const parentSelect = editor
      .locator('.ui-prop-field')
      .filter({ hasText: /^父级/ })
      .locator('select');
    await expect(parentSelect.locator('option:checked')).toContainText('主卡片');

    // 主卡片改成竖排自动布局，子元素按顺序排列。
    await editor.locator('.ui-layer-row', { hasText: '主卡片' }).click();
    await editor.getByRole('button', { name: '竖排' }).click();

    // 缩放选中的容器。
    const before = await editor
      .locator('.ui-prop-field')
      .filter({ hasText: /^宽/ })
      .locator('input')
      .inputValue();
    const handle = editor.locator('.ui-el.is-selected .ui-el-handle.handle-se');
    const handleBox = await handle.boundingBox();
    await page.mouse.move(handleBox!.x + 4, handleBox!.y + 4);
    await page.mouse.down();
    await page.mouse.move(handleBox!.x + 60, handleBox!.y + 40, { steps: 6 });
    await page.mouse.up();
    const after = await editor
      .locator('.ui-prop-field')
      .filter({ hasText: /^宽/ })
      .locator('input')
      .inputValue();
    expect(Number(after)).toBeGreaterThan(Number(before));

    // 切到手机舞台后一键适配：根元素都应该落在舞台范围内。
    await editor
      .locator('.ui-side-left')
      .getByRole('button', { name: '手机' })
      .click();
    await editor.getByTitle('把元素整体缩放到当前舞台内').click();
    const stageBox = await editor.locator('.ui-stage').boundingBox();
    for (const element of await editor.locator('.ui-stage > .ui-el').all()) {
      const box = await element.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(stageBox!.x - 1);
      expect(box!.y).toBeGreaterThanOrEqual(stageBox!.y - 1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(
        stageBox!.x + stageBox!.width + 1,
      );
      expect(box!.y + box!.height).toBeLessThanOrEqual(
        stageBox!.y + stageBox!.height + 1,
      );
    }

    // 保存后写回画布，元素树应该出现在节点数据里。
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    // 画布上的节点预览也换成元素渲染，而不是旧模板。
    await expect(
      page.locator('.react-flow__node-ui .ui-el').first(),
    ).toBeVisible();
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const ui = findCanvasNode(canvas, 'ui');
    expect(ui).toBeTruthy();
    const data = await readNodeData(page, ui!);
    const elements = data.elements as {
      name: string;
      parentId?: string;
      layout: string;
    }[];
    expect(elements.length).toBeGreaterThan(10);
    const card = elements.find((element) => element.name === '主卡片');
    expect(card?.layout).toBe('column');
    expect(elements.some((element) => element.text === '标题文字')).toBe(true);
  });

  test('多选对齐和组件预设', async ({ page }) => {
    const editor = await addUiNode(page);

    // 多选两个卡片并左对齐。
    await editor.locator('.ui-layer-row', { hasText: '卡片 1' }).click();
    await editor
      .locator('.ui-layer-row', { hasText: '卡片 2' })
      .click({ modifiers: ['Shift'] });
    await editor.getByTitle('左对齐').click();

    // 把当前元素存成组件，再从列表套用。
    await editor.locator('.ui-preset input').fill('我的组件');
    await editor.getByTitle('把当前元素保存为可复用组件').click();
    await expect(editor.locator('.ui-preset-apply', { hasText: '我的组件' })).toBeVisible();

    // 删掉一个图层后，套用组件能重新生成整棵树。
    await editor.locator('.ui-layer-row', { hasText: '侧栏' }).click();
    await page.keyboard.press('Delete');
    const countBefore = await editor.locator('.ui-layer-row').count();
    await editor.locator('.ui-preset-apply', { hasText: '我的组件' }).click();
    expect(await editor.locator('.ui-layer-row').count()).not.toBe(countBefore - 1);

    // 关闭编辑器：未保存时先确认。
    page.once('dialog', (dialog) => void dialog.dismiss());
    await editor.getByRole('button', { name: '取消' }).click();
    await expect(editor).toBeVisible();
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
  });
});
