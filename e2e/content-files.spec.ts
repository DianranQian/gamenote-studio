import { expect, test } from '@playwright/test';
import { expectCanvasSaved, openSampleProject } from './helpers';
import { listFixtureFiles } from './fixtures';

test.describe('节点内容文件命名', () => {
  test('文件名用标题和短 ID，改名会清理旧文件并能恢复上一版', async ({
    page,
  }) => {
    await openSampleProject(page);

    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '文本' }).first().click();
    await expect(page.locator('.placement-layer')).toBeVisible();
    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.45,
      canvasBox!.y + canvasBox!.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);

    const created = page.locator('.react-flow__node').last();
    await created.dblclick();
    let editor = page.getByRole('dialog', { name: '文本编辑器' });
    await editor.getByPlaceholder('标题').fill('世界生成设计');
    await editor.getByPlaceholder('写下正文……').fill('星球世界');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    let files = await listFixtureFiles(page);
    const first = files.find((path) =>
      /^nodes\/世界生成设计_[a-z0-9]{6}\.md$/.test(path),
    );
    expect(first, files.join('\n')).toBeTruthy();
    expect(files.some((path) => /^nodes\/text-.*\.md$/.test(path))).toBe(false);

    // 改名后应写新文件、删掉旧文件。
    await created.dblclick();
    editor = page.getByRole('dialog', { name: '文本编辑器' });
    await editor.getByPlaceholder('标题').fill('星球世界生成');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    files = await listFixtureFiles(page);
    expect(
      files.some((path) => /^nodes\/星球世界生成_[a-z0-9]{6}\.md$/.test(path)),
    ).toBe(true);
    expect(first && files.includes(first)).toBe(false);
    expect(
      files.some((path) => path.startsWith('.gamenote/history/')),
    ).toBe(true);

    // 从设置里恢复上一版：应回到改名前的标题。
    page.on('dialog', (dialog) => void dialog.accept());
    await page.getByTitle('打开设置').click();
    const settings = page.getByRole('dialog', { name: '设置' });
    const historyRow = settings.locator('.history-row').first();
    await expect(historyRow).toBeVisible();
    await historyRow.getByRole('button', { name: '恢复' }).click();
    await expect(page.locator('.react-flow__node').last()).toContainText(
      '世界生成设计',
    );
  });
});
