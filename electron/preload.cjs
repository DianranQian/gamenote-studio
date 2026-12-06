/*
 * 桌面端只暴露受控的桥接 API，不向页面开放 Node。
 * 渲染进程通过 onMenuCommand 接收原生菜单动作，快捷键仍由页面自己处理。
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gamenote', {
  isDesktop: true,
  platform: process.platform,
  onMenuCommand(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, command) => callback(command);
    ipcRenderer.on('gamenote:menu-command', listener);
    return () => ipcRenderer.removeListener('gamenote:menu-command', listener);
  },
  rendererReady() {
    ipcRenderer.send('gamenote:renderer-ready');
  },
  onOpenProjectFile(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, request) => callback(request);
    ipcRenderer.on('gamenote:open-project-file', listener);
    return () =>
      ipcRenderer.removeListener('gamenote:open-project-file', listener);
  },
  setMenuLanguage(language) {
    ipcRenderer.send(
      'gamenote:set-menu-language',
      language === 'en' ? 'en' : 'zh',
    );
  },
  saveExport(payload) {
    return ipcRenderer.invoke('gamenote:save-export', payload);
  },
  getAppInfo() {
    return ipcRenderer.invoke('gamenote:app-info');
  },
  openExternal(url) {
    return ipcRenderer.invoke('gamenote:open-external', url);
  },
});
