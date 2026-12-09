// A night with Vybra Stage, end to end: input, wall, wide plate, Link, Syphon, blackout, scenes, recording, MIDI learn,
// display hotplug, restart recovery. Uses Chromium's fake audio input (no microphone prompt) and a throwaway settings folder.
const { _electron } = require('playwright-core'), ok = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = path.resolve(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'vybra-live-test-'));
const exe = process.env.VYBRA_APP || dir + '/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'; // VYBRA_APP: test the packaged app
const launch = () => _electron.launch({
  args: [...(process.env.VYBRA_APP ? [] : [dir]), '--use-fake-device-for-media-stream'], executablePath: exe,
  env: { ...process.env, VYBRA_USER_DATA: data, VYBRA_NO_CONFIRM: '1', VYBRA_LANG: 'en' },
});
const step = (name, v) => console.log(name.padEnd(32), typeof v === 'string' ? v : JSON.stringify(v));

(async () => {
  let app = await launch(), page = await app.firstWindow();
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', e => logs.push('ERR ' + e.message));
  await page.waitForFunction(() => window.__vybraLive, null, { timeout: 15000 });

  /* the tour opens by itself the first time, walks through the controls, and once done it stays closed */
  await page.waitForFunction(() => window.__vybraTour && !document.getElementById('tour').hidden, null, { timeout: 5000 });
  const tour = [];
  for (let i = 0; i < 14 && await page.evaluate(() => !document.getElementById('tour').hidden); i++) {
    tour.push(await page.evaluate(() => document.querySelector('#tourCard h2').textContent));
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  }
  step('tour', tour.join(' › '));
  ok(tour.length === 12 && new Set(tour).size === 12 && await page.evaluate(() => document.getElementById('tour').hidden && localStorage.getItem('vybraLive.tour') === 'done'), 'tour: twelve steps, then closed');
  const menu = (...labels) => app.evaluate(({ Menu }, labels) => {
    let items = Menu.getApplicationMenu().items;
    for (const l of labels.slice(0, -1)) items = items.find(i => i.label === l).submenu.items;
    const want = labels.at(-1), it = items.find(i => typeof want === 'string' ? i.label === want : new RegExp(want.re).test(i.label));
    it.click(); return it.label;
  }, labels);
  const checked = label => app.evaluate(({ Menu }, label) => Menu.getApplicationMenu().items.find(m => m.label === 'Live').submenu.items.find(i => i.label === label).checked, label);
  const panel = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#live > span')].map(s => { const b = s.querySelector('b'); return [s.firstChild.textContent, b.textContent + (b.className ? ` [${b.className}]` : '')]; })));
  const titles = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => w.getTitle()));
  // real WebGL errors (gl.getError) after each phase; Chromium's console only says "too many errors" once its readback notices pile up
  const glErrors = [], glCheck = async phase => { const e = await page.evaluate(() => { const o = []; let x; while ((x = gl.getError()) && o.length < 5) o.push(x); return o; }); if (e.length) glErrors.push(phase + ': ' + e); };
  const lum = p => p.evaluate(() => { const c = document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 101) { s += d[i] + d[i + 1] + d[i + 2]; n++; } return +(s / n / 3).toFixed(1); });

  /* before the set: the panel says what to do */
  await page.waitForTimeout(1500);
  const p0 = await panel(); step('panel at launch', p0);
  ok(/Audio input menu/.test(p0['AUDIO IN']), 'asks for the mixer input');
  ok(await page.evaluate(() => document.fonts.check('16px "Familjen Grotesk"')), 'font');

  /* a real external display (an LED processor, a monitor), when one is plugged in: the wall covers it and stays put.
     A full-screen wall hides that display's menu bar; taking that for a new resolution made the wall and the menu bar chase each other */
  const ext = await app.evaluate(({ screen }) => screen.getAllDisplays().filter(d => d.id !== screen.getPrimaryDisplay().id).map(d => `${d.label} ${d.size.width}×${d.size.height}`));
  if (ext.length) {
    await page.click('#lvWall'); await page.waitForTimeout(1500);
    const seen = new Set(); let slowest = 0;
    for (let i = 0; i < 8; i++) {
      const t = Date.now(); await page.evaluate(() => 0); slowest = Math.max(slowest, Date.now() - t);
      seen.add(await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Vybra Stage Wall'); return w && `${JSON.stringify(w.getBounds())} full screen: ${w.isSimpleFullScreen()}`; }));
      await page.waitForTimeout(400);
    }
    step('wall on the real display', { display: ext[0], states: [...seen], slowestMs: slowest });
    ok(seen.size === 1 && [...seen][0].endsWith('true') && slowest < 200, 'the wall stays full screen on the real display, the page stays responsive');
    await page.click('#lvWall'); await page.waitForTimeout(800);
  }
  // the rest of the night runs on a preview window, the same on any Mac: the external displays are hidden from the app
  await app.evaluate(({ screen }) => { const p = screen.getPrimaryDisplay(); screen.getAllDisplays = () => [p]; });

  /* the mixer input, chosen in the left bar: it starts listening, and the Audio input menu follows */
  const chosen = await page.evaluate(() => [...lvInput.options].find(o => /Fake Audio Input 1/.test(o.text))?.text);
  await page.selectOption('#lvInput', { label: chosen });
  await page.waitForTimeout(1500);
  const p1 = await panel(), inMenu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find(i => i.label === 'Audio input').submenu.items.find(i => i.checked)?.label);
  step('input chosen', `${chosen}: ${p1['AUDIO IN']} (menu: ${inMenu})`);
  ok(await page.evaluate(() => S.src === 'mic'), 'choosing the input starts listening');
  ok(/listening/.test(p1['AUDIO IN']) && inMenu === chosen, 'panel says it listens, the menu shows the same input');

  /* the wall */
  const tally = () => page.evaluate(() => !lvAir.classList.contains('off'));
  ok(!(await tally()), 'no LIVE tally before going on air');
  const [wall] = await Promise.all([app.waitForEvent('window'), page.click('#lvWall')]);
  await page.waitForTimeout(800);
  const p2 = await panel(); step('wall on', p2.OUTPUT);
  ok(/Wall/.test(p2.OUTPUT) && await page.evaluate(() => lvWall.classList.contains('on')), 'panel shows the wall');
  ok((await titles()).some(t => t.includes('ON AIR')), 'title says on air');

  /* a wide wall: rectangular plate, grains on its nodal lines (a muted test tone drives it) */
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Vybra Stage Wall').setContentSize(1400, 400));
  await page.evaluate(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { return d instanceof AudioDestinationNode ? d : c.call(this, d, ...a); }; return setSource('tone'); });
  await page.waitForTimeout(4000);
  const rect = await page.evaluate(() => { const g = grains(); let s = 0, n = 0; for (let i = 0; i < g.length; i += 20) { s += A[Math.round(g[i + 1] * 511) * 512 + Math.round(g[i] * 511)]; n++; } let u = 0; for (const v of A) u += v; return { aspect: RA, onLines: +(s / n).toFixed(3), uniform: +(u / A.length).toFixed(3) }; });
  await glCheck('wide plate');
  step('wide plate', rect); ok(rect.aspect > 3 && rect.onLines < rect.uniform * .4, 'grains on the nodal lines of the wide plate');
  step('panel input, test tone', (await panel())['AUDIO IN']);
  await wall.screenshot({ path: path.join(os.tmpdir(), 'vybra-wall.png') });

  /* Link: a real peer at 128 BPM; the sand jumps on its beats */
  const peer = new (require('abletonlink'))(); peer.enable(); await page.waitForTimeout(1500); peer.bpm = 128; peer.startUpdate(20);
  await page.waitForTimeout(2500);
  step('panel link', (await panel()).BEAT);
  const ks = await page.evaluate(() => new Promise(r => { const t0 = performance.now(), hits = []; let prev = 0; const f = () => { if (kick > prev + .3) hits.push(Math.round(performance.now() - t0)); prev = kick; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(hits); }; requestAnimationFrame(f); }));
  step('kicks (ms, ~469 apart)', ks); ok(ks.length >= 3 && ks.every((t, i) => !i || Math.abs(t - ks[i - 1] - 469) < 40), 'Link beats');
  // with Link, a scene is a cue: it waits for the next beat
  const cue = await page.evaluate(() => new Promise(r => { $('lvScene3').click(); const armed = lvScene3.classList.contains('arm') && S.map !== 'elettrico', t0 = performance.now();
    const f = () => S.map === 'elettrico' ? r({ armed, landedMs: Math.round(performance.now() - t0), at: Date.now() }) : performance.now() - t0 > 1500 ? r({ armed, landedMs: null }) : requestAnimationFrame(f); f(); }));
  // where it landed on the peer's own beat grid: right on a beat, within a frame or two
  const nowMs = Date.now(), beatAt = peer.beat - (nowMs - cue.at) / 60000 * peer.bpm, offBeat = Math.round(Math.min(beatAt % 1, 1 - beatAt % 1) * 60000 / peer.bpm);
  step('scene 3 with Link', { armed: cue.armed, landedMs: cue.landedMs, msFromBeat: offBeat });
  ok(cue.armed && cue.landedMs !== null && offBeat <= 30, 'scene lands on a beat');
  // Auto: the next scene after 16 bars, on a downbeat. A fast tempo keeps it short: 64 beats at 600 BPM are 6.4 s
  peer.bpm = 600; await page.waitForTimeout(1000);
  await page.click('#lvAuto');
  const au = await page.evaluate(() => new Promise(r => { const t0 = performance.now(), from = S.map; let label = '';
    const f = () => { if (!label && /Auto · \d+$/.test(lvAuto.textContent)) label = lvAuto.textContent;
      S.map !== from ? r({ to: S.map, s: Math.round((performance.now() - t0) / 100) / 10, label }) : performance.now() - t0 > 15000 ? r(null) : requestAnimationFrame(f); }; f(); }));
  step('auto, 16 bars at 600 BPM', au); ok(au && au.to === 'notte' && au.s >= 6 && au.s <= 13.5 && au.label, 'auto: next scene after 16 bars, bars shown');
  await page.click('#lvAuto'); peer.bpm = 128;
  peer.stopUpdate(); peer.disable();

  /* Syphon: a real client receives the plate, right side up, at frame rate, while the page keeps its frame rate */
  const Sy = require('node-syphon'), sdir = new Sy.SyphonServerDirectory(); sdir.listen();
  const server = () => sdir.servers.find(d => d.SyphonServerDescriptionNameKey === 'Vybra Stage');
  await page.click('#lvSyphon');
  const found = await new Promise((res, rej) => { const t0 = Date.now(), f = () => server() ? res(server()) : Date.now() - t0 > 8000 ? rej(new Error('no Syphon server')) : setTimeout(f, 100); f(); });
  const client = new Sy.SyphonOpenGLClient(found); let frames = 0, last = null;
  client.on('data', f => { frames++; last = f; });
  await page.waitForTimeout(2000); frames = 0; await page.waitForTimeout(1000);
  const fps = frames;
  const ft = await page.evaluate(() => new Promise(r => { const t = []; let p = performance.now(); const f = n => { t.push(n - p); p = n; t.length < 180 ? requestAnimationFrame(f) : r({ avg: +(t.reduce((a, b) => a + b) / t.length).toFixed(1), max: +Math.max(...t).toFixed(1), slow: t.filter(x => x > 17.5).length }); }; requestAnimationFrame(f); }));
  const rowsOf = (buf, w, h, n = 24) => Array.from({ length: n }, (_, b) => { let s = 0; for (let y = Math.floor(b * h / n); y < (b + 1) * h / n; y += 2) for (let x = 0; x < w; x += 7) { const i = (y * w + x) * 4; s += buf[i] + buf[i + 1] + buf[i + 2]; } return s; });
  const corr = (a, b) => { const m = v => v.reduce((x, y) => x + y) / v.length, ma = m(a), mb = m(b); let n = 0, da = 0, db = 0; a.forEach((v, i) => { n += (v - ma) * (b[i] - mb); da += (v - ma) ** 2; db += (b[i] - mb) ** 2; }); return n / Math.sqrt(da * db); };
  // the sand stands still, in a scene without flow, so the wall and a Syphon frame show the same picture
  // (a change of plate shape scatters the sand: let the figure form again before the sound stops)
  await page.evaluate(() => lvScene1.click()); await page.waitForTimeout(3000);
  await page.evaluate(() => { stopSources(); S.src = ''; }); await page.waitForTimeout(500);
  const wallRows = await wall.evaluate(`(${rowsOf})((c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data)(document.querySelector('canvas')), ...(c => [c.width, c.height])(document.querySelector('canvas')))`);
  const sy = { size: last.width + 'x' + last.height, fps, upright: +corr(rowsOf(last.buffer, last.width, last.height), wallRows).toFixed(2), mirrored: +corr(rowsOf(last.buffer, last.width, last.height), [...wallRows].reverse()).toFixed(2) };
  await glCheck('syphon');
  step('syphon', sy); step('frames, wall + Syphon client', ft); step('panel output', (await panel()).OUTPUT);
  ok(fps >= 50, 'Syphon at frame rate'); ok(Math.abs(last.width / last.height - 3.5) < .1 && last.width * last.height <= 1920 * 1080, 'Syphon: wall proportions, at most 1080p pixels');
  ok(sy.upright > .8 && sy.upright > sy.mirrored, 'Syphon right side up'); ok(ft.slow <= 2, 'no slow frames');
  ok(/sending/.test((await panel()).OUTPUT), 'panel shows Syphon sending');
  ok(await tally(), 'LIVE tally on: Syphon has a client');

  /* blackout: fades every output to black and back */
  const before = await lum(wall);
  await menu('Live', 'Blackout'); await page.waitForTimeout(900);
  const dark = await lum(wall), syDark = rowsOf(last.buffer, last.width, last.height).reduce((a, b) => a + b);
  step('blackout', { before, dark, syphon: syDark, panel: (await panel()).OUTPUT });
  ok(!(await tally()), 'no LIVE tally during blackout'); ok(dark < 1 && before > 5, 'wall goes black'); ok(syDark < 50, 'Syphon goes black'); ok(/BLACKOUT/.test((await panel()).OUTPUT), 'panel says blackout');
  await glCheck('blackout');
  await page.click('#lvBlack'); await page.waitForTimeout(900);
  ok(await lum(wall) > 5 && !(await checked('Blackout')), 'blackout off brings the picture back');

  /* scenes: a key recalls one at once (no Link peers now); Save stores the look on screen; a colour never leaves the plate view */
  await page.waitForTimeout(1500); // the Link session has noticed the peer is gone
  // a scene morphs: the faders glide (halfway after 0.8 s), colour and shape dissolve; all of it in place after 1.6 s
  const soft0 = await page.evaluate(() => S.soft);
  await page.keyboard.press('4'); await page.waitForTimeout(800);
  const mid = await page.evaluate(() => S.soft);
  await page.waitForTimeout(1200);
  const s4 = await page.evaluate(() => ({ map: S.map, shape: S.shape, soft: S.soft, on: lvScene4.classList.contains('on'), view }));
  step('key 4', { ...s4, softFrom: soft0, softAt800ms: mid });
  ok(s4.map === 'notte' && s4.shape === 'circle' && s4.soft === 75 && s4.on && s4.view === 'plate', 'key recalls the scene');
  ok(soft0 === 75 || (mid - soft0) * (75 - mid) > 0, 'the faders glide to the scene, no cut');
  await page.click('#mapSeg [data-v=mono]'); await page.click('#lvStore'); await page.click('#lvScene8');
  const st = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('vybraLive.presets')).chladni[7], view, msg: $('msg').textContent }));
  step('saved into 8', { map: st.saved.map, shape: st.saved.shape, view: st.view, msg: st.msg });
  ok(st.saved.map === 'mono' && st.saved.shape === 'circle' && st.view === 'plate' && /preset 8/.test(st.msg), 'Save stores the look into a preset');
  await page.keyboard.press('1'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => S.map === 'originale' && S.shape === 'square'), 'back to scene 1');
  // ⌘2 morphs to Particles, whose own presets take the pads; key 3 is Particles' third preset; ⌘1 brings the plate and its presets back
  const shown = () => page.evaluate(() => [...document.querySelectorAll('.vs-body')].find(p => !p.hidden)?.id);
  await page.keyboard.press('Meta+Digit2'); await page.waitForTimeout(1800);
  await page.keyboard.press('3'); await page.waitForTimeout(1800);
  const v2 = { pane: await shown(), pad: await page.evaluate(() => document.querySelector('#lvPads .on span')?.textContent), shape: await page.evaluate(() => document.querySelector('#v-particles-shape .on')?.dataset.v), lum: await lum(wall) };
  step('⌘2, key 3', v2);
  ok(v2.pane === 'vs-particles' && v2.pad === 'Galaxy' && v2.shape === 'galaxy' && v2.lum > 2, 'a visual with its own presets');
  await page.keyboard.press('Meta+Digit1'); await page.waitForTimeout(1800);
  ok(await shown() === 'vs-chladni' && await page.evaluate(() => document.querySelector('#lvPads .on span')?.textContent === 'Sand'), '⌘1 brings the plate and its presets back');
  await glCheck('scenes');

  /* only what a set needs is on screen */
  const vis = await page.evaluate(() => Object.fromEntries(['rNote', 'rLvl', 'srcSeg', 'title', 'recBtn', 'poster', 'lvBlack', 'lvAuto'].map(id => [id, !!$(id).offsetParent])));
  step('on screen', vis);
  ok(!vis.rNote && vis.rLvl && !vis.srcSeg && !vis.title && !vis.recBtn && !vis.poster && vis.lvBlack && vis.lvAuto, 'no poster, recording or source controls; level, blackout and Auto stay');

  /* MIDI learn: the panel guides each step */
  await menu('Live', 'MIDI learn'); await page.waitForTimeout(200);
  await page.click('#cx'); await page.waitForTimeout(200);
  const learn = (await panel()).MIDI; step('MIDI learn, slider clicked', learn);
  ok(/move a knob.*Complexity/i.test(learn) && await page.evaluate(() => document.body.classList.contains('lv-learn')), 'learn guidance');
  await page.click('#lvLearn'); await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => document.body.classList.contains('lv-learn'))) && !(await checked('MIDI learn')), 'learn off');

  /* an LED processor plugged in mid-set: the wall moves to it, full screen, and comes back when it is unplugged */
  const hot = await app.evaluate(async ({ screen, BrowserWindow }) => {
    const real = screen.getAllDisplays.bind(screen), p = screen.getPrimaryDisplay(), wallNow = () => BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Vybra Stage Wall');
    screen.getAllDisplays = () => [...real(), { ...p, id: 777, label: 'LED processor', internal: false }];
    screen.emit('display-added', {}, {}); await new Promise(r => setTimeout(r, 1500));
    const full = wallNow()?.isSimpleFullScreen();
    screen.getAllDisplays = real; screen.emit('display-removed', {}, {}); await new Promise(r => setTimeout(r, 1500));
    return { movedFullScreen: full, backToPreview: !!wallNow() && !wallNow().isSimpleFullScreen() };
  });
  await glCheck('hotplug');
  step('display plugged in and out', hot); ok(hot.movedFullScreen && hot.backToPreview, 'wall follows the displays');

  const errs = logs.filter(l => !l.startsWith('log') && !/READ-usage buffer|too many errors|Electron Security Warning/.test(l));
  step('page messages', errs.join(' | ') || 'none'); step('WebGL errors', glErrors.join(' | ') || 'none');
  ok(!errs.some(l => /^(ERR|error)/.test(l)), 'no page errors'); ok(!glErrors.length, 'no WebGL errors');

  /* restart (or a crash): the show comes back as it was, listening included */
  await menu('Audio input', { re: 'Fake Audio Input 1' }); await page.waitForTimeout(800);
  await app.close();
  app = await launch(); page = await app.firstWindow();
  await page.waitForFunction(() => window.__vybraLive, null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  const again = { windows: await titles(), source: await page.evaluate(() => S.src), output: (await panel()).OUTPUT, tour: await page.evaluate(() => !document.getElementById('tour').hidden) };
  step('after a restart', again);
  ok(again.windows.includes('Vybra Stage Wall') && /Syphon/.test(again.output) && again.source === 'mic', 'wall, Syphon and listening come back');
  ok(!again.tour, 'the tour does not come back');
  ok(server(), 'Syphon server back');

  /* off air: square plate again, nothing left behind */
  await page.click('#lvSyphon'); await page.click('#lvWall'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => RA) === 1 && !(await titles()).some(t => t === 'Vybra Stage Wall' || t.includes('ON AIR')), 'off air: square plate, no wall');
  ok(!server(), 'Syphon server gone');
  client.dispose(); sdir.dispose();
  await app.close();
  fs.rmSync(data, { recursive: true, force: true });
  console.log('PASS');
  process.kill(process.pid, 'SIGKILL'); // the Link peer aborts a normal exit (see main.js)
})().catch(e => { console.error(e); process.exit(1); });
