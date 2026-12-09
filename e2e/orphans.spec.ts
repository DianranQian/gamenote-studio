import { expect, test } from '@playwright/test';
import {
  listFixtureFiles,
  readFixtureFile,
  resetFixtureProject,
} from './fixtures';
import { openSampleProject, openSideNav } from './helpers';

test.describe('资源库：清理未使用文件', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await resetFixtureProject(page);
  });

  test('删除节点后文件保留，可扫描并清理', async ({ page }) => {
    await openSampleProject(page);

    // 新建一个文本节点并写进项目。
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '文本' }).first().click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      box!.x + box!.width * 0.45,
      box!.y + box!.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);

    const created = page.locator('.react-flow__node').last();
    await created.dblclick();
    const editor = page.getByRole('dialog', { name: '文本编辑器' });
    await editor.getByPlaceholder('标题').fill('孤儿测试');
    await editor.getByPlaceholder('写下正文……').fill('这段正文在文件里');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string) as {
      nodes: {
        id: string;
        type?: string;
        data: Record<string, unknown> & {
          title?: string;
          __content?: { path: string };
        };
      }[];
    };
    const target = canvas.nodes.find(
      (node) => node.data.title === '孤儿测试',
    );
    expect(target).toBeTruthy();
    const orphanPath = target!.data.__content?.path;
    // 内容文件用可读名（重名时加 -2/-3），不再追哈希后缀。
    expect(orphanPath).toMatch(/^nodes\/text\/孤儿测试(-\d+)?\.md$/);
    // 示例画布里的节点用 ref 指向项目文件，新节点用 __content 存正文，
    // 两种都算「引用了某个路径」。
    const referenced = canvas.nodes
      .filter((node) => node.id !== target!.id)
      .map(
        (node) =>
          node.data.__content?.path ??
          (node.data.ref as { path?: string } | undefined)?.path,
      )
      .find((path): path is string => Boolean(path));
    expect(referenced).toBeTruthy();
    expect(await readFixtureFile(page, orphanPath!)).toContain(
      '这段正文在文件里',
    );

    // 从画布删除节点并保存：文件先保留，避免正文被悄悄删掉。
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '孤儿测试' })
      .first()
      .click();
    await page.keyboard.press('Delete');
    await expect(page.locator('.react-flow__node')).toHaveCount(16);
    await page.getByTitle('保存到项目文件夹').click();
    await expect(page.locator('.statusbar')).toContainText(
      /已保存到画布|已写入内容文件/,
    );
    expect(await readFixtureFile(page, orphanPath!)).toContain(
      '这段正文在文件里',
    );

    // 打开资源库，扫描未引用文件。
    await openSideNav(page, '资源');
    await expect(page.locator('.project-panel')).toBeVisible();
    await page.getByTitle('清理未使用资源').click();
    const dialog = page.getByRole('dialog', { name: '清理未使用资源' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(orphanPath!);
    // 仍被画布引用的文件不能出现在清理列表里。
    await expect(dialog.locator('.orphan-list')).not.toContainText(
      referenced!,
    );

    // 取消后资源库里会把未使用文件标灰。nodes/text 是二级目录，默认折叠。
    await dialog.getByRole('button', { name: '取消' }).click();
    await page.locator('.asset-row.folder', { hasText: 'text' }).click();
    await expect(
      page.locator('.asset-row.is-unused', {
        hasText: orphanPath!.split('/').pop()!,
      }),
    ).toHaveCount(1);

    // 再次扫描并删除。
    await page.getByTitle('清理未使用资源').click();
    page.once('dialog', (confirm) => void confirm.accept());
    await dialog.getByRole('button', { name: /删除选中/ }).click();
    await expect(dialog).toHaveCount(0);

    const files = await listFixtureFiles(page);
    expect(files).not.toContain(orphanPath);
  });
});
