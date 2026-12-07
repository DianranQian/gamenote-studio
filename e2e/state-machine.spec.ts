import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addStateMachine(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '状态机' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '状态机编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('状态机：可交互画布', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('拖动状态、手动拉线并填写转移条件', async ({ page }) => {
    const editor = await addStateMachine(page);
    await expect(editor.locator('.diagram-canvas-node')).toHaveCount(5);
    await expect(editor.locator('.diagram-canvas-link')).toHaveCount(6);

    // 拖动「待机」状态，百分比坐标写回数据。
    const idle = editor.locator('.diagram-canvas-node', { hasText: '待机' });
    const before = await idle.boundingBox();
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
    const after = await idle.boundingBox();
    expect(Math.abs(after!.x - before!.x)).toBeGreaterThan(30);

    // 从「移动」拉线到「死亡」，连线后直接输入转移条件。
    const move = editor.locator('.diagram-canvas-node', { hasText: '移动' });
    await move.hover();
    const port = await move.locator('.port-right').boundingBox();
    const death = editor.locator('.diagram-canvas-node', { hasText: '死亡' });
    const deathBox = await death.boundingBox();
    await page.mouse.move(port!.x + port!.width / 2, port!.y + port!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      deathBox!.x + deathBox!.width / 2,
      deathBox!.y + deathBox!.height / 2,
      { steps: 10 },
    );
    await page.mouse.up();
    await expect(editor.locator('.diagram-canvas-link')).toHaveCount(7);

    const labelInput = editor.getByPlaceholder('转移条件');
    await expect(labelInput).toBeVisible();
    await expect(labelInput).toBeFocused();
    await labelInput.fill('逃跑');
    // 连线气泡是内联编辑：回车提交后再去改节点名。
    await labelInput.press('Enter');

    // 双击节点改名。
    const moveNode = editor
      .locator('.diagram-canvas-node', { hasText: '移动' })
      .first();
    await moveNode.dblclick();
    const nodeInline = editor.locator(
      '.diagram-canvas-node .canvas-inline-input',
    );
    await nodeInline.fill('移动状态');
    await nodeInline.press('Enter');
    await expect(
      editor.locator('.diagram-canvas-node', { hasText: '移动状态' }),
    ).toHaveCount(1);

    // 双击连线文字改关系。
    const relationLabel = editor
      .locator('.diagram-edge-label-group', { hasText: '攻击键' })
      .first();
    await relationLabel.dispatchEvent('dblclick');
    const linkInline = editor.locator(
      'foreignObject .canvas-inline-input',
    );
    await linkInline.fill('普攻');
    await linkInline.press('Enter');
    await expect(
      editor.locator('.diagram-edge-label-group', { hasText: '普攻' }),
    ).toHaveCount(1);

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const machine = findCanvasNode(canvas, 'statemachine');
    expect(machine).toBeTruthy();
    const data = await readNodeData(page, machine!);
    const items = data.items as { id: string; label: string; x: number }[];
    const links = data.links as { from: string; to: string; label?: string }[];
    expect(links).toHaveLength(7);
    const moveItem = items.find((item) => item.label === '移动状态');
    const deathItem = items.find((item) => item.label === '死亡');
    expect(
      links.some(
        (link) =>
          link.from === moveItem!.id &&
          link.to === deathItem!.id &&
          link.label === '逃跑',
      ),
    ).toBe(true);
    const idleItem = items.find((item) => item.label === '待机');
    expect(idleItem!.x).not.toBe(12);
  });
});
