import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addCharacter(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '角色卡' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '角色卡编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('角色卡：所见即所得', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('双击卡片改数值、改名分区、换头像并保存', async ({ page }) => {
    const editor = await addCharacter(page);
    const card = editor.locator('.character-card');
    await expect(card).toBeVisible();

    // 双击生命值 100，就地改成 150。
    const lifeRow = card.locator('.character-row', { hasText: '生命' }).first();
    await expect(lifeRow.locator('.character-row-value')).toHaveText('100');
    await lifeRow.locator('.character-row-value').dblclick();
    const inline = card.locator('.character-inline-input');
    await inline.fill('150');
    await inline.press('Enter');
    await expect(lifeRow.locator('.character-row-value')).toHaveText('150');

    // 双击分区名改成「基础属性」。
    const section = card.locator('.character-section').first();
    await section.locator('header strong').dblclick();
    await card.locator('.character-inline-input').fill('基础属性');
    await card.locator('.character-inline-input').press('Enter');
    await expect(section.locator('header strong')).toHaveText('基础属性');

    // 加一行字段。
    const rowCount = await section.locator('.character-row').count();
    await section.locator('.character-add-row').click();
    await expect(section.locator('.character-row')).toHaveCount(rowCount + 1);

    // 上传头像。
    await card.locator('input[type="file"]').setInputFiles({
      name: 'avatar.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="4" fill="#cf755e"/></svg>',
      ),
    });
    await expect(card.locator('.character-avatar img')).toBeVisible();

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const character = findCanvasNode(parsed, 'character');
    expect(character).toBeTruthy();
    const data = await readNodeData(page, character!);
    const sections = data.sections as {
      label: string;
      rows: { label: string; value: string }[];
    }[];
    expect(sections[0].label).toBe('基础属性');
    expect(
      sections[0].rows.find((row) => row.label === '生命')?.value,
    ).toBe('150');
    expect(String(data.avatar)).toContain('data:image/svg');
  });
});
