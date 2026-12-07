import { expect, test } from '@playwright/test';
import { openSampleProject } from './helpers';

/**
 * 四个领域模块：节点能放进画布，并且打开对应编辑器。
 * - 章节 / 剧本 / 知识卡 / 团务记录 → 各自命名的长文编辑器
 * - 场景卡等 → 结构化编辑器
 * - 故事大纲 / 分镜板 / 剧情分支 → 带画布预览的结构化编辑器
 */

async function placeNode(
  page: import('@playwright/test').Page,
  label: RegExp,
  index: number,
) {
  await page.getByTitle(/打开节点库/).first().click();
  await page
    .locator('.node-library-item')
    .filter({ hasText: label })
    .first()
    .click();
  await expect(page.locator('.placement-layer')).toBeVisible();
  const box = await page.locator('.canvas-wrap').boundingBox();
  await page.mouse.click(
    box!.x + box!.width * (0.3 + index * 0.08),
    box!.y + box!.height * (0.3 + (index % 3) * 0.12),
  );
  await expect(page.locator('.placement-layer')).toHaveCount(0);
}

test.describe('领域模块的节点与编辑器', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openSampleProject(page);
  });

  test('节点库按新模块分组', async ({ page }) => {
    await page.getByTitle(/打开节点库/).first().click();
    const tabs = page.locator('.node-library-tab');
    for (const name of ['小说创作', '视频分镜', '知识管理', 'TRPG 与互动叙事']) {
      await expect(tabs.filter({ hasText: name })).toHaveCount(1);
    }

    await tabs.filter({ hasText: '小说创作' }).click();
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^章节/ }),
    ).toHaveCount(1);
    // 别的模块的节点不应该出现在这个标签下。
    await expect(
      page.locator('.node-library-item').filter({ hasText: /^镜头卡/ }),
    ).toHaveCount(0);
  });

  test('章节打开章节编辑器，改标题后卡片同步', async ({ page }) => {
    await placeNode(page, /^章节/, 0);
    const node = page.locator('.react-flow__node-chapter').last();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '章节编辑器' });
    await expect(editor).toBeVisible();
    await editor.getByPlaceholder('标题').fill('第一章 · 雾港');
    await editor.getByPlaceholder('写下正文……').fill('雨落在旧码头上。');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
    await expect(node).toContainText('第一章 · 雾港');
    await expect(node).toContainText('雨落在旧码头上。');
  });

  test('场景卡和术语表打开结构化编辑器，能保存修改', async ({ page }) => {
    await placeNode(page, /^场景卡/, 1);
    const scene = page.locator('.react-flow__node-scene').last();
    await scene.dblclick();
    const editor = page.getByRole('dialog', { name: '场景编辑器' });
    await expect(editor).toBeVisible();
    // 改标题并保存；保存会同时关闭编辑器。
    await editor.locator('[data-field="title"]').fill('雨夜的灯塔');
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(editor).toHaveCount(0);
    await expect(scene).toContainText('雨夜的灯塔');

    await placeNode(page, /^术语表/, 2);
    const glossary = page.locator('.react-flow__node-glossary').last();
    await glossary.dblclick();
    await expect(
      page.getByRole('dialog', { name: '术语表编辑器' }),
    ).toBeVisible();
  });

  test('故事大纲和剧情分支带画布预览', async ({ page }) => {
    await placeNode(page, /^故事大纲/, 0);
    const outline = page.locator('.react-flow__node-outline').last();
    await outline.dblclick();
    const editor = page.getByRole('dialog', { name: '故事大纲编辑器' });
    await expect(editor).toBeVisible();
    // 图表预览里有可交互画布。
    await expect(editor.locator('.design-canvas').first()).toBeVisible();
    await editor.getByTitle('关闭编辑器').click();

    await placeNode(page, /^剧情分支/, 2);
    const branch = page.locator('.react-flow__node-branch').last();
    await branch.dblclick();
    await expect(
      page.getByRole('dialog', { name: '剧情分支编辑器' }),
    ).toBeVisible();
  });

  test('章节编辑器：工具条、[[引用、目标字数与自动保存', async ({ page }) => {
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^章节/, 1);
    const chapter = page.locator('.react-flow__node-chapter').last();
    await chapter.dblclick();
    const editor = page.getByRole('dialog', { name: '章节编辑器' });
    const area = editor.locator('.writing-area');
    await expect(area).toBeVisible();
    const foot = editor.locator('.editor-foot');

    // 工具条：没有选区时插入占位文字。
    await editor.getByTitle('粗体').click();
    await expect(area).toHaveValue(/\*\*粗体\*\*/);

    // [[ 引用画布上的节点。
    await area.fill('雨夜，我遇见了 ');
    await area.pressSequentially('[[', { delay: 60 });
    const suggest = editor.locator('.ref-suggest');
    await expect(suggest).toBeVisible();
    await suggest.getByRole('option', { name: '无名旅人' }).click();
    await expect(area).toHaveValue(/\[\[无名旅人\]\]/);

    // 目标字数与进度。
    const target = editor.locator('.writing-target input');
    await target.fill('500');
    await expect(target).toHaveValue('500');
    await expect(foot).toContainText('%');

    // 继续输入后停顿 5 秒自动保存；保存过就不再弹未保存确认。
    await area.pressSequentially('。', { delay: 30 });
    await expect(foot).toContainText('未保存');
    await expect(foot).toContainText('已自动保存', { timeout: 12_000 });

    let asked = false;
    page.on('dialog', async (dialog) => {
      asked = true;
      await dialog.dismiss();
    });
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(editor).toHaveCount(0);
    expect(asked).toBe(false);
    await expect(chapter).toContainText('无名旅人');
  });

  test('剧本编辑器：格式快捷输入与预览', async ({ page }) => {
    await placeNode(page, /^剧本/, 0);
    await page.locator('.react-flow__node-script').last().dblclick();
    const editor = page.getByRole('dialog', { name: '剧本编辑器' });
    const area = editor.locator('.writing-area');
    const preview = editor.locator('.script-preview');

    // 场景标题：写进正文，预览里是加粗的场景行。
    await editor.getByTitle('场景标题').click();
    await expect(area).toHaveValue(/内景/);
    await expect(preview.locator('.script-line.is-scene')).toHaveCount(1);

    // 角色名后回车自动进入对白缩进。
    await area.fill('老周');
    await area.press('Enter');
    await expect(area).toHaveValue('老周\n　　　　');

    // 对白后回车回到动作行。
    await area.pressSequentially('你们来晚了。');
    await area.press('Enter');
    const value = await area.inputValue();
    expect(value.endsWith('\n')).toBe(true);
    expect(value.endsWith('\n　　　　')).toBe(false);

    // 预览里角色名居中、对白缩进。
    await expect(preview.locator('.script-line.is-character')).toContainText('老周');
    await expect(preview.locator('.script-line.is-dialogue')).toContainText(
      '你们来晚了',
    );

    // 转场右对齐。
    await editor.getByTitle('转场（右对齐）').click();
    await expect(preview.locator('.script-line.is-transition')).toHaveCount(1);

    // 仅编辑模式隐藏预览。
    await editor.getByRole('button', { name: '编辑', exact: true }).click();
    await expect(preview).toHaveCount(0);
  });

  test('线索卡：图片、获取方式、内容、状态与指向', async ({ page }) => {
    await placeNode(page, /^NPC 卡/, 0);
    await placeNode(page, /^线索卡/, 1);
    await page.locator('.react-flow__node-clue').last().dblclick();
    const editor = page.getByRole('dialog', { name: '线索编辑器' });
    const card = editor.locator('.clue-card');
    await expect(card).toBeVisible();

    // 线索照片 / 手稿。
    await card
      .locator('input[type=file]')
      .setInputFiles('examples/gamenote-design/assets/images/sprite-walk.png');
    await expect(card.locator('.clue-image img')).toBeVisible();

    // 获取方式双击改字。
    await card.locator('.clue-block.is-source .clue-editable').dblclick();
    const input = card.locator('.clue-inline-input');
    await input.fill('在守夜人的抽屉里找到');
    await input.press('Control+Enter');
    await expect(card.locator('.clue-block.is-source')).toContainText('抽屉');

    // 状态：已发现 → 已分析，卡片变绿。
    await card.getByRole('button', { name: '已分析' }).click();
    await expect(card).toHaveClass(/is-analyzed/);

    // 指向：关联 NPC。
    await card.getByRole('button', { name: '关联节点' }).click();
    await card
      .locator('.clue-target-picker button')
      .filter({ hasText: '守夜人' })
      .click();
    await expect(card.locator('.clue-target-chip')).toContainText('守夜人');

    // 右侧专属字段与卡片双向同步。
    const fields = editor.locator('.structured-fields');
    await expect(fields.locator('[data-field="clueSource"]')).toHaveValue(
      '在守夜人的抽屉里找到',
    );
    await fields
      .locator('[data-field="clueContent"]')
      .fill('一张被烧掉一半的货单。');
    await expect(card.locator('.clue-block.is-content')).toContainText(
      '烧掉一半',
    );
    await fields.getByRole('button', { name: '未发现' }).click();
    await expect(card).toHaveClass(/is-hidden/);
  });

  test('战役总览：备战信息、进度轴、关联阵容与双击改字', async ({ page }) => {
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^战役卡/, 1);
    await page.locator('.react-flow__node-campaign').last().dblclick();
    const editor = page.getByRole('dialog', { name: '战役编辑器' });
    const board = editor.locator('.campaign-board');
    await expect(board).toBeVisible();

    // 备战信息、目标和进度轴。
    await expect(board.locator('.campaign-fact')).toHaveCount(3);
    await expect(board.locator('.campaign-brief-row.is-goal')).toContainText(
      '查清灯塔',
    );
    await expect(board.locator('.campaign-act')).toHaveCount(3);
    await expect(board.locator('.campaign-act').nth(1)).toHaveClass(/is-active/);

    // 点圆点推进状态：已完成的下一档回到未开始。
    await board
      .locator('.campaign-act')
      .first()
      .locator('.campaign-act-dot')
      .click();
    await expect(board.locator('.campaign-act').first()).toHaveClass(/is-todo/);

    // 双击改核心目标。
    await board
      .locator('.campaign-brief-row.is-goal .campaign-editable')
      .dblclick();
    const input = board.locator('.campaign-inline-input');
    await input.fill('把货单带回镇上。');
    await input.press('Control+Enter');
    await expect(board.locator('.campaign-brief-row.is-goal')).toContainText(
      '把货单带回镇上。',
    );

    // 关联出场角色。
    await board.getByRole('button', { name: '关联节点' }).click();
    await board
      .locator('.campaign-cast-picker button')
      .filter({ hasText: '无名旅人' })
      .click();
    await expect(board.locator('.campaign-cast-chip')).toContainText('无名旅人');

    // 右侧战役字段同步到封面。
    const fields = editor.locator('.structured-fields');
    await fields.locator('[data-field="playerCount"]').fill('4 人');
    await expect(
      board.locator('.campaign-fact', { hasText: '玩家人数' }),
    ).toContainText('4 人');
    await fields.locator('[data-field="villain"]').fill('议员');
    await expect(board.locator('.campaign-brief-row.is-villain')).toContainText(
      '议员',
    );
  });

  test('术语表：字典表格、搜索筛选、双击改字与导出', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await placeNode(page, /^术语表/, 0);
    await page.locator('.react-flow__node-glossary').last().dblclick();
    const editor = page.getByRole('dialog', { name: '术语表编辑器' });
    const card = editor.locator('.glossary-card');
    await expect(card).toBeVisible();
    const rows = card.locator('.glossary-table tbody tr');
    await expect(rows).toHaveCount(3);

    // 搜索：按缩写定位。
    const search = card.getByPlaceholder('搜索术语、缩写或定义…');
    await search.fill('MOD');
    await expect(rows).toHaveCount(1);
    await search.fill('');

    // 首字母筛选。
    await card.locator('.glossary-index').getByRole('button', { name: '画' }).click();
    await expect(rows).toHaveCount(1);
    await card
      .locator('.glossary-index')
      .getByRole('button', { name: '全部' })
      .click();

    // 双击定义就地改字。
    const first = rows.first();
    await first.locator('td.is-definition .glossary-cell').dblclick();
    const input = card.locator('.glossary-inline-input');
    await input.fill('新定义：团队统一叫法。');
    await input.press('Control+Enter');
    await expect(first).toContainText('新定义：团队统一叫法。');

    // 添加与删除。
    await card.getByRole('button', { name: '添加', exact: true }).click();
    await expect(rows).toHaveCount(4);
    await rows.last().hover();
    await rows.last().locator('.glossary-remove').click();
    await expect(rows).toHaveCount(3);

    // 一键复制 Markdown 表格。
    await card.getByRole('button', { name: '复制表格' }).click();
    await expect(card.getByRole('button', { name: '已复制' })).toBeVisible();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain('| 缩写 | 术语 | 定义 | 禁用写法 |');
    expect(clip).toContain('新定义：团队统一叫法。');

    // 导出 CSV。
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      card.getByRole('button', { name: 'CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('术语表.csv');
  });

  test('知识卡：Markdown 预览、代码块、公式与 [[ 引用', async ({ page }) => {
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^知识卡/, 1);
    await page.locator('.react-flow__node-knowledge').last().dblclick();
    const editor = page.getByRole('dialog', { name: '知识卡编辑器' });
    const area = editor.locator('.writing-area');
    const preview = editor.locator('.knowledge-preview');
    await expect(preview).toBeVisible();

    await area.fill(
      '# 记忆曲线\n\n复习**越早越好**。\n\n```ts\nconst a = 1;\n```\n\n公式 $E = mc^2$。',
    );
    await expect(preview.locator('h1')).toHaveText('记忆曲线');
    await expect(preview.locator('strong')).toHaveText('越早越好');
    await expect(preview.locator('pre code')).toContainText('const a = 1;');
    // 公式是真正排版出来的，不是原样显示 $...$。
    await expect(preview.locator('.katex').first()).toBeVisible();

    // [[ 引用画布上的节点。
    await area.press('Control+End');
    await area.pressSequentially('\n\n[[', { delay: 60 });
    await editor
      .locator('.ref-suggest')
      .getByRole('option', { name: '无名旅人' })
      .click();
    await expect(area).toHaveValue(/\[\[无名旅人\]\]/);
  });

  test('分镜板：镜头卡片流、分镜图、专业字段与就地改字', async ({ page }) => {
    await placeNode(page, /^分镜板/, 0);
    await page.locator('.react-flow__node-storyboard').last().dblclick();
    const editor = page.getByRole('dialog', { name: '分镜板编辑器' });
    const board = editor.locator('.storyboard-canvas');
    await expect(board).toBeVisible();
    const cards = board.locator('.storyboard-frame:not(.storyboard-new)');
    await expect(cards).toHaveCount(3);

    // 分镜帧是 16:9 的图卡，可以上传画面。
    const first = cards.first();
    const image = first.locator('.storyboard-image');
    const box = await image.boundingBox();
    expect(box!.width / box!.height).toBeGreaterThan(1.6);
    expect(box!.width / box!.height).toBeLessThan(1.9);
    await first
      .locator('input[type=file]')
      .setInputFiles('examples/gamenote-design/assets/images/sprite-walk.png');
    await expect(first.locator('.storyboard-image img')).toBeVisible();

    // 双击标题就地改字。
    await first.locator('.storyboard-editable.is-title').dblclick();
    const input = first.locator('.storyboard-inline-input');
    await input.fill('镜头 01 · 雨夜');
    await input.press('Enter');
    await expect(first).toContainText('镜头 01 · 雨夜');

    // 右侧专业字段同步到卡片。
    const fields = editor.locator('.structured-fields');
    await fields.locator('[data-field="shotSize"]').selectOption('特写');
    await expect(first.locator('.storyboard-chips')).toContainText('特写');
    await fields.locator('[data-field="seconds"]').fill('7');
    await expect(first.locator('.storyboard-chips')).toContainText('7s');

    // 添加和删除镜头。
    await board.locator('.storyboard-add').click();
    await expect(cards).toHaveCount(4);
    await cards.last().locator('.storyboard-remove').click();
    await expect(cards).toHaveCount(3);
  });

  test('伏笔编辑器：埋设点→线索→回收点，状态可点', async ({ page }) => {
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^故事大纲/, 1);
    await placeNode(page, /^章节/, 2);
    await placeNode(page, /^伏笔表/, 3);

    await page.locator('.react-flow__node-foreshadow').last().dblclick();
    const editor = page.getByRole('dialog', { name: '伏笔编辑器' });
    const card = editor.locator('.foreshadow-card');
    await expect(card).toBeVisible();
    // 中间是一条「埋设点 → 线索 → 回收点」的轨道，不是白板。
    await expect(card.locator('.foreshadow-thread')).toBeVisible();
    await expect(card.locator('.foreshadow-knot')).toContainText('第二章');

    // 埋设点。
    await card
      .locator('.foreshadow-anchor.is-plant')
      .getByRole('button', { name: '关联埋设点' })
      .click();
    await card
      .locator('.foreshadow-picker button')
      .filter({ hasText: '故事大纲' })
      .first()
      .click();
    await expect(card.locator('.foreshadow-anchor.is-plant')).toContainText(
      '故事大纲',
    );

    // 回收点。
    await card
      .locator('.foreshadow-anchor.is-payoff')
      .getByRole('button', { name: '关联回收点' })
      .click();
    await card
      .locator('.foreshadow-picker button')
      .filter({ hasText: '新章节' })
      .first()
      .click();
    await expect(card.locator('.foreshadow-anchor.is-payoff')).toContainText(
      '新章节',
    );

    // 载体。
    await card
      .locator('.foreshadow-anchor.is-carrier')
      .getByRole('button', { name: '关联角色 / 物品' })
      .click();
    await card
      .locator('.foreshadow-picker button')
      .filter({ hasText: '无名旅人' })
      .click();
    await expect(card.locator('.foreshadow-anchor.is-carrier')).toContainText(
      '无名旅人',
    );

    // 状态是点出来的：已回收后卡片整体变绿。
    await card.getByRole('button', { name: '已回收' }).click();
    await expect(card).toHaveClass(/is-resolved/);
    await expect(card.locator('.foreshadow-status-pill')).toHaveText('已回收');
  });

  test('故事大纲：双击改字、拉线写条件、关联节点与多线分支', async ({ page }) => {
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^故事大纲/, 1);
    await page.locator('.react-flow__node-outline').last().dblclick();
    const editor = page.getByRole('dialog', { name: '故事大纲编辑器' });
    await expect(editor).toBeVisible();
    const board = editor.locator('.design-canvas');
    await expect(board).toBeVisible();

    // 双击节点名就地改字。
    const start = board.locator('.diagram-canvas-node', { hasText: '开端' });
    await start.locator('strong').dblclick();
    let input = board.locator('.canvas-inline-input');
    await input.fill('序幕');
    await input.press('Enter');
    await expect(
      board.locator('.diagram-canvas-node', { hasText: '序幕' }),
    ).toHaveCount(1);

    // 双击连线标签改字。
    await board
      .locator('.diagram-edge-label-group', { hasText: '建立目标' })
      .dblclick();
    input = board.locator('.canvas-inline-input');
    await input.fill('目标浮现');
    await input.press('Enter');
    await expect(
      board.locator('.diagram-edge-label-group', { hasText: '目标浮现' }),
    ).toHaveCount(1);

    /** 从一个节点的端口拖到另一个节点，松手时会自动弹出标签输入框。 */
    async function connect(fromText: string, toText: string, label: string) {
      const from = board.locator('.diagram-canvas-node', { hasText: fromText });
      const to = board.locator('.diagram-canvas-node', { hasText: toText });
      const port = from.locator('.diagram-port.port-right');
      const portBox = await port.boundingBox();
      const targetBox = await to.boundingBox();
      await page.mouse.move(
        portBox!.x + portBox!.width / 2,
        portBox!.y + portBox!.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        targetBox!.x + targetBox!.width / 2,
        targetBox!.y + targetBox!.height / 2,
        { steps: 10 },
      );
      await page.mouse.up();
      const bubble = board.locator('.canvas-inline-input');
      await expect(bubble).toBeVisible();
      await bubble.fill(label);
      await bubble.press('Enter');
      await expect(
        board.locator('.diagram-edge-label-group', { hasText: label }),
      ).toHaveCount(1);
    }

    // 同一条线可以拉出多条：分支 / 多结局。
    await connect('结局', '发展', '如果玩家回头');
    await connect('结局', '高潮', '另一条线');

    // 把画布上的角色关联到大纲节点。
    const climax = board.locator('.diagram-canvas-node', { hasText: '高潮' });
    await climax.locator('.diagram-node-ref-add').click();
    await board
      .locator('.diagram-node-ref-picker button', { hasText: '无名旅人' })
      .click();
    await expect(climax.locator('.diagram-node-ref')).toContainText('无名旅人');
  });

  test('剧情分支：判定条件可改，连线写条件，汇合节点可用', async ({ page }) => {
    await placeNode(page, /^剧情分支/, 0);
    await page.locator('.react-flow__node-branch').last().dblclick();
    const editor = page.getByRole('dialog', { name: '剧情分支编辑器' });
    const board = editor.locator('.design-canvas');

    // 判断节点上直接显示条件，双击就地改。
    const decision = board.locator('.diagram-canvas-node', {
      hasText: '相信守夜人',
    });
    await expect(decision.locator('.diagram-node-condition')).toHaveText(
      '守夜人信任 ≥ 3',
    );
    await decision.locator('.diagram-node-condition').dblclick();
    const input = board.locator('.canvas-inline-input');
    await input.fill('守夜人信任 ≥ 5');
    await input.press('Enter');
    await expect(decision.locator('.diagram-node-condition')).toHaveText(
      '守夜人信任 ≥ 5',
    );

    // 从判断节点拉线：气泡直接提示写分支条件。
    const port = decision.locator('.diagram-port.port-bottom');
    const portBox = await port.boundingBox();
    const target = board.locator('.diagram-canvas-node', { hasText: '结局' });
    const targetBox = await target.boundingBox();
    await page.mouse.move(
      portBox!.x + portBox!.width / 2,
      portBox!.y + portBox!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      targetBox!.x + targetBox!.width / 2,
      targetBox!.y + targetBox!.height / 2,
      { steps: 8 },
    );
    await page.mouse.up();
    const bubble = board.locator('.canvas-inline-input');
    await expect(bubble).toHaveAttribute('placeholder', /分支条件/);
    await bubble.fill('否');
    await bubble.press('Enter');
    await expect(
      board.locator('.diagram-edge-label-group', { hasText: '否' }),
    ).toHaveCount(1);

    // 右侧表单同步条件，并可把节点改成「汇合」。
    await editor
      .locator('.structured-item', { hasText: '相信守夜人' })
      .locator('.structured-item-main')
      .click();
    const condition = editor.locator('[data-field="condition"]');
    await expect(condition).toHaveValue('守夜人信任 ≥ 5');
    await condition.fill('好感度 > 50');
    await expect(decision.locator('.diagram-node-condition')).toHaveText(
      '好感度 > 50',
    );
    await editor.locator('[data-field="kind"]').selectOption('merge');
    await expect(
      board.locator('.diagram-canvas-node.kind-merge'),
    ).toHaveCount(1);
  });

  test('场景设计板：氛围图、核心标签、戏剧结构与关联角色', async ({ page }) => {
    // 先放一张角色卡，后面把它关联进场景。
    await placeNode(page, /^角色卡/, 0);
    await placeNode(page, /^场景卡/, 1);

    const scene = page.locator('.react-flow__node-scene').last();
    await scene.dblclick();
    const editor = page.getByRole('dialog', { name: '场景编辑器' });
    const board = editor.locator('.scene-board');
    await expect(board).toBeVisible();

    // 氛围图槽位：上传一张真实图片后显示出来。
    await expect(board.locator('.scene-concept')).toBeVisible();
    await board
      .locator('input[type=file]')
      .setInputFiles('examples/gamenote-design/assets/images/sprite-walk.png');
    await expect(board.locator('.scene-concept img')).toBeVisible();

    // 视角 / 时间 / 地点三个核心标签。
    await expect(board.locator('.scene-key')).toHaveCount(3);
    await expect(board.locator('.scene-key', { hasText: '时间' })).toContainText(
      '雨夜',
    );

    // 戏剧结构三段。
    await expect(board.locator('.scene-drama-box')).toHaveCount(3);
    await expect(board.locator('.scene-drama-box', { hasText: '冲突' })).toContainText(
      '守夜人',
    );

    // 双击标签就地改字。
    await board
      .locator('.scene-key', { hasText: '时间' })
      .locator('.scene-editable')
      .dblclick();
    const input = board.locator('.scene-inline-input');
    await input.fill('深夜 · 23:40');
    await input.press('Control+Enter');
    await expect(board.locator('.scene-key', { hasText: '时间' })).toContainText(
      '深夜',
    );

    // 关联画布上的角色。
    await board.getByRole('button', { name: '关联节点' }).click();
    await board
      .locator('.scene-cast-picker button')
      .filter({ hasText: '无名旅人' })
      .click();
    await expect(board.locator('.scene-cast-chip')).toHaveCount(1);
    await expect(board.locator('.scene-cast-chip')).toContainText('无名旅人');
  });

  test('NPC 档案卡有头像槽和重点分区，双击可改字', async ({ page }) => {
    await placeNode(page, /^NPC 卡/, 1);
    const npc = page.locator('.react-flow__node-npc').last();
    await npc.dblclick();
    const editor = page.getByRole('dialog', { name: 'NPC 编辑器' });
    await expect(editor).toBeVisible();

    const card = editor.locator('.profile-card');
    await expect(card).toBeVisible();
    await expect(card.locator('.profile-avatar')).toBeVisible();
    // 「核心动机」「隐藏秘密」是重点分区，排版上单独强调。
    await expect(card.locator('.profile-section.is-key')).toHaveCount(2);
    await expect(card).toContainText('核心动机');
    await expect(card).toContainText('隐藏秘密');

    // 双击就地改字，回车提交。
    await card.locator('.profile-title strong').dblclick();
    const input = card.locator('.profile-inline-input');
    await input.fill('守夜人 · 小周');
    await input.press('Enter');
    await expect(card.locator('.profile-title strong')).toHaveText(
      '守夜人 · 小周',
    );
  });

  test('团务记录：Markdown 预览、时间戳、分割线与粘贴图片', async ({ page }) => {
    await placeNode(page, /^团务记录/, 0);
    await page.locator('.react-flow__node-session').last().dblclick();
    const editor = page.getByRole('dialog', { name: '团务记录编辑器' });
    const area = editor.locator('.writing-area');
    const preview = editor.locator('.knowledge-preview');
    await expect(preview).toBeVisible();

    // 时间戳与分割线。
    await editor.getByTitle('插入时间戳').click();
    await expect(area).toHaveValue(/- \*\*\d{2}:\d{2}\*\*/);
    await editor.getByTitle('插入分割线').click();
    await expect(area).toHaveValue(/---/);
    await expect(preview.locator('hr')).toHaveCount(1);

    // Markdown 标题与列表。
    await area.fill('# 第 3 次团\n\n- 找到货单');
    await expect(preview.locator('h1')).toHaveText('第 3 次团');
    await expect(preview.locator('li')).toContainText('找到货单');

    // 粘贴图片：构造一个带 clipboardData 的 paste 事件。
    await page.evaluate(() => {
      const base64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const file = new File([bytes], 'shot.png', { type: 'image/png' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const target = document.querySelector('.writing-area')!;
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: transfer });
      target.dispatchEvent(event);
    });
    await expect(area).toHaveValue(/!\[shot\]\(data:image\/png;base64,/);
    await expect(preview.locator('img')).toHaveCount(1);
  });

  test('问题卡是可翻转的问答卡，掌握程度一键切换', async ({ page }) => {
    await placeNode(page, /^问题卡/, 0);
    const node = page.locator('.react-flow__node-question').last();
    await node.dblclick();
    const editor = page.getByRole('dialog', { name: '问题卡编辑器' });
    await expect(editor).toBeVisible();

    const card = editor.locator('.question-card');
    await expect(card).toContainText('为什么节点要按模块分组？');
    // 默认只显示正面，答案折叠。
    await expect(card.locator('.question-front')).toBeVisible();
    await expect(card.locator('.question-back')).toHaveCount(0);

    // 按钮翻转。
    await card.getByRole('button', { name: '翻转' }).click();
    await expect(card.locator('.question-back')).toBeVisible();
    await expect(card).toContainText('节点库只展示用得到的领域');

    // 空格翻回正面。
    await editor.locator('.question-canvas').focus();
    await page.keyboard.press('Space');
    await expect(card.locator('.question-front')).toBeVisible();

    // 掌握程度：一键切换，且底部状态同步。
    const known = card.getByRole('button', { name: '已掌握' });
    await known.click();
    await expect(known).toHaveAttribute('aria-pressed', 'true');
    await expect(card.locator('.question-foot')).toContainText('已掌握');

    // 右侧固定放大的问题 / 答案输入框。
    await expect(editor.locator('[data-field="question"]')).toHaveValue(
      '为什么节点要按模块分组？',
    );
    await editor
      .locator('[data-field="answer"]')
      .fill('因为节点库太长了，按领域分组才找得到。');

    // 中间画布双击就地改问题，Ctrl/Cmd+Enter 提交。
    await card.locator('.question-front .question-text').dblclick();
    const input = card.locator('.question-inline-input');
    await input.fill('模块为什么要分组？');
    await input.press('Control+Enter');
    await expect(card).toContainText('模块为什么要分组？');
  });

  test('镜头编辑器：16:9 画幅、专业字段、声音与双击改字', async ({ page }) => {
    await placeNode(page, /^镜头卡/, 0);
    await page.locator('.react-flow__node-shot').last().dblclick();
    const editor = page.getByRole('dialog', { name: '镜头编辑器' });
    const card = editor.locator('.shot-card');
    await expect(card).toBeVisible();

    // 16:9 画幅与参考图上传槽。
    const frame = card.locator('.shot-frame');
    await expect(frame).toBeVisible();
    await expect(frame.locator('.shot-frame-ratio')).toHaveText('16:9');
    const box = await frame.boundingBox();
    expect(box!.width / box!.height).toBeGreaterThan(1.6);
    expect(box!.width / box!.height).toBeLessThan(1.9);
    await frame
      .locator('input[type=file]')
      .setInputFiles('examples/gamenote-design/assets/images/sprite-walk.png');
    await expect(frame.locator('img')).toBeVisible();

    // 景别就地改字。
    const sizeKey = card.locator('.shot-key.is-size');
    await sizeKey.locator('.shot-editable').dblclick();
    const inline = card.locator('.shot-inline-input');
    await inline.fill('特写');
    await inline.press('Enter');
    await expect(sizeKey).toContainText('特写');

    // 声音条目就地改字。
    const soundRow = card.locator('.shot-sound-row', { hasText: '台词' });
    await soundRow.locator('.shot-sound-value').dblclick();
    const soundInput = card.locator('.shot-inline-input');
    await soundInput.fill('“别回头。”');
    await soundInput.press('Enter');
    await expect(soundRow).toContainText('别回头');

    // 右侧专业字段：机位与时长，改完同步到画幅下方。
    await editor.locator('[data-field="cameraMove"]').selectOption('摇');
    await editor.locator('[data-field="shotSeconds"]').fill('6.5');
    await expect(card.locator('.shot-key.is-move')).toContainText('摇');
    await expect(card.locator('.shot-key.is-seconds')).toContainText('6.5s');
    await expect(card.locator('.shot-key.is-seconds')).toContainText('156 帧');
  });

  test('镜头卡与团务记录都能编辑', async ({ page }) => {
    await placeNode(page, /^镜头卡/, 1);
    await page.locator('.react-flow__node-shot').last().dblclick();
    await expect(
      page.getByRole('dialog', { name: '镜头编辑器' }),
    ).toBeVisible();
    await page.getByTitle('关闭编辑器').click();

    await placeNode(page, /^团务记录/, 2);
    const session = page.locator('.react-flow__node-session').last();
    await session.dblclick();
    const editor = page.getByRole('dialog', { name: '团务记录编辑器' });
    await expect(editor).toBeVisible();
    await editor.getByPlaceholder('标题').fill('第 3 次跑团');
    await editor.getByRole('button', { name: '完成' }).click();
    await expect(session).toContainText('第 3 次跑团');
  });
});
