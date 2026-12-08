const { contextBridge, ipcRenderer } = require('electron');
const IN = ['out', 'look', 'learn', 'input', 'link', 'syphon', 'syphon-ack', 'status', 'blackout', 'saved'], OUT = ['devices', 'cmd'];
contextBridge.exposeInMainWorld('vybraLive', {
  on: (ch, cb) => IN.includes(ch) && ipcRenderer.on(ch, (e, d) => cb(d)),
  send: (ch, d) => OUT.includes(ch) && ipcRenderer.send(ch, d),
  frame: (px, w, h) => ipcRenderer.send('syphon-frame', px, w, h),
});
