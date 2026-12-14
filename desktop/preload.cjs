const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('sanctuaryDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
