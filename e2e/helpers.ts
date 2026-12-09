import { expect, type Page } from '@playwright/test';
import {
  readFixtureFile,
  seedFixture,
  stubDirectoryPicker,
  waitForFixtureFile,
} from './fixtures';

/**
 * 等画布真的写进项目。
 *
 * 开启「节点内容文件化」时状态栏显示「已写入内容文件」，
 * 关闭时才是「已保存到画布」；两种都算写盘成功。
 */
export async function expectCanvasSaved(page: Page): Promise<void> {
  await expect(page.locator('.statusbar')).toContainText(
    /已保存到画布|已写入内容文件/,
  );
}

/** 用顶栏画布名弹出切换器，打开指定标题的画布。 */
export async function openCanvasFromSwitcher(
  page: Page,
  title: string,
): Promise<void> {
  await page.locator('.topbar-title-button').click();
  const menu = page.getByRole('dialog', { name: '切换画布' });
  await expect(menu).toBeVisible();
  await menu.locator('.canvas-tree-row', { hasText: title }).first().click();
  await expect(menu).toHaveCount(0);
}

/**
 * 点顶栏「更多操作」菜单里的条目。
 *
 * 低频动作都收在这个菜单里（新建画布、导出、设置、AI、图谱…），
 * 测试不该关心菜单长什么样，只关心条目能不能点到。
 */
export async function clickTopbarMenu(
  page: Page,
  name: string | RegExp,
): Promise<void> {
  const menu = page.getByRole('menu');
  if ((await menu.count()) === 0) {
    await page.getByTitle(/^更多操作/).click();
  }
  await page.getByRole('menuitem', { name }).click();
}

/** 点底部状态栏的项目名，弹出项目切换 / 项目管理菜单。 */
export async function openProjectMenu(page: Page) {
  await page.locator('.statusbar-project').click();
  const menu = page.getByRole('menu', { name: '切换项目' });
  await expect(menu).toBeVisible();
  return menu;
}

/** 新建一张独立画布并打开（入口在顶栏「更多操作」菜单里）。 */
export async function createCanvasAndOpen(page: Page): Promise<void> {
  await page.getByTitle(/^更多操作/).click();
  await page
    .getByRole('menuitem', { name: /^新建画布$/ })
    .click();
  await expect(
    page.getByRole('dialog', { name: '新建画布' }),
  ).toBeVisible();
}

/** 打开左侧导航的某个页签（'scene' 场景 / 'files' 资源）。 */
export async function openSideNav(
  page: Page,
  tab: '场景' | '资源',
): Promise<void> {
  const nav = page.locator('.side-nav');
  if (!(await nav.isVisible())) {
    await page
      .locator('.topbar-nav-switch')
      .getByTitle(tab === '场景' ? /^场景/ : /^资源库/)
      .click();
  }
  await nav.getByRole('tab', { name: tab }).click();
}

/** 打开应用、接入 fixture 工程，直接打开示例文件夹里的静态画布。 */
export async function openSampleProject(page: Page): Promise<void> {
  await stubDirectoryPicker(page);
  await page.addInitScript(() => {
    localStorage.setItem('gamenote-studio.language', 'zh');
  });
  await page.goto('/');
  await seedFixture(page);
  await page.reload();

  // 项目切换在底部状态栏：点项目名弹出菜单，再接入文件夹。
  await page.locator('.statusbar-project').click();
  await page.getByRole('button', { name: /接入文件夹/ }).click();
  await expect(page.locator('.project-menu')).toHaveCount(0);

  // 画布来自 examples/gamenote-design/canvas.gnote.json，接进来就会被读出来。
  await expect(page.locator('.react-flow__node')).toHaveCount(16, {
    timeout: 30_000,
  });
  await expect(page.locator('.statusbar')).toContainText('16 个节点');
}

type CanvasNode = {
  id: string;
  type?: string;
  data: Record<string, unknown> & {
    __content?: { path: string; format: 'md' | 'txt' | 'json' };
  };
};

/**
 * 读节点的完整内容。
 *
 * 开启「节点内容文件化」后，正文或结构化数据搬进 nodes/<类型>/<标题>.<ext>，
 * 画布里只剩 `__content` 引用；关闭时直接内联在画布 JSON。
 */
export async function readNodeData(
  page: Page,
  node: CanvasNode,
  bodyKey = 'body',
): Promise<Record<string, unknown>> {
  const marker = node.data.__content;
  if (!marker) return node.data;
  const raw = await waitForFixtureFile(page, marker.path);
  if (marker.format !== 'json') {
    // 文本文件末尾统一补一个换行，比较时去掉。
    return { ...node.data, [bodyKey]: raw.replace(/\n$/, '') };
  }
  return { ...node.data, ...(JSON.parse(raw) as Record<string, unknown>) };
}

/** 从画布里按类型找第一个节点。 */
export function findCanvasNode(
  canvas: { nodes: CanvasNode[] },
  type: string,
): CanvasNode | undefined {
  return canvas.nodes.find((node) => node.type === type);
}

export { readFixtureFile };
