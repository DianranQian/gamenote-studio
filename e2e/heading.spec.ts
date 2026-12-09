import { expect, test, type Page } from '@playwright/test';
import {
  readFixtureFile,
  resetFixtureProject,
  waitForFixtureFile,
} from './fixtures';
import { expectCanvasSaved, openSampleProject, readNodeData } from './helpers';

/**
 * 标题文字：半透明底色、压在节点上方、画布内双击直接改字。
 *
 * 它和便签的区别是「不弹编辑器」：双击就地输入，Esc 或点空白提交。
 * 用例跑在示例工程上，这样才能真的验证写盘。
 */

/** 选标题工具，在画布上点一下放置。 */
async function placeHeading(page: Page): Promise<void> {
  await page.keyboard.press('Shift+H');
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.move(box!.x + 380, box!.y + 260);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.react-flow__node-heading')).toHaveCount(1);
}

/** 双击标题进入输入，填字后用 Esc 或点空白提交。 */
async function typeHeading(
  page: Page,
  text: string,
  finish: 'escape' | 'blank' = 'blank',
): Promise<void> {
  const heading = page.locator('.react-flow__node-heading');
  await heading.dblclick();
  const input = page.locator('.heading-input');
  await expect(input).toBeVisible();
  await input.fill(text);
  if (finish === 'escape') {
    await page.keyboard.press('Escape');
  } else {
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(box!.x + 140, box!.y + 620);
  }
}

test.describe('标题文字', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await resetFixtureProject(page);
  });

  test('Shift+H 放置，双击就地输入，Esc 取消不写回', async ({ page }) => {
    await openSampleProject(page);
    await placeHeading(page);

    const heading = page.locator('.heading-node');
    await expect(heading).toHaveClass(/is-light/);
    await expect(heading).toHaveClass(/align-left/);
    await expect(heading.locator('.heading-text')).toHaveText('分区标题');

    await typeHeading(page, '临时改的标题', 'escape');

    // Esc 放弃草稿，节点回到原文字。
    await expect(page.locator('.heading-input')).toHaveCount(0);
    await expect(heading.locator('.heading-text')).toHaveText('分区标题');
  });

  test('多行标题在画布上换行显示，并写进画布文件', async ({ page }) => {
    await openSampleProject(page);
    await placeHeading(page);

    const heading = page.locator('.react-flow__node-heading');
    await heading.dblclick();
    const input = page.locator('.heading-input');
    await input.fill('第一章 · 资源与引用');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二行说明');
    await expect(input).toHaveValue('第一章 · 资源与引用\n第二行说明');

    // 点画布空白处提交，不弹任何编辑器。
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(box!.x + 140, box!.y + 620);
    await expect(page.locator('.heading-input')).toHaveCount(0);
    await expect(page.locator('.heading-text')).toHaveText(
      '第一章 · 资源与引用\n第二行说明',
    );

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await waitForFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw);
    const saved = canvas.nodes.find(
      (node: { type?: string }) => node.type === 'heading',
    );
    expect(saved).toBeTruthy();
    // 标题文字单独文件化到 nodes/heading/<标题>.txt。
    const data = await readNodeData(page, saved, 'text');
    expect(data.text).toBe('第一章 · 资源与引用\n第二行说明');
    expect(data.size).toBe('l');
  });

  test('检查器能改字号、底色和对齐', async ({ page }) => {
    await openSampleProject(page);
    await placeHeading(page);

    const heading = page.locator('.heading-node');
    await heading.click();
    const inspector = page.locator('.inspector');
    await expect(inspector).toContainText('标题文字');
    await expect(inspector).toContainText('字号');

    await inspector.locator('.segmented-item', { hasText: '特大' }).click();
    await inspector.locator('.segmented-item', { hasText: '居中' }).click();
    await inspector.locator('.segmented-item', { hasText: '浅色底' }).click();

    await expect(heading).toHaveClass(/is-light/);
    await expect(heading).toHaveClass(/align-center/);
    const style = await heading
      .locator('.heading-text')
      .evaluate((element) => {
        const computed = getComputedStyle(element);
        return { fontSize: computed.fontSize, textAlign: computed.textAlign };
      });
    expect(style.fontSize).toBe('40px');
    expect(style.textAlign).toBe('center');

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await waitForFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw);
    const saved = canvas.nodes.find(
      (node: { type?: string }) => node.type === 'heading',
    );
    expect(saved.data).toMatchObject({
      size: 'xl',
      tone: 'light',
      align: 'center',
    });
  });

  test('标题压在其他节点上方，双击只进入自己，不会新建便签', async ({
    page,
  }) => {
    await openSampleProject(page);
    await placeHeading(page);
    await typeHeading(page, '分区标题 A');

    const before = await page.locator('.react-flow__node').count();
    await page.locator('.react-flow__node-heading').dblclick();
    await expect(page.locator('.heading-input')).toBeVisible();
    await page.keyboard.press('Escape');
    // 双击标题不会穿透到画布空白处，节点数量保持不变。
    await expect(page.locator('.react-flow__node')).toHaveCount(before);
  });

  test('刷新后从画布文件恢复标题文字', async ({ page }) => {
    await openSampleProject(page);
    await placeHeading(page);
    await typeHeading(page, '刷新后还在');

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);
    const raw = await waitForFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw);
    const saved = canvas.nodes.find(
      (node: { type?: string }) => node.type === 'heading',
    );
    const data = await readNodeData(page, saved, 'text');
    expect(data.text).toBe('刷新后还在');

    await page.reload();
    await expect(page.locator('.react-flow__node-heading')).toHaveCount(1, {
      timeout: 30_000,
    });
    await expect(
      page.locator('.react-flow__node-heading .heading-text'),
    ).toHaveText('刷新后还在');
  });

  test('标题文字单独存成 nodes/heading/<标题>.txt', async ({ page }) => {
    await openSampleProject(page);
    await placeHeading(page);
    await typeHeading(page, '章节 · 文件化');

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasExists(page);

    const raw = await waitForFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw);
    const saved = canvas.nodes.find(
      (node: { type?: string }) => node.type === 'heading',
    );
    // 标题文字是短文本，搬进 nodes/heading/<标题>.txt，画布只留引用。
    expect(saved.data.__content).toMatchObject({ format: 'txt' });
    expect(saved.data.__content.path).toMatch(
      /^nodes\/heading\/.+\.txt$/,
    );
    expect(saved.data.text).toBeUndefined();
    const body = await readFixtureFile(
      page,
      saved.data.__content.path as string,
    );
    expect(body).toContain('章节 · 文件化');
  });
});

/** 只等画布文件落盘，不管内容文件化的状态文案。 */
async function expectCanvasExists(page: Page): Promise<void> {
  await expect(page.locator('.statusbar')).toContainText(
    /已保存到画布|已写入内容文件/,
  );
}
