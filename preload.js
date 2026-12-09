const { contextBridge, ipcRenderer } = require('electron');
const IN = ['out', 'learn', 'input', 'link', 'syphon', 'status', 'blackout', 'tour', 'settings'], OUT = ['devices', 'cmd', 'lang'];
contextBridge.exposeInMainWorld('vybraLive', {
  on: (ch, cb) => IN.includes(ch) && ipcRenderer.on(ch, (e, d) => cb(d)),
  send: (ch, d) => OUT.includes(ch) && ipcRenderer.send(ch, d),
  // the media library: list it, add files (the app asks which, and copies them), remove one
  media: { list: () => ipcRenderer.invoke('media-list'), add: kind => ipcRenderer.invoke('media-add', kind), remove: id => ipcRenderer.invoke('media-remove', id) },
});
// Syphon frames come straight from the page's readback worker through this port, never through the page's own thread
window.addEventListener('message', e => { if (e.source === window && e.data === 'vybra-syphon-port' && e.ports[0]) ipcRenderer.postMessage('syphon-port', null, [e.ports[0]]); });
