import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

/**
 * 端到端测试用的临时工程。
 *
 * 无头浏览器里没有系统文件夹选择器，所以这里把示例工程里真正需要的文件
 * 写进 OPFS（浏览器自带的文件系统），再把 showDirectoryPicker 换成
 * 直接返回这个目录。应用代码完全不用改，走的还是真实的文件句柄。
 */
const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '..');
const EXAMPLE_DIR = path.join(REPO_ROOT, 'examples', 'gamenote-design');

export const FIXTURE_FOLDER = 'fixture-project';

type FixtureFile =
  | { text: string }
  | { base64: string };

const TEXT_FILES = [
  // 示例画布本身也一起 seed：接入文件夹后直接打开它，不再动态生成。
  'canvas.gnote.json',
  'docs/产品愿景.md',
  'docs/交互设计.md',
  'docs/视觉语言.md',
  'docs/技术架构.md',
  'docs/桌面化.md',
  'docs/节点编辑工具.md',
  'docs/开发路线.md',
  'notes/设计原则.txt',
  'levels/工作台布局.glevel.json',
  'levels/体块草图.g3d.json',
  'assets/images/视觉语言.svg',
  'packs/studio.gamenote.writing/pack.json',
  'packs/studio.gamenote.writing/nodes/scene.json',
  'packs/studio.gamenote.writing/nodes/chapter.json',
  'packs.lock.json',
];

const BINARY_FILES = [
  'assets/images/sprite-walk.png',
  'assets/models/brand-book.glb',
];

/**
 * 生成一段真正的静音 WAV。
 *
 * 音频编辑器用 wavesurfer 解码波形，占位字符串会让它直接报错，
 * 所以这里按 16-bit PCM 写一个极短的合法文件。
 */
function silentWav(seconds = 0.6, sampleRate = 8000): Buffer {
  const samples = Math.round(seconds * sampleRate);
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

/** 音频给一段可解码的静音；视频仍然只需要能被读成 data URL。 */
const STUB_FILES: Record<string, FixtureFile> = {
  'assets/audio/界面主题.wav': {
    base64: silentWav().toString('base64'),
  },
  'assets/video/氛围参考.mp4': { text: 'ftyp' },
};

export function fixtureFiles(): Record<string, FixtureFile> {
  const files: Record<string, FixtureFile> = {};
  for (const relative of TEXT_FILES) {
    files[relative] = {
      text: readFileSync(path.join(EXAMPLE_DIR, relative), 'utf8'),
    };
  }
  for (const relative of BINARY_FILES) {
    files[relative] = {
      base64: readFileSync(path.join(EXAMPLE_DIR, relative)).toString('base64'),
    };
  }
  for (const [relative, payload] of Object.entries(STUB_FILES)) {
    files[relative] = payload;
  }
  return files;
}

/** 在页面里写入 fixture 文件；重复调用会覆盖同名文件。 */
export async function seedFixture(
  page: Page,
  files: Record<string, FixtureFile> = fixtureFiles(),
): Promise<void> {
  await page.evaluate(
    async ({ folder, entries }) => {
      const root = await navigator.storage.getDirectory();
      // OPFS 在同一浏览器的用例之间会残留：先清空，保证每条用例从干净工程开始。
      await root.removeEntry(folder, { recursive: true }).catch(() => undefined);
      const project = await root.getDirectoryHandle(folder, { create: true });
      for (const [relative, payload] of Object.entries(entries)) {
        const parts = relative.split('/');
        const name = parts.pop() as string;
        let directory = project;
        for (const part of parts) {
          directory = await directory.getDirectoryHandle(part, { create: true });
        }
        const handle = await directory.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        if ('text' in payload) {
          await writable.write(payload.text);
        } else {
          const binary = atob(payload.base64);
          const bytes = new Uint8Array(binary.length);
          for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
          }
          await writable.write(bytes);
        }
        await writable.close();
      }
    },
    { folder: FIXTURE_FOLDER, entries: files },
  );
}

/**
 * 把 showDirectoryPicker 换成直接返回 OPFS 里的 fixture 目录。
 * 必须在应用启动前注入，所以用 addInitScript。
 */
export async function stubDirectoryPicker(page: Page): Promise<void> {
  await page.addInitScript((folder) => {
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      writable: true,
      value: async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(folder, { create: true });
      },
    });
  }, FIXTURE_FOLDER);
}

/** 直接读写 fixture 工程里的文件，用来模拟「外部工具改了源文件」。 */
export async function readFixtureFile(
  page: Page,
  relative: string,
): Promise<string | null> {
  return page.evaluate(
    async ({ folder, relative: target }) => {
      try {
        const root = await navigator.storage.getDirectory();
        let directory = await root.getDirectoryHandle(folder);
        const parts = target.split('/');
        const name = parts.pop() as string;
        for (const part of parts) {
          directory = await directory.getDirectoryHandle(part);
        }
        const handle = await directory.getFileHandle(name);
        return await (await handle.getFile()).text();
      } catch {
        return null;
      }
    },
    { folder: FIXTURE_FOLDER, relative },
  );
}

export async function writeFixtureFile(
  page: Page,
  relative: string,
  text: string,
): Promise<void> {
  await page.evaluate(
    async ({ folder, relative: target, content }) => {
      const root = await navigator.storage.getDirectory();
      let directory = await root.getDirectoryHandle(folder);
      const parts = target.split('/');
      const name = parts.pop() as string;
      for (const part of parts) {
        directory = await directory.getDirectoryHandle(part, { create: true });
      }
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
    },
    { folder: FIXTURE_FOLDER, relative, content: text },
  );
}

export async function listFixtureFiles(page: Page): Promise<string[]> {
  return page.evaluate(async (folder) => {
    const root = await navigator.storage.getDirectory();
    const project = await root.getDirectoryHandle(folder);
    const found: string[] = [];
    const walk = async (
      directory: FileSystemDirectoryHandle,
      prefix: string,
    ): Promise<void> => {
      for await (const handle of directory.values()) {
        const next = prefix ? `${prefix}/${handle.name}` : handle.name;
        if (handle.kind === 'directory') {
          await walk(handle as FileSystemDirectoryHandle, next);
        } else {
          found.push(next);
        }
      }
    };
    await walk(project, '');
    return found.sort();
  }, FIXTURE_FOLDER);
}

/** 从 fixture 工程里删掉测试新建的文件，保证每条用例从干净状态开始。 */
export async function removeFixtureFile(
  page: Page,
  relative: string,
): Promise<void> {
  await page.evaluate(
    async ({ folder, relative: target }) => {
      const root = await navigator.storage.getDirectory();
      const project = await root.getDirectoryHandle(folder);
      const parts = target.split('/');
      const name = parts.pop() as string;
      let directory = project;
      for (const part of parts) {
        directory = await directory.getDirectoryHandle(part);
      }
      await directory.removeEntry(name).catch(() => undefined);
    },
    { folder: FIXTURE_FOLDER, relative },
  );
}

export async function resetFixtureProject(page: Page): Promise<void> {
  await page.evaluate(async (folder) => {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(folder, { recursive: true }).catch(() => undefined);
  }, FIXTURE_FOLDER);
  await seedFixture(page);
}

/**
 * 等文件真的出现在磁盘上再读。
 *
 * 浏览器的 createWritable 先写一个 .crswap 临时文件，close() 之后才改名成正式文件。
 * 直接读可能读到 null，所以这里轮询到有内容为止。
 */
export async function waitForFixtureFile(
  page: Page,
  relative: string,
  timeout = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const text = await readFixtureFile(page, relative);
    if (text !== null) return text;
    if (Date.now() > deadline) {
      throw new Error(`等待文件超时：${relative}`);
    }
    await page.waitForTimeout(150);
  }
}

