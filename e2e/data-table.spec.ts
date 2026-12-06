import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addDataTable(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '数据表' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '数据表编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('数据表：类型、公式与粘贴', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('列类型校验、公式列、Excel 粘贴并保存', async ({ page }) => {
    const editor = await addDataTable(page);
    const firstHeader = editor.locator('[data-col-header="0"]');
    const firstName = await firstHeader.inputValue();

    // 第 1 列设为整数，非法输入立刻红框。
    await editor.getByTitle('列设置').first().click();
    await editor
      .locator('.data-table-settings-grid select')
      .first()
      .selectOption('int');
    // 现有行都改成整数，避免保存时被旧文本数据拦住。
    const integerCells = editor.locator('[data-cell$="-0"]');
    for (let index = 0; index < (await integerCells.count()); index += 1) {
      await integerCells.nth(index).fill(String(index + 1));
    }
    const firstCell = editor.locator('[data-cell="0-0"]');
    await firstCell.fill('abc');
    await expect(firstCell).toHaveClass(/is-invalid/);
    await firstCell.fill('12');
    await expect(firstCell).not.toHaveClass(/is-invalid/);

    // 新增一列公式列，结果自动计算且不可编辑。
    await editor
      .locator('.data-table-toolbar .data-table-add', { hasText: '添加一列' })
      .click();
    await editor.getByTitle('列设置').last().click();
    await editor
      .getByPlaceholder('=[攻击] * [攻速]')
      .fill(`=[${firstName}] * 2`);
    await expect(editor.locator('.data-table-formula-cell').first()).toHaveText(
      '24',
    );

    // 从 Excel 粘贴 2×2 数据。
    await editor.locator('[data-cell="0-1"]').focus();
    await editor.locator('[data-cell="0-1"]').evaluate((element, text) => {
      const transfer = new DataTransfer();
      transfer.setData('text/plain', text);
      element.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData: transfer,
          bubbles: true,
        }),
      );
    }, '1\t2\n3\t4');
    await expect(editor.locator('[data-cell="0-1"]')).toHaveValue('1');
    await expect(editor.locator('[data-cell="0-2"]')).toHaveValue('2');
    await expect(editor.locator('[data-cell="1-1"]')).toHaveValue('3');
    await expect(editor.locator('[data-cell="1-2"]')).toHaveValue('4');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const table = findCanvasNode(canvas, 'datatable');
    expect(table).toBeTruthy();
    const data = await readNodeData(page, table!);
    const meta = data.columnMeta as { type?: string; formula?: string }[];
    expect(meta[0]?.type).toBe('int');
    expect(meta[meta.length - 1]?.formula).toContain('* 2');
    const rows = data.rows as string[][];
    expect(rows[1]?.[1]).toBe('3');
  });
});
