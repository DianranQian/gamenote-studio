import { expect, test } from '@playwright/test';
import {
  readFixtureFile,
  removeFixtureFile,
  writeFixtureFile,
} from './fixtures';
import { openCanvasFromSwitcher, openSampleProject } from './helpers';

/** 资源库里的改名、移动、新建文件夹，以及磁盘上真的跟着变。 */
test.describe('资源库文件操作', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
    if (!(await page.locator('.project-panel').isVisible())) {
      await page.getByTitle('项目资源').click();
    }
  });

  test('点铅笔改名：弹应用内输入框，磁盘路径跟着变', async ({ page }) => {
    const row = page.locator('.asset-row.file', { hasText: '设计原则.txt' });
    await expect(row).toHaveCount(1);

    await row.hover();
    await row.locator('.asset-action[title="改名"]').click();

    // 必须是应用内弹窗，不是被 Electron 吞掉的 window.prompt。
    const dialog = page.getByRole('dialog', { name: '改名' });
    await expect(dialog).toBeVisible();
    const input = dialog.locator('input.prompt-input');
    await expect(input).toHaveValue('设计原则.txt');
    await input.fill('设计原则-改名.txt');
    await dialog.getByRole('button', { name: '改名' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(
      page.locator('.asset-row.file', { hasText: '设计原则-改名.txt' }),
    ).toHaveCount(1);
    await expect(
      page.locator('.asset-row.file', { hasText: '设计原则.txt' }),
    ).toHaveCount(0);
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeNull();
    expect(
      await readFixtureFile(page, 'notes/设计原则-改名.txt'),
    ).toBeTruthy();
  });

  test('双击文件名就地改名，Enter 生效，Esc 还原', async ({ page }) => {
    // 用类名定位而不是 title：GlobalTooltip 悬停时会临时摘掉 title 属性。
    const nameSpan = () =>
      page.locator('.asset-row.file .asset-name', { hasText: '设计原则.txt' });

    await nameSpan().dblclick();
    const inline = page.locator('.asset-rename-input');
    await expect(inline).toBeVisible();
    await inline.fill('先按 Esc');
    await inline.press('Escape');
    await expect(inline).toHaveCount(0);
    await expect(nameSpan()).toHaveCount(1);

    await nameSpan().dblclick();
    const again = page.locator('.asset-rename-input');
    await expect(again).toBeVisible();
    await again.fill('笔记原则.txt');
    await again.press('Enter');
    await expect(again).toHaveCount(0);
    await expect(
      page.locator('.asset-row.file .asset-name', { hasText: '笔记原则.txt' }),
    ).toHaveCount(1);
    await expect
      .poll(() => readFixtureFile(page, 'notes/笔记原则.txt'))
      .toBeTruthy();
  });

  test('拖拽到另一个文件夹：文件真的移过去，画布引用跟着改', async ({
    page,
  }) => {
    const before = await readFixtureFile(page, 'docs/产品愿景.md');
    const source = page.locator('.asset-row.file', { hasText: '产品愿景.md' });
    const target = page.locator('.asset-row.folder', { hasText: 'notes' });
    await expect(target).toHaveCount(1);

    /*
     * 原生 HTML5 拖放在 Playwright 里必须自己造带 dataTransfer 的 DragEvent：
     * mouse.down / mouse.move 只产生鼠标事件，浏览器不会生成 dragstart / drop。
     * 这里按真实顺序派发 dragstart → dragover → drop，和用户拖拽走的代码完全一样。
     */
    const dragTo = (folderName: string) =>
      page.evaluate((name) => {
        const rows = Array.from(document.querySelectorAll('.asset-row.file'));
        const from = rows.find((row) =>
          row.textContent?.includes('产品愿景.md'),
        );
        const folders = Array.from(
          document.querySelectorAll('.asset-row.folder'),
        );
        const to = folders.find((row) =>
          row.textContent?.includes(name),
        );
        if (!from || !to) throw new Error('拖拽端点没找到');
        const dt = new DataTransfer();
        const send = (node: Element, type: string) =>
          node.dispatchEvent(
            new DragEvent(type, { bubbles: true, dataTransfer: dt }),
          );
        send(from, 'dragstart');
        send(to, 'dragover');
        send(to, 'drop');
      }, folderName);

    await source.hover();
    await dragTo('notes');

    // 高亮消失、文件到了目标目录。
    await expect(target).not.toHaveClass(/is-drop-target/);
    await expect.poll(() => readFixtureFile(page, 'docs/产品愿景.md')).toBeNull();
    expect(await readFixtureFile(page, 'notes/产品愿景.md')).toBe(before);

    // 画布里指向它的节点被 remap，不会断链（写盘是异步的，轮询等它落盘）。
    await expect
      .poll(
        async () => {
          const canvas = JSON.parse(
            (await readFixtureFile(page, 'canvas.gnote.json')) as string,
          );
          const node = canvas.nodes.find(
            (item: { data?: { ref?: { path?: string } } }) =>
              item.data?.ref?.path?.endsWith('产品愿景.md'),
          );
          return node?.data?.ref?.path;
        },
        // 全量并发跑时写盘会慢一些，给足余量。
        { timeout: 30_000 },
      )
      .toBe('notes/产品愿景.md');
  });

  test('在项目根目录新建文件夹', async ({ page }) => {
    await page.getByTitle('在项目根目录新建文件夹').click();
    const dialog = page.getByRole('dialog', { name: '新建文件夹' });
    await expect(dialog).toBeVisible();
    await dialog.locator('input.prompt-input').fill('新素材');
    await dialog.getByRole('button', { name: '创建' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(
      page.locator('.asset-row.folder', { hasText: '新素材' }),
    ).toHaveCount(1);
  });

  test('外部新建的文件，手动刷新后才出现在资源库', async ({ page }) => {
    // 模拟用户在系统资源管理器里往项目文件夹放了一个文件。
    await writeFixtureFile(page, 'docs/外部新建.md', '# 外部新建\n');
    try {
      const row = page.locator('.asset-row.file', { hasText: '外部新建.md' });
      // 应用不知道外部变化，刷新前看不到。
      await expect(row).toHaveCount(0);
      await page.getByTitle('刷新资源库（重新扫描文件夹）').click();
      await expect(row).toHaveCount(1);
    } finally {
      await removeFixtureFile(page, 'docs/外部新建.md');
    }
  });

  test('项目切换在顶栏菜单，资源库只显示文件树', async ({ page }) => {
    // 资源库顶部不再塞项目切换面板。
    await expect(page.locator('.project-panel .folder-tabs')).toHaveCount(0);
    await expect(page.locator('.project-panel .project-meta')).toHaveCount(0);

    await page.getByRole('banner').getByTitle(/^切换项目/).click();
    const menu = page.getByRole('menu', { name: '切换项目' });
    await expect(menu).toBeVisible();
    await expect(menu.locator('.project-menu-item').first()).toBeVisible();
    await page.locator('.canvas-menu-backdrop').click();
    await expect(menu).toHaveCount(0);
  });

  test('资源库改名画布：左侧画布列表同步，后缀自动保留', async ({ page }) => {
    // 新建一张画布并打开，再切回总览（当前画布不允许改名）。
    await page.getByTitle('新建一张独立画布并立即打开').click();
    const create = page.getByRole('dialog', { name: '新建画布' });
    await create.getByPlaceholder('画布名称').fill('旧名字');
    await create.getByRole('button', { name: '创建' }).click();
    await expect(page.locator('.topbar-canvas-button')).toContainText('旧名字');
    await openCanvasFromSwitcher(page, '项目总览');

    // 资源库里改名：行上只显示前缀。
    const row = page.locator('.asset-row.canvas-asset', {
      hasText: '旧名字',
    });
    await expect(row).toHaveCount(1);
    await expect(row).not.toContainText('.gnote.json');
    await row.hover();
    await row.locator('.asset-action[title="改名"]').click();
    const dialog = page.getByRole('dialog', { name: '改名' });
    const input = dialog.locator('input.prompt-input');
    await expect(input).toHaveValue('旧名字');
    await input.fill('新名字');
    await dialog.getByRole('button', { name: '改名' }).click();
    await expect(dialog).toHaveCount(0);

    // 磁盘上换了名字，后缀没被用户改掉。
    await expect
      .poll(() => readFixtureFile(page, 'canvases/新名字.gnote.json'))
      .toBeTruthy();
    expect(await readFixtureFile(page, 'canvases/旧名字.gnote.json')).toBeNull();

    // 左侧画布列表跟着变，不留下旧名字。
    const panel = page.locator('.canvas-panel');
    if (!(await panel.isVisible())) {
      await page
        .getByTitle('画布面板：在总览、平级画布和子画布之间切换')
        .click();
    }
    await expect(panel).toContainText('新名字');
    await expect(panel).not.toContainText('旧名字');
  });

  test('删除文件需要确认，确认后从磁盘移除', async ({ page }) => {
    const row = page.locator('.asset-row.file', { hasText: '设计原则.txt' });

    await row.hover();
    page.once('dialog', (dialog) => void dialog.dismiss());
    await row.locator('.asset-delete').click();
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeTruthy();

    await row.hover();
    page.once('dialog', (dialog) => void dialog.accept());
    await row.locator('.asset-delete').click();
    await expect(row).toHaveCount(0);
    expect(await readFixtureFile(page, 'notes/设计原则.txt')).toBeNull();
  });
});
