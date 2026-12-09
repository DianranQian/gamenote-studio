import { expect, test } from '@playwright/test';
import { clickTopbarMenu, expectCanvasSaved, openSampleProject } from './helpers';
import { listFixtureFiles, readFixtureFile } from './fixtures';

test.describe('节点内容文件命名', () => {
  test('文件名用节点标题，改名会清理旧文件并能恢复上一版', async ({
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
    const first = files.find((path) => path === 'nodes/text/世界生成设计.md');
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
    expect(files).toContain('nodes/text/星球世界生成.md');
    expect(first && files.includes(first)).toBe(false);
    expect(
      files.some((path) => path.startsWith('.gamenote/history/')),
    ).toBe(true);

    // 从设置里恢复上一版：应回到改名前的标题。
    page.on('dialog', (dialog) => void dialog.accept());
    await clickTopbarMenu(page, '设置');
    const settings = page.getByRole('dialog', { name: '设置' });
    const historyRow = settings.locator('.history-row').first();
    await expect(historyRow).toBeVisible();
    await historyRow.getByRole('button', { name: '恢复' }).click();
    await expect(page.locator('.react-flow__node').last()).toContainText(
      '世界生成设计',
    );
  });
});

test.describe('引用项目文件', () => {
  test('拖入项目文件后是引用：改节点写回原文件，不生成副本', async ({
    page,
  }) => {
    await openSampleProject(page);

    const before = await readFixtureFile(page, 'docs/产品愿景.md');
    expect(before).toContain('# 产品愿景');

    // 从资源库双击类型图标把文件放到画布中央。
    // 双击文件名是「就地改名」，窄导航区里行中心很容易落在文件名上。
    await page
      .locator('.asset-row.file', { hasText: '产品愿景.md' })
      .first()
      .locator('svg')
      .first()
      .dblclick();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);

    const created = page.locator('.react-flow__node').last();
    await created.dblclick();
    const editor = page.getByRole('dialog', { name: /Markdown\s*编辑器/ });
    await expect(editor).toBeVisible();

    // Markdown 正文在 CodeMirror 里，直接改它的内容再触发输入。
    const cm = editor.locator('.markdown-codemirror .cm-content');
    await expect(cm).toBeVisible();
    await cm.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('# 产品愿景');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('写回测试。');
    await editor.getByRole('button', { name: /完成|保存/ }).first().click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    // 原文件被改写，而不是在 nodes/ 下多出一份副本。
    const after = await readFixtureFile(page, 'docs/产品愿景.md');
    expect(after).toContain('写回测试。');

    const files = await listFixtureFiles(page);
    const copies = files.filter(
      (path) => path.startsWith('nodes/') && path.includes('产品愿景'),
    );
    expect(copies).toEqual([]);
  });
});

test.describe('写回的安全边界', () => {
  test('只在节点里改正文；媒体与子画布文件不会被写坏', async ({ page }) => {
    await openSampleProject(page);

    // 打开子画布卡片 → 应该真的进了那张画布（而不是提示格式无法识别）。
    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ hasText: /^子画布/ })
      .first()
      .click();
    const box = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      box!.x + box!.width * 0.4,
      box!.y + box!.height * 0.4,
    );
    await page.mouse.down();
    await page.mouse.up();
    const createPrompt = page.getByRole('dialog', { name: '新建画布' });
    await createPrompt.getByPlaceholder('画布名称').fill('安全边界画布');
    await createPrompt.getByRole('button', { name: '创建' }).click();
    await expect(createPrompt).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    // 子画布文件必须仍然是合法的画布文档，不能被节点数据覆盖。
    const child = await readFixtureFile(
      page,
      'canvases/安全边界画布.gnote.json',
    );
    const parsed = JSON.parse(child as string);
    expect(parsed.format).toBe('gamenote/canvas');
    expect(Array.isArray(parsed.nodes)).toBe(true);

    // 2D 关卡文件仍要保留 rows/legend，不能被换成节点 JSON。
    const level = JSON.parse(
      (await readFixtureFile(page, 'levels/工作台布局.glevel.json')) as string,
    );
    expect(Array.isArray(level.rows)).toBe(true);
    expect(level.rows.length).toBeGreaterThan(0);
    expect(level.legend).toBeTruthy();

    // 3D 关卡文件保留 objects。
    const scene = JSON.parse(
      (await readFixtureFile(page, 'levels/体块草图.g3d.json')) as string,
    );
    expect(scene.format).toBe('gamenote/level3d');
    expect(Array.isArray(scene.objects)).toBe(true);
  });
});
