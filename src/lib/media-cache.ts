/* ------------------------------------------------------------------ */
/* 模型与图片缓存                                                       */
/*                                                                     */
/* 3D 预览在滚动时会反复挂载卸载（视口外不渲染），如果每次都重新下载、  */
/* 重新 base64 解码同一个 GLB，滚一下就卡一下。这里把原始字节留下来，   */
/* 解析仍然每次自己做，但不用再走网络和 base64。                        */
/* ------------------------------------------------------------------ */

const modelBytes = new Map<string, Promise<ArrayBuffer>>();
const imageBytes = new Map<string, Promise<Blob>>();

/** 取一份模型的原始字节；同一个 src 只下载一次。 */
export function loadModelBytes(src: string): Promise<ArrayBuffer> {
  const cached = modelBytes.get(src);
  if (cached) return cached;
  const task = fetch(src).then((response) => {
    if (!response.ok) throw new Error(`模型读取失败：${response.status}`);
    return response.arrayBuffer();
  });
  // 失败不要留在缓存里，下次还能重试。
  task.catch(() => modelBytes.delete(src));
  modelBytes.set(src, task);
  return task;
}

/** 取一份图片的二进制；精灵切帧、尺寸测量都会用到。 */
export function loadImageBlob(src: string): Promise<Blob> {
  const cached = imageBytes.get(src);
  if (cached) return cached;
  const task = fetch(src).then((response) => {
    if (!response.ok) throw new Error(`图片读取失败：${response.status}`);
    return response.blob();
  });
  task.catch(() => imageBytes.delete(src));
  imageBytes.set(src, task);
  return task;
}

/** 项目切换、资源被替换时清掉，避免一直攥着旧字节。 */
export function clearMediaCache(): void {
  modelBytes.clear();
  imageBytes.clear();
}

export function forgetMedia(src: string): void {
  modelBytes.delete(src);
  imageBytes.delete(src);
  imageElements.delete(src);
}

/* ------------------------------------------------------------------ */
/* 已解码的图片元素                                                     */
/*                                                                     */
/* 精灵节点在滚出视口时会卸载，滚回来又挂载一次；每次都 new Image() 就要 */
/* 重新解码同一张图。这里按 src 复用已经解码好的 <img>，解码只做一次。   */
/* ------------------------------------------------------------------ */

const imageElements = new Map<string, Promise<HTMLImageElement>>();

export function loadDecodedImage(src: string): Promise<HTMLImageElement> {
  const cached = imageElements.get(src);
  if (cached) return cached;
  const task = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`图片读取失败：${src.slice(0, 64)}`));
    image.src = src;
  });
  task.catch(() => imageElements.delete(src));
  imageElements.set(src, task);
  return task;
}
