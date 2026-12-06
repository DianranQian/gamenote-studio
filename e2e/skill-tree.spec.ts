import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addSkillTree(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '技能树' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '技能树编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('技能树：无限层级画布', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('平移缩放、增删层级、拖拽换层并建立前置连线', async ({ page }) => {
    const editor = await addSkillTree(page);
    const viewport = editor.locator('.design-canvas-viewport');
    await expect(viewport).toBeVisible();
    await expect(editor.locator('.skill-node')).toHaveCount(5);

    // 把「火焰箭」从起点拖到第 3 层。
    const fire = editor.locator('.skill-node', { hasText: '火焰箭' });
    await expect(fire).toHaveAttribute('data-tier', '0');
    const fireBox = await fire.boundingBox();
    const targetColumn = await editor
      .locator('.skill-column')
      .nth(2)
      .boundingBox();
    await page.mouse.move(
      fireBox!.x + fireBox!.width / 2,
      fireBox!.y + fireBox!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      targetColumn!.x + targetColumn!.width / 2,
      targetColumn!.y + 80,
      { steps: 10 },
    );
    await page.mouse.up();
    await expect(fire).toHaveAttribute('data-tier', '2');

    // 从「火焰箭」右侧锚点拖到「冰霜新星」，生成前置连线。
    await fire.hover();
    const anchor = await fire.locator('.skill-node-anchor').boundingBox();
    const frost = editor.locator('.skill-node', { hasText: '冰霜新星' });
    const frostBox = await frost.boundingBox();
    await page.mouse.move(
      anchor!.x + anchor!.width / 2,
      anchor!.y + anchor!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      frostBox!.x + frostBox!.width / 2,
      frostBox!.y + frostBox!.height / 2,
      { steps: 10 },
    );
    await page.mouse.up();
    await expect(editor.locator('.skill-link:not(.is-draft)')).toHaveCount(1);

    // 双击技能节点就地改名。
    await frost.dblclick();
    const inline = editor.locator('.skill-node .canvas-inline-input');
    await inline.fill('寒冰新星');
    await inline.press('Enter');
    await expect(
      editor.locator('.skill-node', { hasText: '寒冰新星' }),
    ).toHaveCount(1);

    // 普通滚轮平移。
    const world = editor.locator('.design-canvas-world');
    const beforePan = await world.evaluate((el) => el.style.transform);
    const viewBox = await viewport.boundingBox();
    await page.mouse.move(
      viewBox!.x + viewBox!.width / 2,
      viewBox!.y + viewBox!.height / 2,
    );
    await page.mouse.wheel(0, 120);
    await expect
      .poll(() => world.evaluate((el) => el.style.transform))
      .not.toBe(beforePan);

    // Ctrl + 滚轮缩放。
    const beforeZoom = await world.evaluate((el) => el.style.transform);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -240);
    await page.keyboard.up('Control');
    await expect
      .poll(() => world.evaluate((el) => el.style.transform))
      .not.toBe(beforeZoom);
    await expect(editor.locator('.design-zoom-value')).not.toHaveText('100%');

    // 增加一层：列数 +1；删掉又回到原来的列数。
    const columns = await editor.locator('.skill-column').count();
    await editor.getByTitle('添加一层').click();
    await expect(editor.locator('.skill-column')).toHaveCount(columns + 1);
    await editor.getByTitle('删除最后一层').click();
    await expect(editor.locator('.skill-column')).toHaveCount(columns);

    // 保存后写进画布数据。
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const tree = findCanvasNode(canvas, 'skilltree');
    expect(tree).toBeTruthy();
    const data = await readNodeData(page, tree!);
    const skills = data.skills as {
      id: string;
      name: string;
      tier: number;
      requires?: string[];
    }[];
    const dragged = skills.find((skill) => skill.name === '火焰箭');
    expect(dragged?.tier).toBe(2);
    const dependent = skills.find((skill) => skill.name === '寒冰新星');
    expect(dependent?.requires).toContain(dragged!.id);
  });
});
