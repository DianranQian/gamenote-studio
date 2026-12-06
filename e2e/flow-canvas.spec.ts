import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import { findCanvasNode, openSampleProject, readNodeData } from './helpers';

async function addFlow(page: import('@playwright/test').Page) {
  await page.getByTitle(/打开节点库/).first().click();
  await page.locator('.node-library-item', { hasText: '流程' }).first().click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * 0.52,
    box!.y + box!.height * 0.52,
  );
  await page.locator('.react-flow__node').last().dblclick();
  const editor = page.getByRole('dialog', { name: '流程图编辑器' });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe('流程图：画布交互', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('拖动节点、手动连线、改分支文字并保存', async ({ page }) => {
    const editor = await addFlow(page);
    await expect(editor.locator('.flow-canvas-node')).toHaveCount(5);
    await expect(editor.locator('.flow-canvas-link')).toHaveCount(4);

    // 拖动「前往遗迹」，坐标写回数据（后面删除的是别的节点，它仍然存在）。
    const start = editor.locator('.flow-canvas-node').nth(1);
    const before = await start.boundingBox();
    await page.mouse.move(
      before!.x + before!.width / 2,
      before!.y + before!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      before!.x + before!.width / 2 + 110,
      before!.y + before!.height / 2 + 40,
      { steps: 8 },
    );
    await page.mouse.up();
    const after = await start.boundingBox();
    expect(Math.abs(after!.x - before!.x)).toBeGreaterThan(40);

    // 从判断节点的右侧圆点拖到「完成任务」，生成一条新分支。
    const decision = editor.locator('.flow-canvas-node', {
      hasText: '找到线索？',
    });
    const decisionId = await decision.getAttribute('data-flow-id');
    await decision.hover();
    const port = await decision.locator('.port-right').boundingBox();
    const target = editor.locator('.flow-canvas-node', {
      hasText: '完成任务',
    });
    const targetId = await target.getAttribute('data-flow-id');
    const targetBox = await target.boundingBox();
    await page.mouse.move(port!.x + port!.width / 2, port!.y + port!.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      targetBox!.x + targetBox!.width / 2,
      targetBox!.y + targetBox!.height / 2,
      { steps: 10 },
    );
    await page.mouse.up();
    await expect(editor.locator('.flow-canvas-link')).toHaveCount(5);
    // 判断节点的新连线自动带上「是」。
    await expect(
      editor.locator('.flow-edge-label-group text').last(),
    ).toHaveText('是');

    // 选中新连线并改分支文字：取路径中点，避免点到被节点盖住的包围盒中心。
    const edgePoint = await editor
      .locator(
        `.flow-canvas-link-hit[data-edge-from="${decisionId}"][data-edge-to="${targetId}"]`,
      )
      .evaluate((element) => {
        const path = element as SVGPathElement;
        const point = path.getPointAtLength(path.getTotalLength() / 2);
        const matrix = path.getScreenCTM();
        const screen = new DOMPoint(point.x, point.y).matrixTransform(matrix!);
        return { x: screen.x, y: screen.y };
      });
    await page.mouse.click(edgePoint.x, edgePoint.y);
    const labelInput = editor.getByPlaceholder('分支文字');
    await expect(labelInput).toBeVisible();
    await labelInput.fill('有线索');
    await expect(
      editor.locator('.flow-edge-label-group text').last(),
    ).toHaveText('有线索');

    // 双击连线文字也能就地改。
    await editor.locator('.flow-edge-label-group').last().dispatchEvent('dblclick');
    const edgeInline = editor.locator('foreignObject .canvas-inline-input');
    await expect(edgeInline).toBeVisible();
    await edgeInline.fill('找到线索');
    await edgeInline.press('Enter');
    await expect(
      editor.locator('.flow-edge-label-group text').last(),
    ).toHaveText('找到线索');

    // 双击节点改名字。
    const renameTarget = editor.locator('.flow-canvas-node', {
      hasText: '前往遗迹',
    });
    await renameTarget.dblclick();
    const nodeInline = editor.locator('.flow-canvas-node .canvas-inline-input');
    await nodeInline.fill('探索遗迹');
    await nodeInline.press('Enter');
    await expect(
      editor.locator('.flow-canvas-node', { hasText: '探索遗迹' }),
    ).toHaveCount(1);

    // 自动整理：节点按拓扑层级重排。
    const beforeArrange = await editor
      .locator('.flow-canvas-node')
      .first()
      .evaluate((element) => (element as HTMLElement).style.left);
    await editor.getByTitle('按连线自动排成倒树枝').click();
    await expect
      .poll(() =>
        editor
          .locator('.flow-canvas-node')
          .first()
          .evaluate((element) => (element as HTMLElement).style.left),
      )
      .not.toBe(beforeArrange);

    // 删除一个节点，连线也随之减少。
    const endNode = editor.locator('.flow-canvas-node', { hasText: '接到委托' });
    await endNode.click();
    await page.keyboard.press('Delete');
    await expect(editor.locator('.flow-canvas-node')).toHaveCount(4);

    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const flow = findCanvasNode(canvas, 'flow');
    expect(flow).toBeTruthy();
    const data = await readNodeData(page, flow!);
    const steps = data.steps as {
      id: string;
      label: string;
      x?: number;
      y?: number;
      next?: { to: string; label?: string }[];
    }[];
    expect(steps).toHaveLength(4);
    const decisionStep = steps.find((step) => step.label === '找到线索？');
    expect(decisionStep?.next?.some((link) => link.label === '找到线索')).toBe(
      true,
    );
    expect(
      steps.some((step) => typeof step.x === 'number' && step.x !== 0),
    ).toBe(true);
  });
});
