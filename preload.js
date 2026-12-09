const { contextBridge, ipcRenderer } = require('electron');
const IN = ['out', 'learn', 'input', 'link', 'syphon', 'status', 'blackout', 'tour'], OUT = ['devices', 'cmd'];
contextBridge.exposeInMainWorld('vybraLive', {
  on: (ch, cb) => IN.includes(ch) && ipcRenderer.on(ch, (e, d) => cb(d)),
  send: (ch, d) => OUT.includes(ch) && ipcRenderer.send(ch, d),
});
// Syphon frames come straight from the page's readback worker through this port, never through the page's own thread
window.addEventListener('message', e => { if (e.source === window && e.data === 'vybra-syphon-port' && e.ports[0]) ipcRenderer.postMessage('syphon-port', null, [e.ports[0]]); });
