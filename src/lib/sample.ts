/* ------------------------------------------------------------------ */
/* 从项目文件夹生成一张「设计总览」画布。                                  */
/* 这是自举的关键：示例画布不是写死的数据，而是真实文件的排版。              */
/* ------------------------------------------------------------------ */

import {
  readAsset,
  type AssetPayload,
  type GameProject,
  type ProjectEntry,
  type ProjectFile,
} from './project';
import {
  NOTE_COLORS,
  createNode,
  type AppEdge,
  type AppNode,
  type NodeKind,
  type SceneObject,
} from '../types';

export const SAMPLE_FOLDER = 'gamenote-design';
/** 旧版本用过的文件夹名，仍然识别。 */
const LEGACY_SAMPLE_FOLDER = 'GameStudioDesign';
export const SAMPLE_TITLE = '游戏手记 · 自举设计';

export function withSampleAlias(project: GameProject): GameProject {
  if (project.name !== SAMPLE_FOLDER && project.name !== LEGACY_SAMPLE_FOLDER) {
    return project;
  }
  return { ...project, alias: SAMPLE_TITLE };
}

export function displayProjectName(project: GameProject): string {
  return project.alias ?? project.name;
}

const SAMPLE_PATHS = {
  vision: 'docs/产品愿景.md',
  interaction: 'docs/交互设计.md',
  visual: 'docs/视觉语言.md',
  architecture: 'docs/技术架构.md',
  desktop: 'docs/桌面化.md',
  editors: 'docs/节点编辑工具.md',
  packs: 'docs/节点包.md',
  roadmap: 'docs/开发路线.md',
  principles: 'notes/设计原则.txt',
  layout: 'levels/工作台布局.glevel.json',
  image: 'assets/images/视觉语言.svg',
  sprite: 'assets/images/sprite-walk.png',
  model: 'assets/models/brand-book.glb',
  level3d: 'levels/体块草图.g3d.json',
  audio: 'assets/audio/界面主题.wav',
  video: 'assets/video/氛围参考.mp4',
};

function collectFiles(entries: ProjectEntry[]): ProjectFile[] {
  const files: ProjectFile[] = [];
  for (const entry of entries) {
    if (entry.kind === 'file') files.push(entry);
    else files.push(...collectFiles(entry.children));
  }
  return files;
}

function pickFile(
  files: ProjectFile[],
  path: string,
  kind: ProjectFile['assetKind'],
): ProjectFile | null {
  return (
    files.find((file) => file.path === path) ??
    files.find((file) => file.assetKind === kind) ??
    null
  );
}

type NodeSpec = {
  file: ProjectFile | null;
  kind: NodeKind;
  position: { x: number; y: number };
  size: { width: number; height: number };
};

function payloadToData(
  kind: NodeKind,
  payload: AssetPayload,
  file: ProjectFile,
): Record<string, unknown> | null {
  switch (payload.kind) {
    case 'image':
      if (kind === 'sprite2d') {
        // 7 格横排：第 0 格待机，1–6 格是跑步循环（24×24，CC0「Generic RPG Pack」）。
        return {
          label: payload.alt,
          name: payload.alt,
          src: payload.src,
          columns: 7,
          frames: 6,
          frameWidth: 24,
          frameHeight: 24,
          fps: 10,
          loop: true,
          clips: [
            {
              id: 'clip-idle',
              name: '待机',
              row: 0,
              from: 0,
              count: 1,
              fps: 10,
              loop: true,
            },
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
        };
      }
      return { src: payload.src, alt: payload.alt };
    case 'text':
      if (kind === 'markdown') return { source: payload.text, editing: false };
      if (kind === 'note') {
        return { text: payload.text, color: NOTE_COLORS[0] };
      }
      return {
        title: file.name.replace(/\.[^.]+$/, ''),
        body: payload.text,
      };
    case 'model':
      return { label: payload.name, name: payload.name, src: payload.src };
    case 'audio':
      return { name: payload.name, src: payload.src };
    case 'video':
      return { name: payload.name, src: payload.src };
    case 'level':
      return {
        label: payload.name,
        rows: payload.rows,
        legend: payload.legend,
      };
    default:
      return null;
  }
}

async function buildNode(
  project: GameProject,
  spec: NodeSpec,
): Promise<AppNode | null> {
  if (!spec.file) return null;
  try {
    const payload = await readAsset(spec.file, {
      rawImage: spec.kind === 'sprite2d',
    });
    const data = payloadToData(spec.kind, payload, spec.file);
    if (!data) return null;
    const base = createNode(spec.kind, spec.position);
    return {
      ...base,
      style: { ...spec.size },
      data: {
        ...base.data,
        ...data,
        ref: { projectId: project.id, path: spec.file.path },
      },
    } as AppNode;
  } catch {
    return null;
  }
}

async function buildLevel3DNode(
  project: GameProject,
  file: ProjectFile | null,
  position: { x: number; y: number },
  size: { width: number; height: number },
): Promise<AppNode | null> {
  if (!file) return null;
  try {
    const text = await (await file.handle.getFile()).text();
    const parsed = JSON.parse(text) as {
      name?: string;
      objects?: SceneObject[];
    };
    if (!Array.isArray(parsed.objects)) return null;
    const base = createNode('level3d', position);
    return {
      ...base,
      style: { ...size },
      data: {
        ...base.data,
        label: parsed.name || file.name.replace(/\.g3d\.json$/i, ''),
        scene: parsed.objects,
        ref: { projectId: project.id, path: file.path },
      },
    } as AppNode;
  } catch {
    return null;
  }
}

function connect(source: AppNode | null, target: AppNode | null): AppEdge[] {
  if (!source || !target) return [];
  return [
    {
      id: `e-${source.id}-${target.id}`,
      source: source.id,
      target: target.id,
      type: 'smoothstep',
    },
  ];
}

export async function buildSampleCanvas(
  project: GameProject,
): Promise<{ nodes: AppNode[]; edges: AppEdge[] } | null> {
  const files = collectFiles(project.entries);
  if (!files.length) return null;

  const vision = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.vision, 'markdown'),
    kind: 'markdown',
    position: { x: 80, y: 80 },
    size: { width: 460, height: 340 },
  });

  const principles = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.principles, 'code'),
    kind: 'note',
    position: { x: 580, y: 96 },
    size: { width: 330, height: 268 },
  });

  const visual = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.visual, 'markdown'),
    kind: 'markdown',
    position: { x: 960, y: 80 },
    size: { width: 420, height: 300 },
  });

  const image = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.image, 'image'),
    kind: 'image',
    position: { x: 1420, y: 80 },
    size: { width: 420, height: 340 },
  });

  const sprite = await buildNode(project, {
    file: files.find((file) => file.path === SAMPLE_PATHS.sprite) ?? null,
    kind: 'sprite2d',
    position: { x: 1420, y: 840 },
    size: { width: 360, height: 280 },
  });

  const interaction = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.interaction, 'markdown'),
    kind: 'markdown',
    position: { x: 80, y: 470 },
    size: { width: 460, height: 340 },
  });

  const model = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.model, 'model'),
    kind: 'model3d',
    position: { x: 580, y: 414 },
    size: { width: 400, height: 350 },
  });

  const layout = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.layout, 'level'),
    kind: 'level2d',
    position: { x: 1020, y: 430 },
    size: { width: 440, height: 320 },
  });

  const level3d = await buildLevel3DNode(
    project,
    pickFile(files, SAMPLE_PATHS.level3d, 'code'),
    { x: 1460, y: 430 },
    { width: 440, height: 350 },
  );

  const architecture = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.architecture, 'markdown'),
    kind: 'markdown',
    position: { x: 1920, y: 450 },
    size: { width: 440, height: 340 },
  });

  const editors = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.editors, 'markdown'),
    kind: 'markdown',
    position: { x: 80, y: 840 },
    size: { width: 440, height: 380 },
  });

  const audio = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.audio, 'audio'),
    kind: 'audio',
    position: { x: 580, y: 820 },
    size: { width: 360, height: 180 },
  });

  const video = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.video, 'video'),
    kind: 'video',
    position: { x: 980, y: 800 },
    size: { width: 420, height: 300 },
  });

  const desktop = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.desktop, 'markdown'),
    kind: 'markdown',
    position: { x: 1920, y: 840 },
    size: { width: 440, height: 320 },
  });

  const packs = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.packs, 'markdown'),
    kind: 'markdown',
    position: { x: 1920, y: 1240 },
    size: { width: 460, height: 420 },
  });

  const roadmap = await buildNode(project, {
    file: pickFile(files, SAMPLE_PATHS.roadmap, 'markdown'),
    kind: 'markdown',
    position: { x: 80, y: 1260 },
    size: { width: 460, height: 420 },
  });

  const nodes = [
    vision,
    principles,
    visual,
    image,
    interaction,
    sprite,
    model,
    layout,
    level3d,
    architecture,
    audio,
    video,
    desktop,
    editors,
    packs,
    roadmap,
  ].filter((node): node is AppNode => Boolean(node));

  if (!nodes.length) return null;

  const edges = [
    ...connect(vision, principles),
    ...connect(vision, interaction),
    ...connect(vision, visual),
    ...connect(vision, architecture),
    ...connect(vision, desktop),
    ...connect(visual, image),
    ...connect(interaction, model),
    ...connect(interaction, layout),
    ...connect(interaction, level3d),
    ...connect(visual, sprite),
    ...connect(interaction, audio),
    ...connect(interaction, video),
    ...connect(interaction, editors),
    ...connect(vision, roadmap),
    ...connect(editors, roadmap),
    ...connect(vision, packs),
    ...connect(roadmap, packs),
  ];

  return { nodes, edges };
}
