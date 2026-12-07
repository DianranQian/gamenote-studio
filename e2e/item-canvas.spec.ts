import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

let placement = 0;

async function addNode(page: import('@playwright/test').Page, label: string) {
  await page.getByTitle(/打开节点库/).first().click();
  await page
    .locator('.node-library-item')
    .filter({ hasText: new RegExp(`^${label}`) })
    .first()
    .click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  // 固定错开落点，避免两个节点叠在一起点不到。
  const column = placement % 2;
  const row = Math.floor(placement / 2);
  placement += 1;
  await page.mouse.click(
    box!.x + box!.width * (0.34 + column * 0.3),
    box!.y + box!.height * (0.34 + row * 0.3),
  );
}

test.describe('物品卡：图标、属性与合成槽', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('就地改数值、上传图标并从另一件物品加材料', async ({ page }) => {
    await addNode(page, '物品卡');
    await addNode(page, '物品卡');
    await page.locator('.react-flow__node-item').first().dblclick();
    const editor = page.getByRole('dialog', { name: '物品编辑器' });
    await expect(editor).toBeVisible();
    const card = editor.locator('.item-card');

    // 双击攻击 18 改成 25。
    const attack = card.locator('.character-row', { hasText: '攻击' }).first();
    await attack.locator('.character-row-value').dblclick();
    const inline = card.locator('.character-inline-input');
    await inline.fill('25');
    await inline.press('Enter');
    await expect(attack.locator('.character-row-value')).toHaveText('25');

    // 图标槽位。
    await card.locator('input[type="file"]').setInputFiles({
      name: 'item.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#a27f9b"/></svg>',
      ),
    });
    await expect(card.locator('.item-icon img')).toBeVisible();

    // 合成区从另一件物品下拉添加材料。
    const craftPicker = card.locator('.craft-picker');
    await craftPicker.selectOption({ index: 1 });
    await expect(
      card.locator('.craft-slot', { hasText: '星辉法杖' }),
    ).toHaveCount(1);

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const item = findCanvasNode(parsed, 'item');
    expect(item).toBeTruthy();
    const data = await readNodeData(page, item!);
    expect(String(data.avatar)).toContain('data:image/svg');
    const sections = data.sections as {
      label: string;
      rows: { label: string; value: string }[];
    }[];
    const stats = sections.find((section) => section.label === '数值');
    expect(stats?.rows.find((row) => row.label === '攻击')?.value).toBe('25');
    const craft = sections.find((section) => section.label === '合成');
    expect(craft?.rows.length).toBeGreaterThan(2);
  });
});
