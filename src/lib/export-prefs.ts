/* ------------------------------------------------------------------ */
/* 导出偏好                                                             */
/*                                                                     */
/* 和主题、密度一样只是本机偏好：记住上次用的格式、配色和倍率，          */
/* 下次打开导出面板不用重新选。不写进项目文件。                          */
/* ------------------------------------------------------------------ */

export type ExportFormatId =
  | 'png'
  | 'svg'
  | 'pdf'
  | 'md'
  | 'json'
  | 'native'
  | 'zip';

export type ExportPaletteId = 'paper' | 'dark' | 'light';

export type ExportPrefs = {
  format: ExportFormatId;
  palette: ExportPaletteId;
  scale: 1 | 2 | 3;
};

const KEY = 'gamenote-studio.export';

const FORMATS = new Set<ExportFormatId>([
  'png',
  'svg',
  'pdf',
  'md',
  'json',
  'native',
  'zip',
]);
const PALETTES = new Set<ExportPaletteId>(['paper', 'dark', 'light']);
const SCALES = new Set([1, 2, 3]);

export const DEFAULT_EXPORT_PREFS: ExportPrefs = {
  format: 'png',
  palette: 'paper',
  scale: 2,
};

/** 读本机偏好；坏数据一律回退到默认值，不让一次手改的 JSON 卡住导出。 */
export function loadExportPrefs(): ExportPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_EXPORT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ExportPrefs>;
    const format =
      parsed.format && FORMATS.has(parsed.format)
        ? parsed.format
        : DEFAULT_EXPORT_PREFS.format;
    const palette =
      parsed.palette && PALETTES.has(parsed.palette)
        ? parsed.palette
        : DEFAULT_EXPORT_PREFS.palette;
    const scale =
      typeof parsed.scale === 'number' && SCALES.has(parsed.scale)
        ? (parsed.scale as ExportPrefs['scale'])
        : DEFAULT_EXPORT_PREFS.scale;
    return { format, palette, scale };
  } catch {
    return DEFAULT_EXPORT_PREFS;
  }
}

export function saveExportPrefs(prefs: ExportPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // 存不进去也不影响本次导出（隐私模式 / 配额满）。
  }
}
