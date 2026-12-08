import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readFixtureFile } from './fixtures';
import {
  expectCanvasSaved,
  findCanvasNode,
  openSampleProject,
  readNodeData,
} from './helpers';

/**
 * 3D 关卡编辑器端到端用例（P2-2 遗留项）。
 *
 * 这里不碰 GPU：只验「打开 → 加对象 → 改名 → 保存 → 写盘 → 刷新后还在」，
 * 渲染本身由 P2-1 的性能用例和手工验收覆盖。
 */
test.describe('3D 关卡', () => {
  test('添加体块、保存后写回节点，刷新后仍在', async ({ page }) => {
    await openSampleProject(page);

    const node = page.locator('.react-flow__node-level3d').first();
    await expect(node).toBeVisible();
    await node.dblclick();

    const editor = page.getByRole('dialog', { name: '3D 关卡编辑器' });
    await expect(editor).toBeVisible();
    await expect(editor.locator('.scene-canvas')).toBeVisible();

    // 原来的示例关卡有体块；点「放置圆柱」再点地面创建。
    const before = await editor.locator('.scene-object').count();
    await editor.getByTitle('放置圆柱').click();
    const sceneBox = await editor.locator('.scene-canvas').boundingBox();
    await page.mouse.click(
      sceneBox!.x + sceneBox!.width * 0.5,
      sceneBox!.y + sceneBox!.height * 0.62,
    );
    await expect(editor.locator('.scene-object')).toHaveCount(before + 1);

    // 改个名字，验证输入框写回节点。
    const nameInput = editor.getByPlaceholder('3D 关卡');
    await nameInput.fill('测试关卡');

    await editor.getByRole('button', { name: '保存关卡' }).click();
    await expect(editor).toHaveCount(0);
    await expect(
      page.locator('.react-flow__node-level3d').first(),
    ).toContainText('测试关卡');

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const level = findCanvasNode(canvas, 'level3d');
    expect(level).toBeTruthy();
    const data = await readNodeData(page, level!);
    expect(data.label).toBe('测试关卡');
    const scene = data.scene as { kind: string }[];
    // 示例关卡原本是方块 / 平面，加了一个圆柱之后至少有圆柱。
    expect(scene.some((object) => object.kind === 'cylinder')).toBe(true);

    // 刷新后从画布文件恢复。
    await page.reload();
    const reopened = page.locator('.react-flow__node-level3d').first();
    await expect(reopened).toContainText('测试关卡', { timeout: 30_000 });
  });

  test('导出 .g3d.json 后能重新导入', async ({ page }) => {
    await openSampleProject(page);

    const node = page.locator('.react-flow__node-level3d').first();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '3D 关卡编辑器' });
    await expect(editor).toBeVisible();

    const objectCount = await editor.locator('.scene-object').count();
    expect(objectCount).toBeGreaterThan(0);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByTitle('导出 .g3d.json').click(),
    ]);
    const file = await download.path();
    expect(file).toBeTruthy();
    const payload = JSON.parse(readFileSync(file as string, 'utf8')) as {
      format: string;
      objects: unknown[];
    };
    expect(payload.format).toBe('gamenote/level3d');
    expect(payload.objects).toHaveLength(objectCount);

    // 导入会替换当前关卡，先确认一次。
    page.once('dialog', (dialog) => void dialog.accept());
    await editor.locator('input[type="file"]').nth(1).setInputFiles(file!);
    await expect(editor.locator('.scene-object')).toHaveCount(objectCount);
  });

  test('导出 GLB 模型文件', async ({ page }) => {
    await openSampleProject(page);

    const node = page.locator('.react-flow__node-level3d').first();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '3D 关卡编辑器' });
    await expect(editor).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      editor.getByTitle('导出 GLB 模型').click(),
    ]);
    const file = await download.path();
    expect(file).toBeTruthy();
    const name = download.suggestedFilename();
    expect(name.endsWith('.glb')).toBe(true);
    const head = readFileSync(file as string).subarray(0, 4).toString('ascii');
    expect(head).toBe('glTF');
  });

  test('3D 关卡预览在视口外停止绘制', async ({ page }) => {
    await openSampleProject(page);

    // 让 canvas 记录 drawElements 调用次数：three 每画一帧都会走它。
    await page.evaluate(() => {
      const target = window as unknown as { __draws: number };
      target.__draws = 0;
      const proto = WebGL2RenderingContext.prototype as unknown as {
        drawElements: (...args: unknown[]) => unknown;
      };
      const original = proto.drawElements;
      proto.drawElements = function (this: unknown, ...args: unknown[]) {
        target.__draws += 1;
        return original.apply(this, args);
      };
    });

    const node = page.locator('.react-flow__node-level3d').first();
    await expect(node).toBeVisible();
    await expect
      .poll(
        () => page.evaluate(() => (window as unknown as { __draws: number }).__draws),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(5);

    // 平移到空白处，把预览推出视口。
    const wrap = await page.locator('.canvas-wrap').boundingBox();
    const center = {
      x: wrap!.x + wrap!.width / 2,
      y: wrap!.y + wrap!.height / 2,
    };
    await page.mouse.move(center.x, center.y);
    await page.mouse.down({ button: 'middle' });
    for (let step = 1; step <= 10; step += 1) {
      await page.mouse.move(center.x + step * 170, center.y + step * 70, {
        steps: 3,
      });
    }
    await page.mouse.up({ button: 'middle' });

    /*
     * 视口左下角是坐标原点、比例很小，平移后节点会跑出画布区域。
     * 用节点矩形和画布矩形求交判断「完全看不见」，
     * 只比 y 坐标在缩放后会误判。
     */
    const isOffscreen = async () => {
      const rect = await node.boundingBox();
      if (!rect) return true;
      const overlapX =
        Math.min(rect.x + rect.width, wrap!.x + wrap!.width) -
        Math.max(rect.x, wrap!.x);
      const overlapY =
        Math.min(rect.y + rect.height, wrap!.y + wrap!.height) -
        Math.max(rect.y, wrap!.y);
      return overlapX <= 0 || overlapY <= 0;
    };
    await expect
      .poll(isOffscreen, { timeout: 15_000 })
      .toBe(true);

    // 稳住几帧后，接着 1.5 秒内不应该再有新帧。
    await page.waitForTimeout(900);
    const before = await page.evaluate(
      () => (window as unknown as { __draws: number }).__draws,
    );
    await page.waitForTimeout(1500);
    const after = await page.evaluate(
      () => (window as unknown as { __draws: number }).__draws,
    );
    expect(after - before).toBeLessThan(5);
  });
});
