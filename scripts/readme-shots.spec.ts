import { expect, test, type Page } from '@playwright/test';
import { openSampleProject } from '../e2e/helpers';

/**
 * 临时脚本：重新生成 README 里的宣传截图。
 * 平时不参与测试。需要重新生成时，把它复制回 e2e/ 再运行：
 *   npx playwright test readme-shots.spec.ts
 * 跑完把 e2e/readme-shots.spec.ts 删掉即可。
 */

const OUT = 'docs/screenshots';

async function shot(page: Page, name: string, options: Record<string, unknown> = {}) {
  await page.waitForTimeout(900);
  await page.screenshot({
    path: `${OUT}/${name}.jpg`,
    type: 'jpeg',
    quality: 90,
    ...options,
  });
}

async function openThemed(page: Page, theme: 'paper' | 'dark' | 'light') {
  await page.addInitScript((value) => {
    localStorage.setItem('gamenote-studio.theme', value);
  }, theme);
  await openSampleProject(page);
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
}

test.describe('README 截图', () => {
  test('hero', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await shot(page, 'hero');
  });

  test('深色主题', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'dark');
    await shot(page, 'theme-dark');
  });

  test('素白主题', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'light');
    await shot(page, 'theme-light');
  });

  test('2D 关卡编辑器', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.locator('.react-flow__node-level2d').first().dblclick();
    await expect(
      page.getByRole('dialog', { name: '2D 关卡编辑器' }),
    ).toBeVisible();
    await shot(page, 'level-editor');
  });

  test('3D 关卡编辑器', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.locator('.react-flow__node-level3d').first().dblclick();
    await expect(
      page.getByRole('dialog', { name: '3D 关卡编辑器' }),
    ).toBeVisible();
    await page.waitForTimeout(1200);
    await shot(page, 'scene-editor');
  });

  test('精灵动画编辑器', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.locator('.react-flow__node-sprite2d').first().dblclick();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    await shot(page, 'sprite-editor');
  });

  test('UI 布局设计器（全屏编辑器窗口）', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: 'UI 布局' }).first().click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      box!.x + box!.width * 0.52,
      box!.y + box!.height * 0.52,
    );
    await page.locator('.react-flow__node').last().dblclick();
    await expect(
      page.getByRole('dialog', { name: 'UI 布局设计器' }),
    ).toBeVisible();
    await shot(page, 'editor-window', { fullPage: false });
  });

  test('结构化节点编辑器（状态机画布）', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '状态机' }).first().click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.click(
      box!.x + box!.width * 0.52,
      box!.y + box!.height * 0.52,
    );
    await page.locator('.react-flow__node').last().dblclick();
    await expect(
      page.getByRole('dialog', { name: '状态机编辑器' }),
    ).toBeVisible();
    await shot(page, 'structured-editor');
  });

  test('关系图谱', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.getByTitle('关系图谱').click();
    await expect(
      page.getByRole('dialog', { name: '关系图谱' }),
    ).toBeVisible();
    await shot(page, 'graph-panel');
  });

  test('领域模块设置', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page.getByTitle('打开设置').click();
    await expect(page.locator('.setting-module-list')).toBeVisible();
    // 滚到「领域模块」这一段，让标题、五个开关和底部说明一起入镜。
    await page.evaluate(() => {
      const body = document.querySelector('.settings-body');
      const section = document.querySelector('.setting-module-list')
        ?.closest('.setting-section');
      if (body && section) {
        const delta =
          (section as HTMLElement).getBoundingClientRect().top -
          body.getBoundingClientRect().top;
        body.scrollTop += delta - 12;
      }
    });
    await shot(page, 'domain-modules');
  });

  test('项目管理', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    await page
      .getByRole('banner')
      .getByRole('button', { name: '项目管理' })
      .click();
    await expect(page.locator('.manager-backdrop')).toBeVisible();
    await shot(page, 'project-manager');
  });

  test('精灵与 3D 关卡节点特写', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openThemed(page, 'paper');
    const boxes = await Promise.all(
      [
        '.react-flow__node-sprite2d',
        '.react-flow__node-level3d',
        '.react-flow__node-model3d',
      ].map(async (selector) => {
        const box = await page.locator(selector).first().boundingBox();
        return box;
      }),
    );
    const valid = boxes.filter((box) => box !== null) as {
      x: number;
      y: number;
      width: number;
      height: number;
    }[];
    const minX = Math.min(...valid.map((box) => box.x));
    const minY = Math.min(...valid.map((box) => box.y));
    const maxX = Math.max(...valid.map((box) => box.x + box.width));
    const maxY = Math.max(...valid.map((box) => box.y + box.height));
    const margin = 60;
    await shot(page, 'sprite-level3d', {
      clip: {
        x: Math.max(0, minX - margin),
        y: Math.max(0, minY - margin),
        width: maxX - minX + margin * 2,
        height: maxY - minY + margin * 2,
      },
    });
  });
});
