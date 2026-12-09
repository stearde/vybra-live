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

/* ---- the media library: videos, pictures and 3D models the DJ adds are copied here, so scenes find them at the next launch */
const MEDIA = path.join(app.getPath('userData'), 'media'), MEDIA_LIST = path.join(MEDIA, 'list.json');
const KINDS = { video: ['mp4', 'mov', 'm4v', 'webm'], image: ['jpg', 'jpeg', 'png', 'webp', 'gif'], model: ['glb', 'gltf', 'obj', 'fbx'] };
const mediaList = () => { try { return JSON.parse(fs.readFileSync(MEDIA_LIST, 'utf8')); } catch { return []; } };
const saveMedia = l => { fs.mkdirSync(MEDIA, { recursive: true }); fs.writeFileSync(MEDIA_LIST, JSON.stringify(l)); return l; };
// videos must seek: <video> asks for byte ranges
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'text/plain', mtl: 'text/plain', fbx: 'application/octet-stream', bin: 'application/octet-stream' };
// the files a 3D model points to, beside it or below it: a .gltf's buffers and textures, an .obj's .mtl and its textures.
// shortcut: an .fbx's external textures (absolute paths from the author's machine) are not looked for; embedded ones work
function modelFiles(src) {
  const dir = path.dirname(src), ext = path.extname(src).slice(1).toLowerCase(), out = new Set();
  // Windows exports write Texture\\file.png: backslashes become slashes
  const add = u => { if (!u || /^(data:|[a-z]+:)/i.test(u)) return; const f = path.resolve(dir, decodeURIComponent(u.replace(/\\+/g, '/'))); if (f.startsWith(dir + path.sep) && fs.existsSync(f)) out.add(f); return f; };
  try {
    if (ext === 'gltf') { const j = JSON.parse(fs.readFileSync(src, 'utf8')); for (const b of [...(j.buffers || []), ...(j.images || [])]) add(b.uri); }
    if (ext === 'obj') for (const m of fs.readFileSync(src, 'utf8').matchAll(/^mtllib\s+(.+?)\s*$/gm)) {
      const mtl = add(m[1]);
      if (mtl && fs.existsSync(mtl)) for (const x of fs.readFileSync(mtl, 'utf8').matchAll(/^\s*(?:map_\w+|bump|disp|norm|refl)\s+(?:-\w+\s+[\d.\s-]+?\s+)*(\S[^\r\n]*?)\s*$/gm)) add(x[1]);
    }
  } catch (e) { console.warn('Model files not read:', e.message); }
  return [...out].map(f => [f, path.relative(dir, f)]);
}
function serveRange(file, range) {
  let size; try { size = fs.statSync(file).size; } catch { return new Response('Not found', { status: 404 }); }
  const type = MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', m = /bytes=(\d*)-(\d*)/.exec(range || '');
  const start = m && m[1] ? +m[1] : 0, end = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  const body = require('stream').Readable.toWeb(fs.createReadStream(file, { start, end }));
  return new Response(body, { status: m ? 206 : 200, headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes', ...(m ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) } });
}

/* ---- the live setup, kept between launches: after a restart (or a crash) the show comes back as it was */
const CFG = path.join(app.getPath('userData'), 'live.json');
const cfg = Object.assign({ wall: false, syphon: false, link: true, display: 0 }, (() => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch { return {}; } })());
let quitting = false; // windows closing because the app quits must not be saved as "wall off"
const save = () => { if (!quitting) try { fs.writeFileSync(CFG, JSON.stringify(cfg)); } catch (e) { console.error('Settings not saved:', e.message); } };

let win, wallWin = null, wallMode = null, syphon = null, syClients = false, syTimer = 0, black = false, link = null, lk = { bpm: 0, peers: 0 };
let devices = [], inputId = '', learning = false, awake = -1;
// the language, English or Italian: chosen at the first launch (the page asks), changed in Settings. VYBRA_LANG: tests
const lang = () => process.env.VYBRA_LANG || cfg.lang || '';
const IT = {
  'Live': 'Live', 'Wall output': 'Uscita Wall', 'Wall display': 'Display del Wall', 'Automatic (first external display)': 'Automatico (primo display esterno)',
  ' (this screen)': ' (questo schermo)', 'Syphon output': 'Uscita Syphon', 'Forget MIDI mappings': 'Dimentica le mappature MIDI',
  'Audio input': 'Ingresso audio', 'No inputs yet: allow the microphone for Vybra Stage': 'Nessun ingresso: consenti il microfono a Vybra Stage',
  'Vybra Stage tour': 'Tour di Vybra Stage', 'Settings…': 'Impostazioni…', 'Language': 'Lingua',
  'Keep playing': 'Continua', 'Quit': 'Esci', 'Vybra Stage is on air': 'Vybra Stage è in onda',
  'Quitting stops the wall and the Syphon output. The next launch brings them back.': 'Uscendo si fermano il Wall e l’uscita Syphon. Al prossimo avvio ripartono da soli.',
  '3D models (GLB, glTF, OBJ, FBX)': 'Modelli 3D (GLB, glTF, OBJ, FBX)', 'Videos and pictures': 'Video e immagini',
};
const T = s => (lang() === 'it' && IT[s]) || s;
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

/* ---- Syphon: a worker in the page reads the plate back and sends it through a message port; the Metal server publishes it.
   shortcut: a pixel copy (capped at ~1080p's pixel count); an offscreen window's IOSurface would be zero-copy, but Electron 45 leaves
   a window.open child that is offscreen at 0×0 and never painting (checked again with setContentSize), and a separate window can't
   share the page's WebGL. Revisit if that changes. */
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

// a new language: the menus now, the page after a reload in it (the wall, Syphon and the input come back by themselves)
function setLang(v) { if (!['en', 'it'].includes(v)) return; cfg.lang = v; save(); buildMenu(); win?.webContents.reload(); }
const setBlackout = on => { black = on; send('blackout', on); buildMenu(); status(); };
const setLearning = on => { learning = on; send('learn', on); buildMenu(); status(); };
const setLink = on => { if (!link) return; on ? link.enable() : link.disable(); cfg.link = on; save(); buildMenu(); status(); };
const commands = {
  wall: () => toggleWall(), syphon: () => setSyphon(!syphon), blackout: () => setBlackout(!black), learn: () => setLearning(!learning),
};

function buildMenu() {
  const p = screen.getPrimaryDisplay();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { label: T('Settings…'), accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
      { label: T('Language'), submenu: [['en', 'English'], ['it', 'Italiano']].map(([v, l]) => ({ label: l, type: 'radio', checked: lang() === v, click: () => setLang(v) })) },
      { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' },
    {
      label: 'Live', submenu: [
        { label: T('Wall output'), type: 'checkbox', checked: !!wallWin, accelerator: 'CmdOrCtrl+E', click: () => toggleWall() },
        {
          label: T('Wall display'), submenu: [
            { label: T('Automatic (first external display)'), type: 'radio', checked: !cfg.display, click: () => { cfg.display = 0; save(); followDisplays(); } },
            ...screen.getAllDisplays().map(d => ({ label: `${d.label || 'Display'} · ${d.size.width}×${d.size.height}${d.id === p.id ? T(' (this screen)') : ''}`, type: 'radio', checked: cfg.display === d.id, click: () => { cfg.display = d.id; save(); followDisplays(); } })),
          ],
        },
        { label: T('Syphon output'), type: 'checkbox', checked: !!syphon, enabled: !!Syphon, click: () => setSyphon(!syphon) },
        { type: 'separator' },
        { label: 'Blackout', type: 'checkbox', checked: black, accelerator: 'CmdOrCtrl+B', click: () => setBlackout(!black) },
        { type: 'separator' },
        { label: 'MIDI learn', type: 'checkbox', accelerator: 'CmdOrCtrl+L', checked: learning, click: () => setLearning(!learning) },
        { label: T('Forget MIDI mappings'), click: () => send('learn', 'clear') },
        { type: 'separator' },
        { label: 'Ableton Link', type: 'checkbox', checked: !!link?.linkEnable, enabled: !!link, click: () => setLink(!link.linkEnable) },
      ],
    },
    {
      label: T('Audio input'), submenu: devices.length
        ? devices.map(d => ({ label: d.label || 'Input ' + d.deviceId.slice(0, 6), type: 'radio', checked: d.deviceId === inputId, click: () => { inputId = d.deviceId; send('input', inputId); } }))
        : [{ label: T('No inputs yet: allow the microphone for Vybra Stage'), enabled: false }],
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: T('Vybra Stage tour'), click: () => send('tour') }] },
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
  // vybra://app/… is Vybra's page; under it /__three/… is three.js (the 3D visual) and /__media/… the DJ's videos, pictures and models.
  // One origin: modules load without CORS, and WebGL may read the videos and pictures
  // /__ears/… is the instrument recognition (YAMNet and TensorFlow.js, in a worker)
  const DIRS = { __three: path.join(__dirname, 'node_modules', 'three'), __ears: path.join(__dirname, 'ears'), __media: MEDIA };
  protocol.handle('vybra', req => {
    const u = new URL(req.url), p = decodeURIComponent(u.pathname), top = p.split('/')[1], root = DIRS[top] || ROOT;
    const file = path.join(root, DIRS[top] ? p.slice(top.length + 1) : p);
    if (u.host !== 'app' || !file.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
    if (top === '__media') return serveRange(file, req.headers.get('range'));
    return net.fetch(pathToFileURL(file).toString());
  });
  const allow = ['media', 'midi', 'midiSysex', 'fullscreen', 'wake-lock', 'screen-wake-lock'];
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(allow.includes(p)));
  session.defaultSession.setPermissionCheckHandler((wc, p) => allow.includes(p));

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
    // a reloaded page (⌘R, a new language, a crash) has lost its wall: open it afresh, as the show was
    if (wallWin) { const w = wallWin; wallWin = null; w.removeAllListeners('closed'); w.close(); }
    await win.webContents.executeJavaScript(`window.__lang = ${JSON.stringify(lang())};`);
    for (const f of ['i18n.js', 'live.js', 'looks.js', 'visuals.js', 'tour.js']) await win.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    // the show comes back as it was
    if (syphon) send('syphon', { on: true, clients: syClients }); else if (cfg.syphon) setSyphon(true);
    if (cfg.wall && !wallWin) toggleWall(true);
    status();
  });
  // quitting while on air stops the wall and Syphon: ask first
  win.on('close', e => {
    if (!onAir() || process.env.VYBRA_NO_CONFIRM) return;
    const r = dialog.showMessageBoxSync(win, { type: 'warning', buttons: [T('Keep playing'), T('Quit')], defaultId: 0, cancelId: 0, message: T('Vybra Stage is on air'), detail: T('Quitting stops the wall and the Syphon output. The next launch brings them back.') });
    if (r === 0) { e.preventDefault(); quitting = false; } else quitting = true;
  });
  win.on('closed', () => { win = null; app.quit(); });
  // the page crashed or was killed: it comes back by itself, the show with it
  win.webContents.on('render-process-gone', (e, d) => { console.error('Page gone:', d.reason); if (d.reason !== 'clean-exit') setTimeout(() => win?.webContents.reload(), 500); });
  ipcMain.handle('media-list', () => mediaList());
  ipcMain.handle('media-add', async (e, kind) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: T(kind === 'model' ? '3D models (GLB, glTF, OBJ, FBX)' : 'Videos and pictures'), extensions: kind === 'model' ? KINDS.model : [...KINDS.video, ...KINDS.image] }] });
    const list = mediaList();
    for (const src of r.filePaths) {
      const ext = path.extname(src).slice(1).toLowerCase(), k = Object.keys(KINDS).find(k => KINDS[k].includes(ext));
      if (!k) continue;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let file = id + '.' + ext;
      fs.mkdirSync(MEDIA, { recursive: true });
      if (k === 'model') { // a model gets its own folder: the files it points to keep their places beside it
        file = id + '/' + path.basename(src);
        for (const [f, rel] of [[src, path.basename(src)], ...modelFiles(src)]) { const to = path.join(MEDIA, id, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(f, to); }
      } else fs.copyFileSync(src, path.join(MEDIA, file));
      list.push({ id, kind: k, name: path.basename(src, path.extname(src)), file });
    }
    return saveMedia(list);
  });
  ipcMain.handle('media-remove', (e, id) => {
    const list = mediaList(), it = list.find(m => m.id === id);
    if (it) try { const top = it.file.split('/')[0]; fs.rmSync(path.join(MEDIA, it.file.includes('/') && top ? top : it.file), { recursive: true }); } catch { }
    return saveMedia(list.filter(m => m.id !== id));
  });
  ipcMain.on('devices', (e, list) => { devices = list; inputId = list.find(d => d.selected)?.deviceId || inputId; buildMenu(); });
  ipcMain.on('cmd', (e, c) => commands[c]?.());
  ipcMain.on('lang', (e, v) => setLang(v));
  let sySeq = 0; // two readers take turns: a frame that arrives after a newer one is dropped
  ipcMain.on('syphon-port', e => {
    const port = e.ports[0]; sySeq = 0; // a reloaded page counts from 1 again
    // RGBA rows top-down, as a canvas reads them
    port.on('message', ({ data }) => { const { px, w, h, n } = data || {}; if (n < sySeq) return; sySeq = n; if (syphon && px?.length === w * h * 4) syphon.publishImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength), { x: 0, y: 0, width: w, height: h }, { width: w, height: h }, false); });
    port.start();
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
