// Vybra Stage: Vybra's index.html in a Mac app, with a full-screen output for the LED wall, a Syphon output (Resolume, MadMapper…),
// a chosen audio input (the mixer's booth/rec out), Ableton Link beats, MIDI learn and a blackout, all shown in the page's LIVE panel.
const { app, BrowserWindow, Menu, protocol, net, session, screen, ipcMain, dialog, powerSaveBlocker } = require('electron');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');

// the packaged app carries its own copy of Vybra; in development it serves the sibling folder, so there is one engine
const ROOT = path.resolve(process.env.VYBRA_DIR || (app.isPackaged ? path.join(process.resourcesPath, 'vybra') : path.join(__dirname, '..', 'Vybra')));

protocol.registerSchemesAsPrivileged([{ scheme: 'vybra', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let Syphon = null;
try { Syphon = require('node-syphon'); } catch (e) { console.error('Syphon unavailable:', e.message); }

if (process.env.VYBRA_USER_DATA) app.setPath('userData', process.env.VYBRA_USER_DATA); // tests run on their own settings
else { // the app was called Vybra DJ, Last Straw and Vybra Live before: its settings, scenes and MIDI mappings move to the new name once
  const cur = app.getPath('userData'), old = ['Vybra DJ', 'Last Straw', 'Vybra Live'].map(n => path.join(app.getPath('appData'), n)).find(d => fs.existsSync(d));
  try { if (old && !fs.existsSync(cur)) fs.renameSync(old, cur); } catch (e) { console.warn('Settings not moved:', e.message); }
}

/* ---- the live setup, kept between launches: after a restart (or a crash) the show comes back as it was */
const CFG = path.join(app.getPath('userData'), 'live.json');
const cfg = Object.assign({ wall: false, syphon: false, link: true, display: 0 }, (() => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch { return {}; } })());
let quitting = false; // windows closing because the app quits must not be saved as "wall off"
const save = () => { if (!quitting) try { fs.writeFileSync(CFG, JSON.stringify(cfg)); } catch (e) { console.error('Settings not saved:', e.message); } };

let win, wallWin = null, wallMode = null, syphon = null, syClients = false, syTimer = 0, black = false, link = null, lk = { bpm: 0, peers: 0 };
let devices = [], inputId = '', learning = false, awake = -1;
const send = (ch, d) => win?.webContents.send(ch, d);
const onAir = () => !!(wallWin || syphon);

function status() {
  const d = wallWin && wallMode !== 'preview' && wallDisplay();
  send('status', {
    link: link ? { on: !!link.linkEnable, bpm: lk.bpm, peers: lk.peers } : null,
    wall: wallWin ? (d ? `${d.label || 'Display'} · ${d.size.width}×${d.size.height}` : 'preview window (no external display)') : '',
    syphon: syphon ? (syClients ? 'sending' : 'waiting for a client') : '', blackout: black, learning,
  });
  // the Mac must not sleep or dim the wall in the middle of a set
  if (onAir() && awake < 0) awake = powerSaveBlocker.start('prevent-display-sleep');
  if (!onAir() && awake >= 0) { powerSaveBlocker.stop(awake); awake = -1; }
  win?.setTitle(['Vybra Stage', onAir() && 'ON AIR', link?.linkEnable && lk.peers && `Link ${lk.bpm.toFixed(1)} BPM`].filter(Boolean).join(' · '));
}

/* ---- wall: borderless and full screen on the chosen (or first external) display; a preview window when there is none.
   It follows the displays: plug the LED processor in mid-set and the wall moves there */
const wallDisplay = () => { const ds = screen.getAllDisplays(), p = screen.getPrimaryDisplay(); return ds.find(d => d.id === cfg.display) || ds.find(d => d.id !== p.id) || null; };
function toggleWall(on = !wallWin) {
  if (!on === !wallWin) return;
  if (on) send('out'); else wallWin.close();
}
function followDisplays() {
  if (!wallWin) return status();
  const d = wallDisplay();
  if ((d ? d.id : 'preview') !== wallMode) { wallWin.close(); setTimeout(() => toggleWall(true), 400); return; } // full screen ↔ preview, or another display: open it afresh
  // same display, new resolution. Already covering it: leave it alone (toggling full screen shows the menu bar, which is itself a display change)
  const b = wallWin.getBounds(), same = d && ['x', 'y', 'width', 'height'].every(k => b[k] === d.bounds[k]);
  if (d && !(same && wallWin.isSimpleFullScreen())) { wallWin.setSimpleFullScreen(false); wallWin.setBounds(d.bounds); wallWin.setSimpleFullScreen(true); }
  status();
}

/* ---- Syphon: the page reads the plate back without waiting on the GPU and sends one frame at a time; the Metal server publishes it.
   shortcut: a pixel copy (capped at ~1080p's pixel count); an offscreen window's IOSurface would be zero-copy, but Electron 45 leaves
   a window.open child that is offscreen at 0×0, and a separate window can't share the page's WebGL. Revisit if that changes. */
function setSyphon(on) {
  if (!Syphon || !on === !syphon) return;
  if (on) {
    syphon = new Syphon.SyphonMetalServer('Vybra Stage');
    // read back only while someone is watching: hasClients turns the copy on and off
    syTimer = setInterval(() => { const c = syphon.hasClients; if (c !== syClients) { syClients = c; send('syphon', { on: true, clients: c }); status(); } }, 250);
  } else { clearInterval(syTimer); syphon.dispose(); syphon = null; syClients = false; }
  cfg.syphon = on; save();
  send('syphon', { on, clients: syClients });
  buildMenu(); status();
}

const setBlackout = on => { black = on; send('blackout', on); buildMenu(); status(); };
const setLearning = on => { learning = on; send('learn', on); buildMenu(); status(); };
const setLink = on => { if (!link) return; on ? link.enable() : link.disable(); cfg.link = on; save(); buildMenu(); status(); };
const commands = {
  wall: () => toggleWall(), syphon: () => setSyphon(!syphon), blackout: () => setBlackout(!black), learn: () => setLearning(!learning),
};

function buildMenu() {
  const p = screen.getPrimaryDisplay();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    {
      label: 'Live', submenu: [
        { label: 'Wall output', type: 'checkbox', checked: !!wallWin, accelerator: 'CmdOrCtrl+E', click: () => toggleWall() },
        {
          label: 'Wall display', submenu: [
            { label: 'Automatic (first external display)', type: 'radio', checked: !cfg.display, click: () => { cfg.display = 0; save(); followDisplays(); } },
            ...screen.getAllDisplays().map(d => ({ label: `${d.label || 'Display'} · ${d.size.width}×${d.size.height}${d.id === p.id ? ' (this screen)' : ''}`, type: 'radio', checked: cfg.display === d.id, click: () => { cfg.display = d.id; save(); followDisplays(); } })),
          ],
        },
        { label: 'Syphon output', type: 'checkbox', checked: !!syphon, enabled: !!Syphon, click: () => setSyphon(!syphon) },
        { type: 'separator' },
        { label: 'Blackout', type: 'checkbox', checked: black, accelerator: 'CmdOrCtrl+B', click: () => setBlackout(!black) },
        { type: 'separator' },
        { label: 'MIDI learn', type: 'checkbox', accelerator: 'CmdOrCtrl+L', checked: learning, click: () => setLearning(!learning) },
        { label: 'Forget MIDI mappings', click: () => send('learn', 'clear') },
        { type: 'separator' },
        { label: 'Ableton Link', type: 'checkbox', checked: !!link?.linkEnable, enabled: !!link, click: () => setLink(!link.linkEnable) },
      ],
    },
    {
      label: 'Audio input', submenu: devices.length
        ? devices.map(d => ({ label: d.label || 'Input ' + d.deviceId.slice(0, 6), type: 'radio', checked: d.deviceId === inputId, click: () => { inputId = d.deviceId; send('input', inputId); } }))
        : [{ label: 'No inputs yet: allow the microphone for Vybra Stage', enabled: false }],
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]));
}

function startLink() {
  try { link = new (require('abletonlink'))(); } catch (e) { console.error('Ableton Link unavailable:', e.message); return; }
  if (cfg.link) link.enable(); else link.disable();
  // the page extrapolates the beat from (beat, bpm, time): no IPC jitter on the downbeat
  link.startUpdate(50, (beat, phase, bpm, playing, peers) => {
    send('link', { beat, bpm, peers, at: Date.now() });
    if (Math.abs(bpm - lk.bpm) > .05 || peers !== lk.peers) { lk = { bpm, peers }; status(); }
  });
}

app.whenReady().then(() => {
  protocol.handle('vybra', req => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url).pathname));
    if (!file.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const allow = ['media', 'midi', 'midiSysex', 'fullscreen', 'wake-lock', 'screen-wake-lock'];
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(allow.includes(p)));
  session.defaultSession.setPermissionCheckHandler((wc, p) => allow.includes(p));
  // videos and posters save straight to Movies/Pictures › Vybra Stage: no Save dialog in the middle of a set
  session.defaultSession.on('will-download', (e, item) => {
    const name = item.getFilename(), kind = /\.(png|jpe?g)$/i.test(name) ? 'pictures' : 'videos';
    const folder = path.join(app.getPath(kind), 'Vybra Stage');
    fs.mkdirSync(folder, { recursive: true });
    let file = path.join(folder, name);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(folder, name.replace(/(\.\w+)$/, ` ${i}$1`));
    item.setSavePath(file);
    item.once('done', (ev, state) => send('saved', state === 'completed' ? `Saved in ${kind === 'videos' ? 'Movies' : 'Pictures'} › Vybra Stage › ${path.basename(file)}` : `Not saved (${state}).`));
  });

  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, backgroundColor: '#060607', title: 'Vybra Stage',
    // autoplay: after a restart the input starts listening again without a click
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.on('page-title-updated', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ frameName }) => {
    if (frameName !== 'vybra-wall') return { action: 'deny' };
    const d = wallDisplay(); wallMode = d ? d.id : 'preview';
    const o = d ? { ...d.bounds, frame: false } : { x: 80, y: 80, width: 960, height: 540 };
    return { action: 'allow', overrideBrowserWindowOptions: { ...o, backgroundColor: '#000', title: 'Vybra Stage Wall', autoHideMenuBar: true, webPreferences: { backgroundThrottling: false } } };
  });
  win.webContents.on('did-create-window', w => {
    wallWin = w; cfg.wall = true; save(); buildMenu(); status();
    if (wallMode !== 'preview') w.setSimpleFullScreen(true); // covers the menu bar, no Spaces animation
    w.on('closed', () => { wallWin = null; cfg.wall = false; save(); buildMenu(); status(); });
  });
  win.webContents.on('did-finish-load', async () => {
    await win.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, 'live.js'), 'utf8'));
    // the show comes back as it was
    if (syphon) send('syphon', { on: true, clients: syClients }); else if (cfg.syphon) setSyphon(true);
    if (cfg.wall && !wallWin) toggleWall(true);
    status();
  });
  // quitting while on air stops the wall and Syphon: ask first
  win.on('close', e => {
    if (!onAir() || process.env.VYBRA_NO_CONFIRM) return;
    const r = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Keep playing', 'Quit'], defaultId: 0, cancelId: 0, message: 'Vybra Stage is on air', detail: 'Quitting stops the wall and the Syphon output. The next launch brings them back.' });
    if (r === 0) { e.preventDefault(); quitting = false; } else quitting = true;
  });
  win.on('closed', () => { win = null; app.quit(); });
  ipcMain.on('devices', (e, list) => { devices = list; inputId = list.find(d => d.selected)?.deviceId || inputId; buildMenu(); });
  ipcMain.on('cmd', (e, c) => commands[c]?.());
  ipcMain.on('syphon-frame', (e, px, w, h) => {
    // RGBA rows bottom-up, as WebGL reads them
    if (syphon) syphon.publishImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength), { x: 0, y: 0, width: w, height: h }, { width: w, height: h }, true);
    e.sender.send('syphon-ack');
  });
  for (const ev of ['display-added', 'display-removed']) screen.on(ev, () => { buildMenu(); followDisplays(); });
  // a full-screen wall hides that display's menu bar, which macOS reports as a change of its work area: only a new resolution or scale counts,
  // or the wall and the menu bar chase each other forever
  screen.on('display-metrics-changed', (e, d, changed) => { if (changed.some(c => c === 'bounds' || c === 'scaleFactor')) { buildMenu(); followDisplays(); } });
  startLink();
  buildMenu();
  win.loadURL('vybra://app/index.html');
});

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
// shortcut: abletonlink 0.2.0-beta leaves a static std::thread joinable, so a normal exit aborts ("quit unexpectedly").
// Save settings and MIDI maps, then end the process without static destructors; drop this when the module is fixed.
app.on('will-quit', e => {
  if (syphon) { clearInterval(syTimer); syphon.dispose(); syphon = null; }
  if (!link) return;
  e.preventDefault(); link.stopUpdate(); link.disable(); link = null;
  session.defaultSession.flushStorageData();
  setTimeout(() => process.kill(process.pid, 'SIGKILL'), 300);
});
