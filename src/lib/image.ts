export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('读取失败'));
    reader.readAsDataURL(file);
  });
}

/** 图片先缩到 1600px 内再存，避免画布数据把本地存储撑爆。 */
export async function imageFileToDataUrl(file: File): Promise<string> {
  // 小 GIF 保留原始文件，避免丢失动画。
  if (file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) {
    return readAsDataUrl(file);
  }

  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > 1600 ? 1600 / longest : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建画布');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/webp', 0.9);
  } catch {
    // SVG 等格式 createImageBitmap 可能不支持，退回原始数据。
    return readAsDataUrl(file);
  }
}

export async function readImageFile(
  file: File,
): Promise<{ src: string; alt: string }> {
  return { src: await imageFileToDataUrl(file), alt: file.name };
}
