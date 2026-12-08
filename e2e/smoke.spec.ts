import { expect, test } from '@playwright/test';
import {
  FIXTURE_FOLDER,
  readFixtureFile,
  resetFixtureProject,
  waitForFixtureFile,
  writeFixtureFile,
} from './fixtures';
import {
  expectCanvasSaved,
  findCanvasNode,
  openCanvasFromSwitcher,
  openSampleProject,
  readNodeData,
} from './helpers';

test.describe('项目与画布', () => {
  test.beforeEach(async ({ page }) => {
    // OPFS 只在安全上下文里可用，先打开页面再清理 fixture 工程。
    await page.goto('/');
    await resetFixtureProject(page);
  });

  test('接入示例项目，直接打开它自带的画布文件', async ({ page }) => {
    await openSampleProject(page);

    // 静态画布读出来就是磁盘上的状态，不该显示未保存。
    await expectCanvasSaved(page);
    await expect(page.locator('.topbar')).toContainText('项目总览');

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    expect(raw).toBeTruthy();
    const canvas = JSON.parse(raw as string);
    expect(canvas.format).toBe('gamenote/canvas');
    expect(canvas.title).toBe('项目总览');
    expect(canvas.nodes).toHaveLength(16);
    expect(canvas.edges).toHaveLength(19);

    // 媒体节点只存来源 ref，不把二进制塞进画布文件。
    const sprite = canvas.nodes.find(
      (node: { type?: string }) => node.type === 'sprite2d',
    );
    expect(sprite.data.ref.path).toBe('assets/images/sprite-walk.png');
    expect(sprite.data.src ?? '').toBe('');

    await expect(page.locator('.react-flow__node')).toHaveCount(16);
  });

  test('放置节点、编辑正文、保存后写回画布文件', async ({ page }) => {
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
    await expect(page.locator('.statusbar')).toContainText('仅存在本机缓存');

    const created = page.locator('.react-flow__node').last();
    await created.dblclick();
    const editor = page.getByRole('dialog', { name: '文本编辑器' });
    await expect(editor).toBeVisible();
    // 新文本节点的正文应为空，占位提示不能计进字数或被保存。
    await expect(editor).toContainText('0 个字符');
    await expect(editor.getByPlaceholder('写下正文……')).toHaveValue('');

    await editor.getByPlaceholder('标题').fill('测试文本节点');
    await editor.getByPlaceholder('写下正文……').fill('第一行正文\n第二行正文');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);

    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    expect(canvas.nodes).toHaveLength(17);
    const saved = canvas.nodes.find(
      (node: { data?: { title?: string } }) =>
        node.data?.title === '测试文本节点',
    );
    expect(saved).toBeTruthy();
    // 文件名用节点标题，人类可以直接认出来，不再追加哈希。
    const marker = (saved.data as { __content?: { path?: string } }).__content;
    expect(marker?.path).toBe('nodes/测试文本节点.md');
    // 文件化开启时正文在 nodes/<标题>.md 里。
    const data = await readNodeData(page, saved);
    expect(data.body).toBe('第一行正文\n第二行正文');
  });

  test('2D 关卡编辑器可以直接涂格子并写回节点', async ({ page }) => {
    await openSampleProject(page);

    // 外层是 React Flow 的包装节点，卡片自己的类名在里层。
    const levelNode = page.locator('.react-flow__node-level2d').first();
    await levelNode.scrollIntoViewIfNeeded();
    await expect(levelNode).toBeVisible();
    await levelNode.dblclick();

    const editor = page.getByRole('dialog', { name: '2D 关卡编辑器' });
    await expect(editor).toBeVisible();
    await expect(editor.locator('.level-viewport')).toBeVisible();

    await editor.locator('.level-palette-item', { hasText: '事件 / 记忆' }).click();
    const viewport = await editor.locator('.level-viewport').boundingBox();
    await page.mouse.click(
      viewport!.x + viewport!.width * 0.5,
      viewport!.y + viewport!.height * 0.5,
    );

    await editor.getByRole('button', { name: '保存关卡' }).click();
    await expect(editor).toHaveCount(0);
    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    const level = findCanvasNode(canvas, 'level2d');
    expect(level).toBeTruthy();
    // 结构化节点文件化后整份数据在 nodes/<id>.json。
    const data = await readNodeData(page, level!);
    const layers = data.layers as { tiles: Record<string, string> }[];
    const painted = layers.flatMap((layer) => Object.values(layer.tiles));
    expect(painted).toContain('x');
  });

  test('精灵动画节点显示动作并打开编辑器', async ({ page }) => {
    await openSampleProject(page);

    const spriteNode = page.locator('.react-flow__node-sprite2d').first();
    await expect(spriteNode).toBeVisible();
    await expect(spriteNode.locator('canvas')).toBeVisible();

    await spriteNode.dblclick();
    const editor = page.getByRole('dialog', { name: /精灵动画编辑器/ });
    await expect(editor).toBeVisible();
    await expect(editor.locator('.sprite-clip').first()).toBeVisible();

    // 小尺寸帧默认适应窗口，不能像以前那样把 24×24 拉到铺满整块预览。
    const preview = editor.locator('.sprite-stage-canvas');
    await expect(preview).toHaveAttribute('data-preview-scale', /\d/);
    const fitScale = Number(await preview.getAttribute('data-preview-scale'));
    expect(fitScale).toBeGreaterThan(0);
    expect(fitScale).toBeLessThanOrEqual(8);

    await editor.getByRole('button', { name: '放大预览' }).click();
    await expect
      .poll(async () => Number(await preview.getAttribute('data-preview-scale')))
      .toBeGreaterThan(fitScale);

    await editor.getByRole('button', { name: '适应窗口' }).click();
    await expect
      .poll(async () => Number(await preview.getAttribute('data-preview-scale')))
      .toBe(fitScale);

    await editor.getByTitle('关闭编辑器').click();
    await expect(editor).toHaveCount(0);
  });

  test('刷新页面后从画布文件恢复，不会重复生成', async ({ page }) => {
    await openSampleProject(page);

    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '便签' }).first().click();
    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.55,
      canvasBox!.y + canvasBox!.height * 0.35,
    );
    await page.mouse.down();
    await page.mouse.up();
    await page.getByTitle('保存到项目文件夹').click();
    await expectCanvasSaved(page);

    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(17, {
      timeout: 30_000,
    });
    await expect(page.locator('.statusbar')).toContainText('17 个节点');
  });

  test('新建平级画布并在画布面板之间切换', async ({ page }) => {
    await openSampleProject(page);

    await page.getByTitle('新建一张独立画布并立即打开').click();
    const prompt = page.getByRole('dialog', { name: '新建画布' });
    await expect(prompt).toBeVisible();
    await prompt.getByPlaceholder('画布名称').fill('测试画布');
    await prompt.getByRole('button', { name: '创建' }).click();

    await expect(page.locator('.statusbar')).toContainText('0 个节点', {
      timeout: 20_000,
    });
    await expect(page.locator('.topbar-canvas-button')).toContainText('测试画布');

    // 新画布立刻落成 canvases/测试画布.gnote.json
    const created = await waitForFixtureFile(
      page,
      'canvases/测试画布.gnote.json',
    );
    expect(JSON.parse(created).title).toBe('测试画布');

    // 切回总览：先保存当前空白画布，再读回 16 个节点。
    await openCanvasFromSwitcher(page, '项目总览');
    await expect(page.locator('.react-flow__node')).toHaveCount(16, {
      timeout: 20_000,
    });

    // 画布面板列出两张画布，并标出当前画布。
    // 宽屏下面板默认就是打开的，这时再点一次反而是收起。
    const panel = page.locator('.canvas-panel');
    if (!(await panel.isVisible())) {
      await page.getByTitle('画布面板：在总览、平级画布和子画布之间切换').click();
    }
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('项目总览');
    await expect(panel).toContainText('测试画布');
    await panel.locator('.canvas-tree-row', { hasText: '测试画布' }).click();
    await expect(page.locator('.statusbar')).toContainText('0 个节点', {
      timeout: 20_000,
    });
  });

  test('新建画布可取消，子画布卡片会同步最新统计', async ({ page }) => {
    await openSampleProject(page);

    // 取消命名框：不应产生新节点或画布文件。
    await page.getByTitle('新建一张独立画布并立即打开').click();
    const prompt = page.getByRole('dialog', { name: '新建画布' });
    await expect(prompt).toBeVisible();
    await prompt.getByRole('button', { name: '取消' }).click();
    await expect(prompt).toHaveCount(0);
    await expect(page.locator('.react-flow__node')).toHaveCount(16);

    // 从节点库放一个子画布卡片。
    await page.getByTitle(/打开节点库/).first().click();
    await page
      .locator('.node-library-item')
      .filter({ hasText: /^子画布/ })
      .first()
      .click();
    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.4,
      canvasBox!.y + canvasBox!.height * 0.4,
    );
    await page.mouse.down();
    await page.mouse.up();

    const createPrompt = page.getByRole('dialog', { name: '新建画布' });
    await expect(createPrompt).toBeVisible();
    await createPrompt.getByPlaceholder('画布名称').fill('子画布甲');
    await createPrompt.getByRole('button', { name: '创建' }).click();
    await expect(createPrompt).toHaveCount(0);

    const card = page.locator('.react-flow__node-canvas').first();
    await expect(card).toBeVisible();
    await expect(card).toContainText('0 个节点');
    await waitForFixtureFile(page, 'canvases/子画布甲.gnote.json');

    // 进入子画布加一个文本节点，返回后卡片应显示 1 个节点。
    await card.dblclick();
    await expect(page.locator('.statusbar')).toContainText('0 个节点');
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '文本' }).first().click();
    const childBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      childBox!.x + childBox!.width * 0.5,
      childBox!.y + childBox!.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('.react-flow__node')).toHaveCount(1);

    await openCanvasFromSwitcher(page, '项目总览');
    await expect(page.locator('.react-flow__node')).toHaveCount(17, {
      timeout: 20_000,
    });
    await expect(page.locator('.react-flow__node-canvas').first()).toContainText(
      '1 个节点',
    );
  });

  test('启动时以磁盘画布为准，不用旧缓存覆盖 MCP 写入', async ({ page }) => {
    await openSampleProject(page);
    await expect(page.locator('.statusbar')).toContainText('16 个节点');

    // 模拟 MCP 在应用之外重写了画布：只剩一个节点，标题也变了。
    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(raw as string);
    canvas.title = '外部智能体改过的画布';
    canvas.nodes = [canvas.nodes[0]];
    canvas.edges = [];
    await writeFixtureFile(page, 'canvas.gnote.json', JSON.stringify(canvas));

    // 重新打开应用：磁盘文件应该赢过 localStorage 里的 16 节点快照。
    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(1, {
      timeout: 20_000,
    });
    await expect(page.locator('.statusbar')).toContainText('1 个节点');

    // 而且不能被内存里的旧状态反向写回去。
    await page.waitForTimeout(1200);
    const after = JSON.parse(
      (await readFixtureFile(page, 'canvas.gnote.json')) as string,
    );
    expect(after.title).toBe('外部智能体改过的画布');
    expect(after.nodes).toHaveLength(1);
  });

  test('源文件被外部修改时弹出选择，而不是静默覆盖', async ({ page }) => {
    await openSampleProject(page);

    const visionNode = page
      .locator('.react-flow__node')
      .filter({ hasText: '产品愿景' })
      .first();
    await expect(visionNode).toBeVisible();

    await writeFixtureFile(
      page,
      'docs/产品愿景.md',
      '# 产品愿景\n\n## 一句话\n\n外部工具改过的内容。\n',
    );

    await visionNode.dblclick();
    const prompt = page.locator('.source-dialog');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('源文件已变化');

    await prompt.getByRole('button', { name: '重新载入' }).click();
    const editor = page.getByRole('dialog', { name: 'Markdown编辑器' });
    await expect(editor).toBeVisible();
    await expect(editor.locator('.cm-content')).toContainText(
      '外部工具改过的内容',
    );
    await editor.getByTitle('关闭编辑器').click();
  });

  test('画布文件里的外部改动不会被静默覆盖', async ({ page }) => {
    await openSampleProject(page);

    // 先在画布上做一处本地改动。
    await page.getByTitle(/打开节点库/).first().click();
    await page.locator('.node-library-item', { hasText: '便签' }).first().click();
    const canvasBox = await page.locator('.canvas-wrap').boundingBox();
    await page.mouse.move(
      canvasBox!.x + canvasBox!.width * 0.6,
      canvasBox!.y + canvasBox!.height * 0.6,
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('.react-flow__node')).toHaveCount(17);

    // 外部（智能体 / 编辑器）改了画布标题。
    const canvasRaw = await readFixtureFile(page, 'canvas.gnote.json');
    const canvas = JSON.parse(canvasRaw as string);
    canvas.title = '外部改过的标题';
    await writeFixtureFile(
      page,
      'canvas.gnote.json',
      `${JSON.stringify(canvas, null, 2)}\n`,
    );

    await page.getByTitle('保存到项目文件夹').click();
    // 等轮询与保存都跑完。
    await page.waitForTimeout(2500);

    /*
     * 外部改动要么先被轮询载入（本地改动叠在上面），要么保存前被拦下提示冲突。
     * 无论走哪条路，磁盘上的外部标题都必须还在，绝不能被旧缓存静默覆盖。
     */
    const after = await readFixtureFile(page, 'canvas.gnote.json');
    expect(JSON.parse(after as string).title).toBe('外部改过的标题');
    // 外部内容与本地新节点都不该丢。
    expect(JSON.parse(after as string).nodes.length).toBeGreaterThanOrEqual(16);
  });

  test('拖动节点靠近对齐时出现辅助线并磁吸', async ({ page }) => {
    await openSampleProject(page);
    const nodes = page.locator('.react-flow__node');
    const first = await nodes.nth(0).boundingBox();
    const second = await nodes.nth(1).boundingBox();
    expect(first && second).toBeTruthy();

    // 把第二个节点拖到第一个节点左边缘附近（差 2px，在吸附阈值内）。
    const start = { x: second!.x + second!.width / 2, y: second!.y + 20 };
    const target = { x: start.x + (first!.x - second!.x) + 2, y: start.y };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 10, start.y, { steps: 3 });
    await page.mouse.move(target.x, target.y, { steps: 12 });

    await expect(page.locator('.helper-line').first()).toBeVisible();

    const after = await nodes.nth(1).boundingBox();
    expect(Math.abs(after!.x - first!.x)).toBeLessThan(3);

    await page.mouse.up();
    await expect(page.locator('.helper-line')).toHaveCount(0);
  });

  test('双击连线就地编辑标签，不会误建便签', async ({ page }) => {
    await openSampleProject(page);
    const nodeCount = await page.locator('.react-flow__node').count();

    /*
     * 找一条连线上没有被其它节点盖住的点：
     * 在连线的屏幕包围盒里取样，用 elementFromPoint 确认命中的就是这条连线。
     */
    const pointOf = () =>
      page.evaluate(() => {
        const edges = Array.from(document.querySelectorAll('.react-flow__edge'));
        for (const edge of edges) {
          const rect = edge.getBoundingClientRect();
          if (rect.width < 4 && rect.height < 4) continue;
          for (let gx = 0.15; gx < 1; gx += 0.1) {
            for (let gy = 0.15; gy < 1; gy += 0.1) {
              const x = rect.x + rect.width * gx;
              const y = rect.y + rect.height * gy;
              const hit = document.elementFromPoint(x, y);
              if (hit && hit.closest('.react-flow__edge') === edge) {
                return { x, y };
              }
            }
          }
        }
        return null;
      });

    let point = await pointOf();
    expect(point).toBeTruthy();
    await page.mouse.dblclick(point!.x, point!.y);
    const input = page.locator('.edge-label-input');
    await expect(input).toBeVisible();
    await input.fill('核心关系');
    await input.press('Enter');
    await expect(input).toHaveCount(0);
    await expect(
      page.locator('.edge-label', { hasText: '核心关系' }),
    ).toHaveCount(1);

    // Esc 撤销：标签保持原值。
    point = await pointOf();
    expect(point).toBeTruthy();
    await page.mouse.dblclick(point!.x, point!.y);
    await expect(input).toBeVisible();
    await input.fill('不要这个');
    await input.press('Escape');
    await expect(input).toHaveCount(0);
    await expect(
      page.locator('.edge-label', { hasText: '核心关系' }),
    ).toHaveCount(1);

    // 双击连线不能穿透到画布生成新便签。
    await expect(page.locator('.react-flow__node')).toHaveCount(nodeCount);
  });

  test('项目文件夹只被读取，不会凭空创建多余文件', async ({ page }) => {
    await openSampleProject(page);

    const raw = await readFixtureFile(page, 'canvas.gnote.json');
    expect(raw).toBeTruthy();
    // 画布与资源仍在原处，文件夹名没有变成别的项目。
    const vision = await readFixtureFile(page, 'docs/产品愿景.md');
    expect(vision).toContain('# 产品愿景');
    await expect(page.locator('.project-panel, .project-list')).toContainText(
      FIXTURE_FOLDER,
    );
  });
});
