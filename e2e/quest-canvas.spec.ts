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

test.describe('任务卡：卡片内编辑与关联', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('就地改名、切状态、加前置并勾选目标', async ({ page }) => {
    await addNode(page, '任务卡');
    await addNode(page, '任务卡');
    await page.locator('.react-flow__node-quest').first().dblclick();
    const editor = page.getByRole('dialog', { name: '任务编辑器' });
    await expect(editor).toBeVisible();
    const card = editor.locator('.quest-card');
    await expect(card).toBeVisible();

    // 双击标题就地修改。
    await card.locator('.character-card-title strong').dblclick();
    const inline = card.locator('.character-inline-input');
    await inline.fill('主线任务');
    await inline.press('Enter');
    await expect(card.locator('.character-card-title strong')).toHaveText(
      '主线任务',
    );

    // 状态切到已完成。
    await card.locator('.quest-status select').selectOption('done');

    // 前置任务从同画布的另一张任务卡里选。
    await card.locator('.quest-prereq-list select').selectOption({ index: 1 });
    await expect(card.locator('.quest-prereq-chip')).toHaveCount(1);

    // 勾选第一个目标，进度变成满值。
    const objective = card.locator('.objective-row').first();
    const checkbox = objective.locator('input[type="checkbox"]');
    if (!(await checkbox.isChecked())) {
      await checkbox.check();
    }
    await expect(objective.locator('.character-row-value')).toContainText('/');

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const parsed = JSON.parse(raw as string);
    const quest = findCanvasNode(parsed, 'quest');
    expect(quest).toBeTruthy();
    const data = await readNodeData(page, quest!);
    expect(data.title).toBe('主线任务');
    expect(data.questStatus).toBe('done');
    expect((data.questPrereqs as string[]).length).toBe(1);
  });
});
