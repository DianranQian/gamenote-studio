import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  readFixtureFile,
  resetFixtureProject,
  stubDirectoryPicker,
  writeFixtureFile,
} from './fixtures';

/**
 * 大画布与渲染开销。
 *
 * P2-1 的目标是「节点多、动画多时画布仍然流畅」，这里验两件事：
 * 1. 100 个节点的画布能正常打开、能继续编辑；
 * 2. 视口外的精灵动画会停下来，不再每帧画一次。
 */

const SPRITE_PATH = 'assets/images/sprite-walk.png';

/** 造一张 100 个节点的画布：90 张便签 + 10 个精灵动画。 */
function stressCanvas(total = 100, sprites = 10): string {
  const nodes = [];
  for (let index = 0; index < total; index += 1) {
    const position = { x: (index % 10) * 460, y: Math.floor(index / 10) * 420 };
    if (index < sprites) {
      nodes.push({
        id: `stress-sprite-${index}`,
        type: 'sprite2d',
        position,
        style: { width: 360, height: 280 },
        data: {
          label: '精灵动画',
          name: `精灵 ${index + 1}`,
          src: '',
          columns: 7,
          frames: 6,
          frameWidth: 24,
          frameHeight: 24,
          fps: 10,
          loop: true,
          clips: [
            {
              id: 'clip-run',
              name: '跑步',
              row: 0,
              from: 1,
              count: 6,
              fps: 10,
              loop: true,
            },
          ],
          activeClipId: 'clip-run',
          ref: { projectId: '', path: SPRITE_PATH },
        },
      });
      continue;
    }
    nodes.push({
      id: `stress-note-${index}`,
      type: 'note',
      position,
      style: { width: 320, height: 220 },
      data: { text: `第 ${index + 1} 张便签`, color: '#f6cf7a' },
    });
  }
  return `${JSON.stringify(
    {
      format: 'gamenote/canvas',
      version: 1,
      title: '压力测试画布',
      updatedAt: new Date().toISOString(),
      nodes,
      edges: [],
    },
    null,
    2,
  )}\n`;
}

/** 接入 fixture 工程；画布文件里已经放好了压力画布。 */
async function openStressProject(
  page: Page,
  total = 100,
  sprites = 10,
): Promise<void> {
  await stubDirectoryPicker(page);
  await page.addInitScript(() => {
    localStorage.setItem('gamenote-studio.language', 'zh');
  });
  await page.goto('/');
  await resetFixtureProject(page);
  await writeFixtureFile(page, 'canvas.gnote.json', stressCanvas(total, sprites));

  await page
    .getByRole('banner')
    .getByRole('button', { name: '项目管理' })
    .click();
  await page.getByRole('button', { name: '接入示例文件夹' }).click();
  await expect(page.locator('.manager-backdrop')).toHaveCount(0);
}

/** 统计 canvas 2d 的 drawImage 调用次数；精灵每画一帧都会走这里。 */
function countDraws(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __draws: number }).__draws,
  );
}

test.describe('大画布与渲染开销', () => {
  test('100 个节点的画布也能正常导出', async ({ page }) => {
    await openStressProject(page);
    await expect(page.locator('.react-flow__node')).toHaveCount(100, {
      timeout: 30_000,
    });

    // 预览要同步拼一整张 SVG：这里主要防「点开面板就卡死」。
    const started = Date.now();
    await page.getByTitle(/导出画布/).click();
    await expect(page.locator('.export-panel')).toBeVisible();
    await expect(page.locator('.export-preview img')).toBeVisible({
      timeout: 20_000,
    });
    // 面板打开后仍能交互：换个格式，预览区跟着换成文档说明。
    await page.locator('.export-format', { hasText: 'Markdown 文档' }).click();
    await expect(page.locator('.export-preview img')).toHaveCount(0);
    expect(Date.now() - started).toBeLessThan(20_000);

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      page.locator('.export-actions .primary-button').click(),
    ]);
    const file = await download.path();
    expect(file).toBeTruthy();
    const text = readFileSync(file as string, 'utf8');
    expect(text).toContain('# 压力测试画布');
    // 每个便签一个二级标题，90 张便签都要在。
    expect(text.match(/^## /gm)?.length ?? 0).toBeGreaterThanOrEqual(90);
  });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const target = window as unknown as { __draws: number };
      target.__draws = 0;
      const original = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (
        this: CanvasRenderingContext2D,
        ...args: Parameters<typeof original>
      ) {
        target.__draws += 1;
        return original.apply(this, args);
      };
    });
  });

  test('100 个节点的画布能打开并保持可编辑', async ({ page }) => {
    const started = Date.now();
    await openStressProject(page);
    await expect(page.locator('.statusbar')).toContainText('100 个节点', {
      timeout: 60_000,
    });
    const loadMs = Date.now() - started;

    // 接入项目 + 读 100 个节点 + 解析 10 张精灵图，15 秒内应该足够。
    expect(loadMs).toBeLessThan(15_000);

    // 视口内的节点全部渲染出来，但 DOM 里不会出现「节点数 x 若干倍」的额外开销。
    await expect(page.locator('.react-flow__node').first()).toBeVisible();

    const wrap = await page.locator('.canvas-wrap').boundingBox();
    const center = {
      x: wrap!.x + wrap!.width / 2,
      y: wrap!.y + wrap!.height / 2,
    };

    // 平移到画布外的空白处：视口里没有节点，渲染数应该掉到 0。
    await page.mouse.move(center.x, center.y);
    await page.mouse.down({ button: 'middle' });
    for (let step = 1; step <= 10; step += 1) {
      await page.mouse.move(center.x + step * 180, center.y + step * 60, {
        steps: 3,
      });
    }
    await page.mouse.up({ button: 'middle' });
    await expect
      .poll(() => page.locator('.react-flow__node').count(), {
        timeout: 15_000,
      })
      .toBe(0);

    // 回到节点区域：适应视图后节点重新出现。
    await page.locator('.react-flow__controls-fitview').click();
    await expect
      .poll(() => page.locator('.react-flow__node').count(), {
        timeout: 15_000,
      })
      .toBeGreaterThan(0);

    // 画布仍然可用：框选能选中节点，工具条出来。
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(box!.x + 20, box!.y + 20);
    await page.mouse.down();
    await page.mouse.move(box!.x + 900, box!.y + 700, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('.selection-bar')).toBeVisible();

    // 保存后文件里的节点数不变，说明裁剪只是渲染层的事，没有截断数据。
    await page.getByTitle('保存到项目文件夹').click();
    await expect
      .poll(async () => {
        const saved = await readFixtureFile(page, 'canvas.gnote.json');
        if (!saved) return 0;
        return (JSON.parse(saved) as { nodes: unknown[] }).nodes.length;
      })
      .toBe(100);
  });

  test('精灵动画滚出视口后停止绘制，滚回来再继续', async ({ page }) => {
    // 只用 3 个节点，全部在视口内，方便精确地把精灵推出去。
    await openStressProject(page, 3, 1);

    const sprite = page.locator('.react-flow__node-sprite2d').first();
    await expect(sprite).toBeVisible();

    // 先在视口内确认它真的在画。
    await expect
      .poll(() => countDraws(page), { timeout: 15_000 })
      .toBeGreaterThan(3);

    const box = await page.locator('.canvas-wrap').boundingBox();
    const center = {
      x: box!.x + box!.width / 2,
      y: box!.y + box!.height / 2,
    };
    // 按住中键拖动是 React Flow 的平移手势，把精灵推出视口。
    await page.mouse.move(center.x, center.y);
    await page.mouse.down({ button: 'middle' });
    for (let step = 1; step <= 8; step += 1) {
      await page.mouse.move(center.x, center.y + step * 160, { steps: 4 });
    }
    await page.mouse.up({ button: 'middle' });

    await expect
      .poll(
        async () => {
          const rect = await sprite.boundingBox();
          return !rect || rect.y > box!.y + box!.height;
        },
        { timeout: 10_000 },
      )
      .toBe(true);

    // 等它稳定几帧，再看之后 1.5 秒内还有没有新帧。
    await page.waitForTimeout(800);
    const before = await countDraws(page);
    await page.waitForTimeout(1500);
    const after = await countDraws(page);
    expect(after - before).toBeLessThan(5);

    // 拖回视口，动画应该重新跑起来。
    await page.mouse.move(center.x, center.y);
    await page.mouse.down({ button: 'middle' });
    for (let step = 1; step <= 8; step += 1) {
      await page.mouse.move(center.x, center.y - step * 160, { steps: 4 });
    }
    await page.mouse.up({ button: 'middle' });
    await expect(sprite).toBeVisible();
    const resumed = await countDraws(page);
    await expect
      .poll(async () => countDraws(page), { timeout: 10_000 })
      .toBeGreaterThan(resumed);
  });

  test('1000 个节点仍能打开、选中并新增节点', async ({ page }) => {
    test.setTimeout(240_000);
    await openStressProject(page, 1000, 20);
    // 画布按视口裁剪节点，DOM 里只保留可见的一部分；数量看状态栏。
    await expect(page.locator('.statusbar')).toContainText('1000 个节点', {
      timeout: 120_000,
    });
    expect(await page.locator('.react-flow__node').count()).toBeGreaterThan(0);

    const first = page.locator('.react-flow__node').first();
    await first.click();
    await expect(first).toHaveClass(/selected/);

    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '便签' }).first().click();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      box!.x + box!.width * 0.5,
      box!.y + box!.height * 0.5,
    );
    await expect(page.locator('.statusbar')).toContainText('1001 个节点', {
      timeout: 30_000,
    });
  });
});
