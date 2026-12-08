#!/usr/bin/env node
/* ------------------------------------------------------------------ */
/* 一次性清理：nodes/ 下内容完全相同的重复文件                          */
/*                                                                     */
/* 旧版本拖入文件时会同时生成「哈希名副本 + 内容副本」，结果是同一段    */
/* 正文在 nodes/ 里躺了十几份，画布每个节点指向不同的副本。              */
/*                                                                     */
/* 这个脚本只做一件事：把内容字节完全相同的文件收成一份，把所有        */
/* ref / __content 引用 remap 到那一份，再删掉多余的。                 */
/*                                                                     */
/* 用法：                                                              */
/*   node scripts/cleanup-node-duplicates.mjs <项目目录>                */
/*   node scripts/cleanup-node-duplicates.mjs <项目目录> --apply       */
/*                                                                     */
/* 默认只打印计划（dry run）。加 --apply 才会真的备份 + 删文件。        */
/* 备份目录默认放在项目同级：<项目名>-backup-<时间戳>。                 */
/* ------------------------------------------------------------------ */

import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectArg = args.find((arg) => !arg.startsWith('--'));
if (!projectArg) {
  console.error('用法：node scripts/cleanup-node-duplicates.mjs <项目目录> [--apply]');
  process.exit(2);
}
const projectDir = resolve(projectArg);
if (!existsSync(projectDir)) {
  console.error(`项目目录不存在：${projectDir}`);
  process.exit(2);
}
const backupArgIndex = args.indexOf('--backup');
const backupDir =
  backupArgIndex >= 0 && args[backupArgIndex + 1]
    ? resolve(args[backupArgIndex + 1])
    : resolve(
        dirname(projectDir),
        `${basename(projectDir)}-backup-${timeStamp()}`,
      );

function timeStamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
}

/** 递归列出目录下的文件（跳过 .gamenote 历史和常见忽略目录）。 */
function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      if (entry.name === '.gamenote') continue;
      walk(full, out);
      continue;
    }
    out.push(full);
  }
  return out;
}

const relPath = (full) => relative(projectDir, full).split('\\').join('/');
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');

/* ---------------- 1. 找出 nodes/ 下的重复内容 ---------------- */

const allFiles = walk(projectDir);
const nodeFiles = allFiles.filter((full) => {
  const rel = relPath(full);
  return rel.startsWith('nodes/') && statSync(full).isFile();
});

const byHash = new Map();
for (const full of nodeFiles) {
  const hash = sha(readFileSync(full));
  if (!byHash.has(hash)) byHash.set(hash, []);
  byHash.get(hash).push(relPath(full));
}

/* ---------------- 2. 读画布，收集引用 ---------------- */

const canvasFiles = allFiles.filter((full) => full.endsWith('.gnote.json'));
const canvases = canvasFiles.map((full) => {
  const text = readFileSync(full, 'utf8');
  return {
    full,
    rel: relPath(full),
    text,
    doc: JSON.parse(text),
  };
});

/** 某个路径被多少个节点当作 ref / __content 引用。 */
function referenceCounts() {
  const refCount = new Map();
  const contentCount = new Map();
  const bump = (map, path) => {
    if (!path) return;
    map.set(path, (map.get(path) ?? 0) + 1);
  };
  for (const canvas of canvases) {
    for (const node of canvas.doc.nodes ?? []) {
      const data = node.data ?? {};
      bump(refCount, data.ref?.path);
      bump(contentCount, data.__content?.path);
    }
  }
  return { refCount, contentCount };
}
const { refCount } = referenceCounts();

/** 把内容第一行的 `# 标题` 当成可读文件名。 */
function readableNameFor(buffer, fallbackExt) {
  const text = buffer.toString('utf8');
  const heading = text.match(/^\s{0,3}#{1,6}\s+(.+)$/m);
  const raw = heading ? heading[1] : '';
  const base = raw
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return base ? `${base}${fallbackExt}` : null;
}

/** 旧版本生成的哈希名：<名字>_<6位小写字母数字>.md */
const HASH_NAME = /_[a-z0-9]{6}\.[a-z0-9]+$/i;

/* ---------------- 3. 每个重复组挑一份保留 ---------------- */

const plan = [];
const deletions = [];
const renames = [];

for (const [hash, paths] of byHash) {
  const sorted = [...paths].sort();
  // 优先保留被 ref 引用的那一份：它才是画布眼里「原文件」。
  const canonical =
    sorted
      .map((path) => ({ path, refs: refCount.get(path) ?? 0 }))
      .sort((a, b) => b.refs - a.refs || a.path.localeCompare(b.path))[0]
      ?.path ?? sorted[0];

  const buffer = readFileSync(join(projectDir, canonical));
  const ext = extname(canonical);
  const isHashName = HASH_NAME.test(basename(canonical));
  const displayName = isHashName
    ? readableNameFor(buffer, ext)
    : null;

  let target = canonical;
  if (displayName && displayName !== basename(canonical)) {
    let candidate = `nodes/${displayName}`;
    let index = 2;
    // 别撞上已有文件（先把将要删掉的路径排除掉）。
    const remaining = new Set(
      nodeFiles
        .map(relPath)
        .filter((path) => !paths.includes(path) || path === canonical),
    );
    remaining.delete(canonical);
    while (remaining.has(candidate)) {
      candidate = `nodes/${displayName.replace(ext, `-${index}${ext}`)}`;
      index += 1;
    }
    target = candidate;
    renames.push({ from: canonical, to: target });
  }

  const duplicates = sorted.filter((path) => path !== canonical);
  if (duplicates.length || target !== canonical) {
    plan.push({ hash, canonical, target, duplicates, bytes: buffer.length });
  }
  deletions.push(...duplicates);
}

const remapTable = new Map();
for (const item of plan) {
  for (const dup of item.duplicates) remapTable.set(dup, item.target);
  if (item.target !== item.canonical) remapTable.set(item.canonical, item.target);
}

/* ---------------- 4. 报告 ---------------- */

console.log(`项目：${projectDir}`);
console.log(`nodes/ 下文件：${nodeFiles.length}`);
console.log(`内容去重后：${byHash.size} 组`);
console.log('');
for (const item of plan) {
  console.log(`· ${item.canonical}${item.target !== item.canonical ? ` → ${item.target}` : ''}  (${item.bytes} 字节)`);
  for (const dup of item.duplicates) console.log(`    删除重复：${dup}`);
}
if (!plan.length) console.log('没有发现内容完全相同的重复文件。');
console.log('');

/* ---------------- 5. 改写画布引用 ---------------- */

let changedNodes = 0;
const nextCanvases = canvases.map((canvas) => {
  const doc = JSON.parse(JSON.stringify(canvas.doc));
  for (const node of doc.nodes ?? []) {
    const data = node.data ?? {};
    let touched = false;
    if (data.ref?.path && remapTable.has(data.ref.path)) {
      data.ref.path = remapTable.get(data.ref.path);
      touched = true;
    }
    if (data.__content?.path && remapTable.has(data.__content.path)) {
      data.__content.path = remapTable.get(data.__content.path);
      touched = true;
    }
    /*
     * 有 ref 的节点不需要再存一份正文副本：ref 指向的文件就是权威数据。
     * 顺手把过期的 sourceStamp 清掉，避免下次打开被误判为「外部修改」。
     */
    if (data.ref?.path && data.__content && data.ref.path === data.__content.path) {
      delete data.__content;
      touched = true;
    }
    if (touched) {
      delete node.sourceStamp;
      changedNodes += 1;
    }
  }
  return { ...canvas, nextText: `${JSON.stringify(doc, null, 2)}\n` };
});

console.log(`画布引用改写：${changedNodes} 个节点`);

if (!apply) {
  console.log('');
  console.log('以上是预演。确认无误后加 --apply 执行（会先备份整个文件夹）。');
  process.exit(0);
}

/* ---------------- 6. 备份 + 执行 ---------------- */

console.log('');
console.log(`备份到：${backupDir}`);
mkdirSync(backupDir, { recursive: true });
for (const full of allFiles) {
  const rel = relPath(full);
  if (rel.startsWith('.gamenote/')) continue;
  const dest = join(backupDir, rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(full, dest);
}

// 6a. 先写画布（引用已 remap），保证不会出现「文件没了但引用还指着它」。
for (const canvas of nextCanvases) {
  if (canvas.nextText !== canvas.text) {
    writeFileSync(canvas.full, canvas.nextText, 'utf8');
  }
}

// 6b. 可读重命名。
for (const { from, to } of renames) {
  const fromFull = join(projectDir, from);
  const toFull = join(projectDir, to);
  if (!existsSync(fromFull)) continue;
  if (existsSync(toFull)) {
    console.warn(`跳过重命名（目标已存在）：${from} → ${to}`);
    continue;
  }
  renameSync(fromFull, toFull);
}

// 6c. 删除重复文件。
for (const path of deletions) {
  const full = join(projectDir, path);
  if (existsSync(full)) rmSync(full, { force: true });
}

/* ---------------- 7. 校验：画布里的引用都存在 ---------------- */

let missing = 0;
for (const canvas of nextCanvases) {
  const doc = JSON.parse(readFileSync(canvas.full, 'utf8'));
  for (const node of doc.nodes ?? []) {
    const data = node.data ?? {};
    for (const path of [data.ref?.path, data.__content?.path]) {
      if (!path || path.startsWith('http')) continue;
      if (!existsSync(join(projectDir, path))) {
        console.error(`悬空引用：${canvas.rel} → ${path}`);
        missing += 1;
      }
    }
  }
}

console.log('');
console.log(
  missing
    ? `完成，但有 ${missing} 处引用指向不存在的文件（备份里可以找回）。`
    : '完成，画布引用全部有效。',
);
console.log(`剩余 nodes/ 文件：${walk(join(projectDir, 'nodes')).length}`);
