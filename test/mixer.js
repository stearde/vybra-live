// A set through a virtual mixer. A two-deck mix at 128 BPM (deck A: bass A-A-F-G, deck B: bass D-D-E-C, a crossfade between them,
// four-on-the-floor kick, hats, sidechain pump, pads) is written as a WAV and played into the app as its audio input, the way an
// interface carries the mixer's booth out; a real Ableton Link peer plays the DJ software. The wall (on a real external display when
// one is connected), a Syphon client and Auto run throughout. Checks: the signal arrives, the figure follows both decks' bass notes,
// the sand jumps, Auto changes the scene after 16 bars, no slow frames.
const { _electron } = require('playwright-core'), ok = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = path.resolve(__dirname, '..'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'vybra-stage-mixer-'));
const step = (name, v) => console.log(name.padEnd(28), typeof v === 'string' ? v : JSON.stringify(v));

/* the mix */
const SR = 48000, BPM = 128, BEAT = 60 / BPM, BAR = 4 * BEAT, BARS = 20, N = Math.round(BARS * BAR * SR);
const DECK_A = [110, 110, 87.31, 98], DECK_B = [73.42, 73.42, 82.41, 65.41]; // A2 A2 F2 G2 | D2 D2 E2 C2
const PADS_A = [220, 261.63, 329.63], PADS_B = [146.83, 174.61, 220];
const BASS_CLASSES = ['A', 'F', 'G', 'D', 'E', 'C'];
function mix() {
  const x = new Float32Array(N); let pa = 0, pb = 0, seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
  let hp = 0, last = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR, bar = Math.floor(t / BAR), inBeat = t % BEAT;
    // the crossfader: deck A alone, then an equal-power fade over bars 8-10, then deck B alone
    const f = Math.min(1, Math.max(0, (t / BAR - 8) / 2)), gA = Math.cos(f * Math.PI / 2), gB = Math.sin(f * Math.PI / 2);
    const pump = Math.sqrt(Math.min(1, inBeat / .14)); // sidechain: the bass ducks under each kick
    const fa = DECK_A[bar % 4], fb = DECK_B[bar % 4];
    pa += fa / SR; pb += fb / SR;
    let bass = 0;
    for (let k = 1; k <= 6; k++) bass += (gA * Math.sin(2 * Math.PI * k * pa) + gB * Math.sin(2 * Math.PI * k * pb)) / k;
    let pad = 0;
    for (const p of PADS_A) pad += gA * Math.sin(2 * Math.PI * p * t);
    for (const p of PADS_B) pad += gB * Math.sin(2 * Math.PI * p * t);
    const kick = Math.sin(2 * Math.PI * (45 * inBeat + 105 * .03 * (1 - Math.exp(-inBeat / .03)))) * Math.exp(-inBeat / .12);
    const hatT = (t + BEAT / 2) % BEAT, n = rnd(); hp = n - last; last = n; // hats on the off-beat, high-passed noise
    const hat = hatT < .03 ? hp * Math.exp(-hatT / .01) : 0;
    x[i] = .45 * bass * pump + .9 * kick + .12 * hat + .05 * pad;
  }
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const buf = Buffer.alloc(44 + N * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) buf.writeInt16LE(Math.round(x[i] / peak * .8 * 32767), 44 + i * 2);
  return buf;
}

(async () => {
  const wav = path.join(data, 'mix.wav'); fs.writeFileSync(wav, mix());
  step('mix', `${BARS} bars at ${BPM} BPM, ${(N / SR).toFixed(1)} s, two decks crossfaded`);
  const exe = process.env.VYBRA_APP || dir + '/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron';
  const app = await _electron.launch({
    args: [...(process.env.VYBRA_APP ? [] : [dir]), '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav,
      '--disable-features=AudioServiceOutOfProcess'], // the sandboxed audio service can't read the file
    executablePath: exe,
    env: { ...process.env, VYBRA_USER_DATA: data, VYBRA_NO_CONFIRM: '1', VYBRA_LANG: 'en' },
  });
  const page = await app.firstWindow();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.waitForFunction(() => window.__vybraTour, null, { timeout: 15000 });
  await page.waitForTimeout(800); await page.keyboard.press('Escape'); // the tour
  const peer = new (require('abletonlink'))(); peer.enable(); peer.startUpdate(20); // the DJ software (its tempo once it has joined)

  // the DJ picks the interface in the Audio input menu
  await page.waitForTimeout(1500);
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find(i => i.label === 'Audio input').submenu.items.find(i => /Fake Audio Input 1/.test(i.label)).click());
  const [wall] = await Promise.all([app.waitForEvent('window'), page.click('#lvWall')]);
  const Sy = require('node-syphon'), sdir = new Sy.SyphonServerDirectory(); sdir.listen();
  await page.click('#lvSyphon');
  let d; for (let i = 0; i < 80 && !(d = sdir.servers.find(s => s.SyphonServerDescriptionNameKey === 'Vybra Stage')); i++) await page.waitForTimeout(100);
  ok(d, 'Syphon server'); const client = new Sy.SyphonOpenGLClient(d); let frames = 0; client.on('data', () => frames++);
  await page.waitForTimeout(2000); peer.bpm = BPM; await page.waitForTimeout(1500); // Link has found the peer and the set's tempo
  await page.click('#lvScene2'); await page.waitForTimeout(600); // Fire; Auto will move on to Electric
  await page.click('#lvAuto');
  const wallOn = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Vybra Stage Wall'); return w && `${w.getBounds().width}×${w.getBounds().height}${w.isSimpleFullScreen() ? ' full screen' : ' preview'}`; });

  // 40 seconds of the set, sampled from inside the page
  frames = 0;
  const run = await page.evaluate(secs => new Promise(r => {
    const s = { notes: [], modes: [], kicks: 0, loud: 0, n: 0, maps: [], ft: [], autoLog: [], slowAt: [] }, t0 = performance.now();
    s.draws = []; const baseDraw = drawGPU; drawGPU = (...a) => { s.draws.push(document.timeline.currentTime); return baseDraw(...a); }; // every frame the wall gets
    let prevKick = 0, prevMap = S.map, last = t0, k = 0, prevNote = note; s.noteAt = []; s.bpms = [];
    const f = now => {
      (s.fts ||= []).push(last); s.ft.push(now - last); if (now - last > 17.5) s.slowAt.push([+((now - t0) / 1000).toFixed(2), +(now - last).toFixed(1)]); last = now;
      if (++k % 6 === 0) { // ~20 samples a second
        s.n++; if (amp > .1) s.loud++;
        const nn = noteName(); if (nn && nn !== '—') s.notes.push(nn);
        s.modes.push(curMode);
      }
      if (kick > .5 && prevKick <= .5) s.kicks++;
      // when the figure's note changes: where in the beat (0 = on it); the tempo heard in the music, alongside Link's
      if (note !== prevNote) { const ck = __stage.clock(); s.noteAt.push(ck ? +(ck.beat(now) % 1).toFixed(2) : -1); prevNote = note; }
      if (k % 60 === 0) s.bpms.push(+__stage.tempo.bpm.toFixed(1));
      if (lvAuto.textContent !== s.autoLog.at(-1)?.[0]) s.autoLog.push([lvAuto.textContent, +((now - t0) / 1000).toFixed(1), document.querySelector('#live > span:nth-child(2) b').textContent]);
      prevKick = kick;
      if (S.map !== prevMap) { s.maps.push([S.map, +((now - t0) / 1000).toFixed(1)]); prevMap = S.map; }
      now - t0 < secs * 1000 ? requestAnimationFrame(f) : r({ ...s, syT: window.__syT, input: document.querySelector('#live > span b').textContent, auto: lvAuto.textContent });
    };
    requestAnimationFrame(f);
  }), 40);
  const syFps = Math.round(frames / 40);

  const pc = n => n.replace(/[0-9-]/g, ''), classes = {};
  for (const n of run.notes) classes[pc(n)] = (classes[pc(n)] || 0) + 1;
  const inBass = run.notes.filter(n => BASS_CLASSES.includes(pc(n))).length / Math.max(1, run.notes.length);
  const modeChanges = run.modes.filter((m, i) => i && m !== run.modes[i - 1]).length;
  const ft = run.ft.slice(10), slow = ft.filter(x => x > 17.5).length;
  step('wall', wallOn);
  step('input', run.input);
  step('signal', `${Math.round(100 * run.loud / run.n)}% of the time above the gate`);
  step('notes heard (pitch class)', classes);
  step('notes from the bass lines', `${Math.round(inBass * 100)}% (bass: ${BASS_CLASSES.join(' ')})`);
  step('figure changes', `${modeChanges} in 40 s, ${new Set(run.modes).size} figures`);
  step('sand jumps', `${run.kicks} (40 s at 128 BPM = ~85 beats)`);
  step('auto', { changes: run.maps, button: run.auto });
  const late = run.noteAt.filter(x => x < 0 || x > .3);
  step('figure on the beat', `${run.noteAt.length} new notes, ${late.length} off the beat ${late.length ? JSON.stringify(late) : ''}`);
  const heard = run.bpms.slice(8); // after the first 8 s
  step('tempo heard', `${JSON.stringify(run.bpms)}`);
  const dg = run.draws.slice(10).map((t, i, d) => i && t - d[i - 1]).slice(1), wallSlow = dg.filter(x => x > 20);
  if (process.env.WALL_HIST) { const h = {}; for (const x of dg) h[Math.round(x)] = (h[Math.round(x)] || 0) + 1; console.log('wall gaps ms', JSON.stringify(h)); const g = {}; for (const x of ft) g[Math.round(x)] = (g[Math.round(x)] || 0) + 1; console.log('refresh gaps ms', JSON.stringify(g)); const D = new Set(run.draws); let lateD = 0, lateS = 0, allD = 0; run.ft.forEach((x, i) => { const d = D.has(run.fts[i]); allD += d; if (x > 12) d ? lateD++ : lateS++; }); console.log('late after a drawing refresh', lateD, 'after a sending one', lateS, 'drawing refreshes', allD, 'of', run.ft.length); }
  step('wall frames', { fps: +(1000 / (dg.reduce((a, b) => a + b) / dg.length)).toFixed(1), max: +Math.max(...dg).toFixed(1), late: wallSlow.length, worst: wallSlow.sort((a, b) => b - a).slice(0, 5).map(x => +x.toFixed(1)) });
  if (run.syT) { const st = k => { const v = run.syT.map(x => x[k]).sort((a, b) => a - b); return [v[v.length >> 1], v[Math.floor(v.length * .95)], v.at(-1)].map(x => +x.toFixed(2)); }; console.log('syphon copy p50/p95/max', st(0), 'ipc send', st(1)); }
  if (run.slowAt.length) step('slow frames at (s, ms)', JSON.stringify(run.slowAt));
  if (process.env.AUTO_LOG) console.log(run.autoLog.map(a => a.join(' @ ')).join('\n'));
  step('frames', { avg: +(ft.reduce((a, b) => a + b) / ft.length).toFixed(1), max: +Math.max(...ft).toFixed(1), slow, syphonFps: syFps });

  ok(/listening/.test(run.input), 'the panel says the mixer is listened to');
  ok(run.loud / run.n > .8, 'the mix arrives');
  ok(BASS_CLASSES.every(c => classes[c]), 'every bass note of both decks is heard');
  ok(inBass > .8, 'the figure follows the bass, not the kick or the hats');
  ok(modeChanges >= 8, 'the figure changes with the bass line');
  ok(run.kicks >= 60, 'the sand jumps with the beat');
  ok(run.maps[0]?.[0] === 'elettrico' && run.maps[0][1] > 29.5 && run.maps[0][1] < 32.5, 'Auto: the next scene after 16 bars (30 s at 128 BPM)');
  ok(slow <= 2 && wallSlow.length <= 2 && syFps >= 50, 'no slow frames, the wall at an even 60 fps, Syphon at frame rate');
  ok(heard.length && heard.every(b => Math.abs(b - BPM) < 1.5), 'the tempo is heard in the music: 128 BPM');
  ok(run.noteAt.length >= 8 && late.length <= 1, 'the figure changes on the beat');
  ok(!errors.length, 'no page errors: ' + errors.join('; '));
  console.log('PASS');

  client.dispose(); peer.stopUpdate(); peer.disable();
  await app.evaluate(({ app }) => app.exit(0)).catch(() => { });
  fs.rmSync(data, { recursive: true, force: true });
  process.kill(process.pid, 'SIGKILL'); // abletonlink's thread would abort a normal exit
})().catch(e => { console.error(e); process.kill(process.pid, 'SIGKILL'); });
