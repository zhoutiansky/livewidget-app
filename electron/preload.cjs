'use strict';

/**
 * 预加载脚本：只暴露只读的桌面端标识，不向页面开放 Node / IPC 能力。
 * 渲染进程仍是纯 Web 环境，所有接口请求直连线上生产服务。
 */

const { contextBridge } = require('electron');

const versions = process.versions || {};

contextBridge.exposeInMainWorld('livewidgetDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: versions.electron || '',
    chrome: versions.chrome || '',
    node: versions.node || '',
  },
});
