# GameNote Studio · 游戏手记

[中文](README.zh-CN.md) · [English](README.md)

> ⚠️ **Early alpha: heavy development in progress**
>
> The core is being reworked (canvas interaction, data safety, file management), so **there are no official prebuilt installers right now** and the Releases page is empty.
>
> To try it or help test, clone the source and build it locally (Node.js 22+):
>
> ```bash
> git clone https://github.com/DianranQian/gamenote-studio.git
> cd gamenote-studio
> npm install
> npm run dev          # web app
> npm run desktop:dev  # desktop app (Electron)
> ```
>
> Known issues can still damage project files: back up your project folder first.

A local-first design workspace for games and software. One infinite canvas holds characters, quests, systems, numbers, architecture, UI and reference assets together — and every file stays in your own project folder.

**GameNote Studio** turns a game or software project folder into an explorable design canvas. Characters, quests, systems, levels, UI, docs and real assets sit on one canvas, wired together and previewed in place. It is local-first: files are read where they are, never copied into a database. Open source under MIT, with Windows and Linux desktop builds. The interface switches between Chinese and English from Settings.

The look is a storybook notebook: cream paper, warm ink, honey / coral / leaf accents, dashed seams and slightly irregular cards. Settings also include dark and plain-light themes, plus a compact density that narrows the side panels.

![GameNote Studio in action](docs/screenshots/demo.gif)

_A short loop: pan the canvas, select a node, drop a new one from the library, then open the relationship graph._

![GameNote Studio canvas](docs/screenshots/hero.jpg)

| Paper | Dark | Plain |
| --- | --- | --- |
| ![Paper theme](docs/screenshots/hero.jpg) | ![Dark theme](docs/screenshots/theme-dark.jpg) | ![Plain theme](docs/screenshots/theme-light.jpg) |

## Features

- **Infinite canvas**: drag, zoom, marquee-select, group, snap-align and reorder layers.
- **Project isolation**: every folder you connect is its own project with its own canvases and local cache; switching projects never mixes nodes.
- **New projects**: pick a parent folder, and GameNote creates a name-matched child folder with an empty `canvas.gnote.json` and a `README.md`. Existing projects can be connected in place without copying.
- **Multiple canvases**: `canvas.gnote.json` is the project overview, `canvases/*.gnote.json` are sibling canvases, and `canvases/<name>/` holds child canvases. The top-bar switcher and the canvas panel stay in sync; a canvas is saved before switching, and a failed write or conflict blocks the switch. Undo history is per canvas.
- **Chinese / English**: switch in Settings; the node library, inspector, editors and hints follow immediately, and the choice is remembered locally.
- **Three themes and two densities**: paper, dark and plain-light, plus comfortable / compact layouts.
- **N node types** (N is the number of kinds in the node library): text, sticky note, heading, comment, web link, file attachment, checklist, countdown, Markdown, image, sprite animation, 3D model, 2D level, 3D level, audio, video, canvas, plus characters, quests, items, terrains, buildings, flows, dialogue, skill trees (an infinite pan / zoom canvas with drag-to-retier and prerequisite arrows), maps, data tables, timelines, user stories, architecture, state machines, APIs, ERDs, user flows, component trees, test cases, UI layouts, writing / storyboard / knowledge / TRPG nodes and custom modules.
- **Domain modules**: the node library is grouped into core, media, game, software, writing, storyboard, knowledge, TRPG and custom modules; disable the ones you do not design in. Disabling only hides those kinds in the library — nodes already on the canvas keep rendering, editing and saving. Preferences stay on the device and are never written into the canvas file.
- **Node references**: type `[[node title]]` (or `[[title|alias]]`) in any body to link nodes. The inspector shows both directions; renaming a node rewrites the references pointing at it, aliases included. Unresolved references are shown as missing rather than guessed.
- **Relationship graph**: one panel draws every node of the current canvas with its references and connections, colour-coded and filterable by module, with an orphan count. Clicking a node jumps back to it on the canvas.
- **Drop a project file on a node** to make it a read-only reference (`ref` path): the source file is never modified or copied.
- **Edit every node by hand**: the 2D level editor is an infinite map with pan and zoom, drawing tools and palette on the left, layers and map info on the right (collapsible with Tab), brush / eraser / fill / rectangle / eyedropper and per-layer opacity; the 3D level editor orbits, pans and zooms, places blocks by clicking the ground, imports GLB props and exports `.glb`; the image editor crops, rotates, flips and adjusts brightness/contrast, saving as a new asset by default; Markdown uses CodeMirror with syntax highlighting, a toolbar and edit / split / preview modes; sprites have a full-screen timeline; audio and video have waveform / trim editors with in-out points, looping and speed; data tables filter, sort, duplicate rows and import/export CSV / TSV / JSON; formulas evaluate mathjs expressions into sampled curves; structured nodes import and export YAML, sheet nodes export Markdown tables, and relationship diagrams auto-layout with dagre and export Mermaid; flows and state machines are interactive canvases with draggable nodes, orthogonal / curved arrows and port-to-port connections; the comment node is an editable speech bubble; the UI layout designer edits a real element tree with dragging, resizing, nesting, auto layout, alignment and reusable component presets. 3D model nodes are preview-only and stay separate from editable 3D levels. AI is an optional accelerator, never a requirement.
- **Canvas-style editors**: skill trees, flows, state machines / relationship diagrams, timelines, UI layouts, world maps, formula curves and test cases open as interactive canvases: pan / zoom, drag nodes or bars, port-to-port connections, alignment guides, auto arrange and inline editing. The world map also accepts a custom base image; the data table has typed columns, formula columns and Excel paste; character, quest and item cards are edited directly on the card (double-click any value), with avatar / icon slots, objective progress bars, reward and crafting slots, quest prerequisites / NPC links and a quick status switch. Relationship diagrams color and separate links by relationship type, and nodes can also be dragged in from the node library.
- **Two-way connections**: independent edges in each direction, each with its own label, plus a shared relation name in the middle.
- **Full-screen editor windows**: the canvas handles preview and placement; click Edit to open a full-screen editor. The window bar switches between the canvas and open editors without losing drafts.
- **Inspector**: edit properties for nodes, groups, edges and edge segments separately.
- **Content files**: when enabled, node bodies are written to `nodes/<title>.md` / `.json` using the node's own title (illegal filename characters are replaced; duplicate titles get `-2` / `-3`, never hashes), while the canvas file keeps only layout, connections and references. Renaming a node renames its file and removes the old one. The canvas file is written atomically, and the previous 5 versions are kept in `.gamenote/history/`; restore the last one from Settings → Version history. Deleting a node keeps its content file (renaming still moves it), so nothing is lost silently: the resource panel's eraser button scans `nodes/` against every canvas, marks unreferenced files as unused and lets you delete them after confirmation. Toggle content files globally or per node.
- **Groups**: the group frame takes a main number of its own (1, 2 …); members don't compete for main numbers, and a node connected from inside the group inherits its prefix (1.1) no matter where it sits on the canvas. Connections crossing the group border are clipped at the frame; “Mind map layout” can run on a selection that contains groups and will auto-ungroup (after confirmation) while keeping internal connections.
- **External-change protection**: compare source timestamps before opening an editor. If a file changed, choose Reload / Keep current / Export as a new file; the inspector can also re-read the source at any time. Save status distinguishes “saved to canvas”, “written to content file” and “local cache only”, and never silently overwrites external edits.
- **Crash recovery**: changes land in the local cache with a recovery marker. After a refresh or unexpected exit, the next launch offers “Recovered unsaved canvas changes” with Save to project / Keep locally / Discard and reload from disk. A previous cache version is also kept every minute.
- **Export and share**: export the whole canvas or a selection as PNG / PDF / SVG / Markdown / canvas JSON / ZIP. “Native node format” writes each node in its own shape (`.md`, `.glevel.json`, `.g3d.json`, `.json`) with a manifest. Exports are generated locally and never uploaded or written back to the project; the desktop build uses a native save dialog and remembers the last folder.
- **Local-first**: read project folders in place without copying or modifying the project; the workspace autosaves locally.
- **Desktop builds**: Electron packages for Linux AppImage / deb and Windows installer / portable ZIP, with native File / Edit / View menus, recent projects, system-provided `*.gnote.json` paths (opening a canvas path directly) and update preferences.

## Quick start

Settings is the slider icon in the top bar, not the project manager.

1. **Create / open a project**: click New project in the top bar and choose a parent folder, or open Project → Add existing folder to connect a game project or asset folder. Files are read in place, never copied.
2. **Switch language**: Settings → Interface language → 中文 or English. The change applies immediately and is stored in local `localStorage`, not in project files.
3. **Switch theme / density**: Settings → Interface theme (paper / dark / plain) and Interface density (comfortable / compact).
4. **Place nodes**: right-click empty canvas to open the node picker at that position, or choose a node from the left library and click the canvas. Shortcuts: `2` 2D level, `3` 3D model, `O` 3D level, `S` sprite.
5. **Edit nodes**: double-click a node body or click Edit in its header. The window bar switches back to the canvas and back to the editor; drafts are kept.
6. **Save**: `Ctrl/Cmd + S` saves to the project folder. The canvas goes to `canvas.gnote.json`; file-backed node content goes to `nodes/`. The status bar shows “saved to canvas”, “written to content file” or “local cache only”. Saves are atomic and the previous 5 canvas versions stay in `.gamenote/history/`; an empty editor never overwrites a non-empty file without confirmation. If a source file changed externally, reopening the node asks what to do first.
7. **Export**: the Export button or `Ctrl/Cmd + Shift + E`. Choose the scope (whole canvas / selection) and format: PNG (1×–3×), PDF (single A4-width page), SVG, Markdown, canvas JSON, ZIP, or native node formats. The export palette is independent of the UI theme, with a live preview.
8. **Heading text**: `Shift + H` or the Heading node places a section title above nodes and images. It has no card border, just a translucent wash, and defaults to a light backdrop with dark text; double-click to edit in place (`Enter` for a new line, `Esc` to cancel, click empty space to commit). Size, background and alignment live in the inspector.
9. **AI is optional**: Settings → AI assistant connects to a local Ollama or OpenAI-compatible endpoint. AI only writes proposals into the editor draft; nothing is written back until you save. Everything remains fully editable without AI.

Language, theme, density and AI keys are local preferences. Project files contain only canvas and node content.

## Development

```bash
npm install
npm run dev            # http://127.0.0.1:5173
npm run build          # type-check + production build
npm run test:mcp       # MCP server read/write tests (13)
npm run test:meta      # node count, domain modules, references, deadlines, Electron security
npm run test:e2e       # full Playwright suite
npm run desktop        # build, then open the Electron shell
npm run desktop:dev    # run the Vite dev server, then open the Electron shell
```

Node 22+ is required. The browser build is best in Chrome / Edge because project folder access uses the File System Access API.

More docs: [CONTRIBUTING](CONTRIBUTING.md) · [CHANGELOG](CHANGELOG.md) · [canvas file format](docs/canvas-format.md) · [screenshot index](docs/screenshots.md)

### How the end-to-end tests work

Headless browsers have no system folder picker, so `e2e/fixtures.ts` writes the real files from `examples/gamenote-design` into OPFS and replaces `window.showDirectoryPicker` with a function that returns that directory. Application code is unchanged; tests still go through real file handles.

- The first run may need `npx playwright install chromium`; an existing cached Chromium is used automatically (override with `PLAYWRIGHT_CHROMIUM_PATH`).
- The default port is 5199 so it does not fight a dev server on 5173.
- MCP tests do not use an SDK: they run `node mcp/server.ts <temp project>` and speak JSON-RPC over stdio, like a real client.
- `e2e/performance.spec.ts` builds a 100-node canvas (90 notes + 10 sprites) and checks opening, culling after panning away, uncorrupted saves, sprite animation stopping off-screen and resuming, and the export panel staying responsive.
- `e2e/export.spec.ts` downloads all seven formats and inspects them: PNG header, `%PDF-`, `PK`, Markdown title / source / connections, and JSON round-trip back into a canvas; native format checks the manifest against every file.

## Desktop builds

```bash
npm run desktop:build
```

If Electron downloads stall in mainland China, use a mirror:

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run desktop:build
```

Linux artifacts land in `release/`:

- `GameNote-Studio-0.1.6-x86_64.AppImage`: single file, run directly.
- `GameNote-Studio-0.1.6-amd64.deb`: Debian / Ubuntu installer.
- `linux-unpacked/gamenote-studio`: unpacked directory build for debugging.

AppImage needs the executable bit on first run:

```bash
chmod +x release/GameNote-Studio-0.1.6-x86_64.AppImage
./release/GameNote-Studio-0.1.6-x86_64.AppImage
```

Without FUSE:

```bash
./release/GameNote-Studio-0.1.6-x86_64.AppImage --appimage-extract-and-run
```

### Windows

Cross-build from Linux (Wine may be required), or build on Windows:

```bash
npm run desktop:build:win
```

With the mirror:

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run desktop:build:win
```

Artifacts:

- `GameNote-Studio-Setup-0.1.6-x64.exe`: installer with install directory and desktop / Start menu shortcuts.
- `GameNote-Studio-0.1.6-x64.zip`: portable build; unzip and run `GameNoteStudio.exe`.

The installers are not code-signed yet, so Windows may show “Windows protected your PC”. Choose More info → Run anyway.

The desktop shell serves the built app from `127.0.0.1:47831`. The fixed port keeps folder handles stored in IndexedDB recoverable after a restart. It listens on localhost only.

## Manual editing

Double-click a node body, click Edit in its header, or use the inspector to start editing. Manual edits and AI proposals share the same save pipeline.

**Full-screen window**

![Full-screen editor window](docs/screenshots/editor-window.jpg)

- Canvas and editor are separate windows: the canvas previews, the full-screen editor edits.
- The window bar shows Canvas plus every open editor; switching does not drop drafts.
- Closing an editor returns to the previous window or the canvas.

**2D levels**

![2D level editor](docs/screenshots/level-editor.jpg)

- Tile grid: drag to paint, Alt-click to pick a character.
- Palettes: ground, platform, water / info, wall, vegetation, accent / spawn, event / memory.
- Tools: brush, eraser, fill, internal undo / redo, clear.
- Change map width and height; export `.glevel.json` or write directly back to the `level2d` node.
- Node data stays `{ label, rows, legend, ref }`, so old maps need no migration.

**3D levels**

![3D level editor](docs/screenshots/scene-editor.jpg)

- Separate from 3D model nodes: models only preview GLB / glTF; 3D levels are editable blockouts.
- Place boxes, cylinders, cones and spheres during design.
- Move / rotate / scale with gizmos or type exact transform values.
- Import `.glb` / `.gltf` props; select and rename objects in the list.
- 0.5-grid snapping, top / front / 45° cameras, focus, duplicate, delete, recolor and clear.
- Scenes live in the node's `scene` array; `.g3d.json` is only for explicit import / export.
- Empty 3D levels can be created first and opened later.
- Old `model3d.scene` blocks migrate automatically into 3D level nodes.
- This is blockout, not modelling, terrain or physics.

**Sprite animation**

![Sprite editor](docs/screenshots/sprite-editor.jpg)

- The node keeps play / pause and image swapping; click Edit for the full-screen sprite editor.
- Drag a PNG from the project library onto a sprite node. By default only a `ref` is stored, never base64 in the canvas; the node and editor read the original file on demand.
- Sheets are split by columns × rows; after import, frame size is derived from columns and the current row count. See [`docs/sprite-assets.md`](docs/sprite-assets.md).
- An animation takes a contiguous run of frames from one sheet row; multiple clips and directions are supported, e.g. Walk · down / left / right / up.
- Scrub or click the timeline, step frames, play / pause with Space, step with ← →.
- Each clip has start frame, frame count, FPS and loop; the inspector can switch the node's active clip.
- Old nodes with only `frames / fps / loop` automatically become a “default” clip.
- Nearest-neighbour scaling keeps pixels crisp; the canvas node and editor share the same clip data.

![Sprite and 3D level nodes](docs/screenshots/sprite-level3d.jpg)

**Structured nodes**

![Structured node editor](docs/screenshots/structured-editor.jpg)

- Flows, dialogue, skill trees, world maps, timelines, loops / relations / architecture / state machines / ERDs / user flows / component trees, character / quest / item cards, user stories, APIs, test cases and custom modules share one three-column editor.
- Left: searchable, drag-sortable entries; `Alt + ↑↓` moves an entry, `Delete` removes it. The middle preview updates live; the right side shows only the current entry's fields.
- Add, delete and reorder stay in the editor draft; `Ctrl/Cmd + Z` / `Ctrl/Cmd + Y` only affect the editor until you save.
- Validation checks required fields, numeric ranges and references. Clicking an error jumps to the exact entry and field instead of showing a vague “save failed”.
- Data tables and numeric curves keep their dedicated editors; every other structured node uses this shared shell.
- Missing fields in old canvases are filled with empty arrays on read, so nothing opens blank.

## Fonts

The handwritten UI face is [ZCOOL KuaiLe](https://github.com/googlefonts/zcool-kuaile), distributed locally through `@fontsource/zcool-kuaile` under the SIL Open Font License 1.1. The full license is at [`public/licenses/OFL-ZCOOL-KuaiLe.txt`](public/licenses/OFL-ZCOOL-KuaiLe.txt).

`Noto Serif SC` is only listed as a system font fallback in CSS; neither the repository nor the installers include that font file. No commercial fonts are bundled.

## Project folders and content storage

New project asks for a name, then a parent folder. GameNote creates the child folder, writes an empty `canvas.gnote.json` and a `README.md`, and opens it. To connect an existing project, use Project → Connect folder and pick a game project, repository or asset folder; files are read in place.

Every folder is an independent project with its own canvas, child canvases and local cache. Connecting a second folder never merges nodes; the asset panel separates them.

![Project manager](docs/screenshots/project-manager.jpg)

Settings manages:

- content-file toggle for nodes
- layout lock, mind-map numbering and default layout
- default connection style
- AI assistant configuration

With content files enabled:

```text
project/
├── canvas.gnote.json     # layout, connections, node refs
├── canvases/*.gnote.json # extra canvases
├── .gamenote/history/    # last 5 canvas snapshots
└── nodes/
    ├── <title>.md        # text / notes / Markdown
    └── <title>.json      # structured design nodes
```

Each node can choose “store content as a separate file” or “follow global” in the inspector's Storage section. Media nodes always reference the original file in the project.

Canvas files listed in the resource panel can be deleted from there (the active canvas has to be switched away first, and a confirmation is required). Newly created projects also get a `.gitignore` that keeps only `.gamenote/history/` out of version control, so canvases and node content can be committed normally.

## Examples

`examples/` contains two projects you can open directly:

- `examples/gamenote-design/`: GameNote's own design project. Connecting it generates the “self-bootstrap design” overview, including a 168×24 sprite sheet (`assets/images/sprite-walk.png`, CC0 “Generic RPG Pack”; frame 0 idle, 1–6 run) and a 3D blockout (`levels/体块草图.g3d.json`).
- The P2-4 desktop, P2-5 editor and P3 node-pack roadmap lives in [`examples/gamenote-design/docs/开发路线.md`](examples/gamenote-design/docs/开发路线.md); the node-pack product design is in [`examples/gamenote-design/docs/节点包.md`](examples/gamenote-design/docs/节点包.md). Both also appear as nodes on the self-bootstrap canvas.
- `examples/game-design-sample/`: three child canvases covering object, structure and software design layers.

Both folders can be connected with “Connect folder”, or opened by their `canvas.gnote.json`. Examples are read in place; the files are ordinary files you can edit with any tool.

## MCP: let other AI tools read and write a project

The repo includes a local MCP server so Claude Desktop, Cursor, VS Code and other MCP clients can read and modify project files without opening GameNote.

```bash
npm run mcp -- /path/to/project
```

It only touches `canvas.gnote.json`, `canvases/*.gnote.json` and `nodes/*.md|json`, and supports listing canvases, reading / writing nodes, creating / updating / deleting nodes, connections, search and sample data for every node type. See [`mcp/README.md`](mcp/README.md) for full configuration.

## Support

If GameNote Studio helps your work, you can support the project on 爱发电 (Afdian):

<https://ifdian.net/a/2594dianran>

Sponsorship covers code-signing certificates, licensed assets, and ongoing docs and examples. The project stays open source under MIT.

## Tech stack

React 19 · TypeScript 7 · Vite 8 · React Flow (`@xyflow/react`) · Three.js · lucide-react · Electron · electron-builder

## License

[MIT License](LICENSE) © 2026 GameNote Studio
