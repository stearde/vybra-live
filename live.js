// Injected into Vybra's page (main world) after it loads: it sees Vybra's globals (S, kick, dirty, drawGPU, renderPlate…).
(() => {
  const L = window.vybraLive;
  if (!L || window.__vybraLive) return;
  window.__vybraLive = true;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const add = (tag, parent, props) => Object.assign(parent.appendChild(document.createElement(tag)), props);
  let lk = null; // the Link session's last report: {beat, bpm, peers, at}
  const app = { link: null, wall: '', syphon: '', blackout: false, learning: false }; // what the app reports

  /* ---- LIVE panel, under Vybra's readout: what is on air at a glance. Its buttons are clickable and MIDI-learnable */
  add('style', document.head, { textContent: `
    main { grid-template-columns: 210px minmax(0, 1fr); }
    #live { display: flex; flex-direction: column; gap: 14px; margin-top: 4px; padding-top: 20px; border-top: 1px solid #ffffff14; width: 100%; }
    #live > span { display: flex; flex-direction: column; gap: 4px; }
    #live b { font-size: 13px; line-height: 1.3; }
    #live b.warn { color: #ffb340; } #live b.bad { color: #ff5f57; }
    #live .keys { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    #live .keys button { height: 32px; border-radius: 9px; font-size: 12px; letter-spacing: 0; }
    #live .keys button.on { background: var(--chrome); color: #000; }
    #live .keys #lvLearn { grid-column: span 2; }
    /* only what a set needs. Hidden, not removed: Vybra's engine still writes to these. The scene decides the look (no plate/poster switch);
       no analysis readings but the level, no other sources than the mixer, no poster, no recording */
    #viewSeg, .readout > span:has(#rNote, #rHz, #rMode, #rTim), #recBtn, #poster { display: none; }
    #lvBlack { flex: 1; height: 48px; border-radius: 999px; font-weight: 600; font-size: 15px; }
    #lvBlack.on { background: #ff3b30; color: #fff; box-shadow: none; }
    #lvDeck .lbl button { height: 26px; padding: 0 12px; border-radius: 8px; font-size: 11px; }
    #lvDeck .lbl button.on { background: #fff; color: #000; }
    #lvDeck .lbl div { display: flex; gap: 6px; }
    #lvAuto { min-width: 70px; } /* the count changes; the button doesn't jump */
    #lvPads { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    #lvPads button { height: 60px; padding: 7px 8px; border-radius: 11px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
      color: #fff; font-size: 12px; text-shadow: 0 1px 2px #000; box-shadow: inset 0 0 0 1px #ffffff1f, 0 2px 4px #0000008c; }
    #lvPads i { font-style: normal; font-size: 11px; opacity: .75; }
    #lvPads button.on { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px #fff; }
    #lvPads button.arm { animation: lvArm .25s steps(1) infinite; }
    @keyframes lvArm { 50% { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px #ffffff40; } }
    #lvDeck.storing #lvPads button { outline: 2px dashed #ffffffb0; outline-offset: 2px; }
    #lvDeck .maps button { height: 40px; }
    .lv-target { outline: 2px solid #ff3b30 !important; outline-offset: 3px; }
    .lv-learn :is(input[type=range], input[type=checkbox], button, .chk) { cursor: crosshair; }` });
  document.querySelector('h1').firstChild.textContent = 'Vybra Stage '; // Vybra's own logo stays
  const panel = add('div', document.querySelector('.readout'), { id: 'live' });
  const row = label => add('b', add('span', panel, { textContent: label }), { textContent: '—' });
  const rIn = row('INPUT'), rLink = row('LINK'), rOut = row('OUTPUT'), rMidi = row('MIDI');
  const keys = add('div', panel, { className: 'keys' });
  const key = (id, text, title, cmd) => add('button', keys, { id, textContent: text, title, onclick: () => L.send('cmd', cmd) });
  const kWall = key('lvWall', 'Wall', 'Wall output (⌘E)', 'wall'), kSy = key('lvSyphon', 'Syphon', 'Syphon output for Resolume, MadMapper…', 'syphon');
  const kLearn = key('lvLearn', 'MIDI learn', 'Click a control, then move a knob (⌘L)', 'learn');
  // blackout is the button that must never be hunted for: it takes the main action's place, bottom right
  const kBlack = key('lvBlack', 'Blackout', 'Fade the outputs to black and back (⌘B)', 'blackout');
  document.querySelector('footer .bar').append(kBlack);
  const show = (el, text, cls = '') => { if (el.textContent !== text) el.textContent = text; if (el.className !== cls) el.className = cls; };
  const on = (el, v) => el.classList.toggle('on', !!v);

  /* ---- audio input: the chosen device (the mixer's booth/rec out). Choosing it starts listening; unplugged, it comes back by itself */
  let inputId = get('vybraLive.input') || '', devs = [], track = null, heardAt = 0;
  const md = navigator.mediaDevices, gum = md.getUserMedia.bind(md);
  async function listInputs() {
    devs = (await md.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'default');
    L.send('devices', devs.map(d => ({ deviceId: d.deviceId, label: d.label, selected: d.deviceId === inputId })));
    // the chosen interface is back (or plugged in late): listen to it again
    const live = track && track.readyState === 'live' && track.getSettings().deviceId === inputId;
    if (S.src === 'mic' && inputId && !live && devs.some(d => d.deviceId === inputId)) setSource('mic');
  }
  md.getUserMedia = c => {
    const want = c?.audio && inputId ? { ...c, audio: { ...(c.audio === true ? {} : c.audio), deviceId: { exact: inputId } } } : c;
    // the chosen interface is missing: the default input keeps the plate alive, and the panel says so
    return gum(want).catch(e => e.name === 'OverconstrainedError' ? gum(c) : Promise.reject(e)).then(st => {
      track = st.getAudioTracks()[0]; heardAt = performance.now(); track.onended = render;
      return st;
    });
  };
  md.addEventListener('devicechange', listInputs);
  // input names only show once the microphone is allowed: ask now, so the Audio input menu is ready before the set
  gum({ audio: true }).then(st => st.getTracks().forEach(t => t.stop())).catch(() => { }).finally(listInputs);
  L.on('input', id => { inputId = id; put('vybraLive.input', id); setSource('mic'); });
  // listening is remembered: after a restart the plate listens again
  const baseSource = setSource;
  setSource = v => { put('vybraLive.listen', v === 'mic' ? '1' : ''); return baseSource(v); };
  if (get('vybraLive.listen')) setSource('mic');

  /* ---- outputs: the LED wall (a window on the external display) and Syphon (Resolume, MadMapper…).
     The plate is drawn once per frame at the wall's size (1920×1080 for Syphon alone) and goes to both */
  let wall = null;
  const sy = { on: false, clients: false, sent: 0 };
  // a wall window that has no size yet (just opened) doesn't count: 0/0 would make the plate's proportions NaN
  const outSize = () => wall?.c.width && wall.c.height ? [wall.c.width, wall.c.height] : sy.on ? [1920, 1080] : null;
  // the screen is always the plate, drawn the way the outputs show it (the scene's colour and style); Vybra's poster view never opens
  const baseView = setView;
  setView = () => baseView('plate');
  function openWall() {
    const w = window.open('', 'vybra-wall');
    if (!w) return;
    const d = w.document, c = d.createElement('canvas');
    d.title = 'Vybra Stage Wall';
    d.body.style.cssText = 'margin:0;background:#000;overflow:hidden;cursor:none';
    c.style.cssText = 'display:block;width:100vw;height:100vh';
    d.body.append(c);
    const fit = () => { const W = Math.round(w.innerWidth * w.devicePixelRatio), H = Math.round(w.innerHeight * w.devicePixelRatio); if (W !== c.width || H !== c.height) { c.width = W; c.height = H; dirty = true; } };
    w.addEventListener('resize', fit); fit();
    wall = { w, c, cx: c.getContext('2d', { alpha: false }) };
  }
  L.on('out', () => (wall && !wall.w.closed) || openWall()); // closing is done by the app; tick() notices
  L.on('syphon', d => { sy.on = d.on; sy.clients = d.clients; dirty = true; });

  // Syphon. Reading 8 MB back out of WebGL blocks whoever does it ~10 ms, and handing it to the app ~3 ms more: on the page's own
  // thread that cost a 120 Hz refresh every other frame. So the page only snapshots the plate (createImageBitmap: a GPU copy, it
  // doesn't wait) and a worker reads it back, scales it to at most ~1080p's pixel count (Resolume/MadMapper scale it back to the wall)
  // and posts it to the app through a message port. Two readers take turns (one needs more than a 60 fps frame), each one frame at a
  // time, at most 60 a second: no queue, no lag
  const MAXPX = 1920 * 1080, READER = `let port, c, cx;
onmessage = ({ data: d }) => {
  if (d.port) { port = d.port; return; }
  if (!c || c.width !== d.w || c.height !== d.h) { c = new OffscreenCanvas(d.w, d.h); cx = c.getContext('2d', { alpha: false, willReadFrequently: true }); }
  cx.drawImage(d.b, 0, 0, d.w, d.h); d.b.close();
  const px = cx.getImageData(0, 0, d.w, d.h).data;
  port.postMessage({ px, w: d.w, h: d.h, n: d.n }); postMessage(0); // copied, not transferred: a transferred buffer reaches the app as null
};`;
  let readers = null, pw = 0, ph = 0, seq = 0;
  function syphonOut(W, H) {
    const now = performance.now();
    if (!(sy.on && sy.clients) || now - sy.sent < 15.5) return;
    readers ||= [0, 1].map(() => {
      const r = { w: new Worker(URL.createObjectURL(new Blob([READER], { type: 'text/javascript' }))), busy: false }, ch = new MessageChannel();
      window.postMessage('vybra-syphon-port', '*', [ch.port2]); // the preload hands it to the app
      r.w.postMessage({ port: ch.port1 }, [ch.port1]);
      r.w.onmessage = () => { r.busy = false; };
      return r;
    });
    const r = readers.find(r => !r.busy);
    if (!r) return;
    const k = Math.min(1, Math.sqrt(MAXPX / (W * H)));
    pw = Math.floor(W * k); ph = Math.floor(H * k); r.busy = true; sy.sent = now;
    const w = pw, h = ph, n = ++seq;
    createImageBitmap(glc).then(b => r.w.postMessage({ b, w, h, n }, [b]), () => { r.busy = false; });
  }

  // blackout: a black layer over the plate, faded in and out over half a second; it reaches the wall, Syphon and the control screen
  let fade = 0, fadeTo = 0, P_BLACK = null;
  function blackLayer() {
    P_BLACK ||= prog(FULL_VS, '#version 300 es\nprecision mediump float; uniform float uA; out vec4 o; void main() { o = vec4(0., 0., 0., uA); }');
    gl.useProgram(P_BLACK.p); gl.uniform1f(P_BLACK.u.uA, fade);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); // colour only: Syphon keeps the alpha
    gl.bindVertexArray(noVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  }
  L.on('blackout', v => { fadeTo = v ? 1 : 0; });


  // the refresh's own clock, the same for every callback in it: timing the cap after a variable amount of work let a draw
  // slip one refresh early, then skip two (the wall at 52 fps in uneven steps)
  let drawnAt = 0, fastScreen = false;
  const frameT = () => document.timeline.currentTime ?? performance.now(), draws = t => t - drawnAt >= 12;
  // on a 120 Hz screen while on air the vibration field (~3 ms with music) is rebuilt only in the refreshes that draw, right before
  // the drawing: one rebuild per picture, none wasted
  const baseBuild = buildField;
  buildField = () => { if (!(fastScreen && outSize() && !draws(frameT()))) baseBuild(); };
  renderPlate = () => {
    // on air, at most 60 pictures a second: LED walls and VJ software run at 60, and on a 120 Hz Mac screen drawing every
    // refresh would double the GPU's work and leave the Syphon copy no room. Off air the screen gets its full rate
    const now = frameT();
    if (outSize() && !draws(now)) return;
    drawnAt = now;
    // the plate takes the output's proportions, so it fills it edge to edge; a round plate fits its height. Off air: a square
    const [W, H] = outSize() || [cv.width, cv.width], ds = W > 1400 ? 2048 : 1024;
    setAspect(W / H);
    drawGPU(W, H, H, posterLook(ds));
    if (fade > .001) blackLayer();
    syphonOut(W, H);
    if (wall) wall.cx.drawImage(glc, 0, 0);
    const s = cv.width, k = s / Math.max(W, H); // the control screen shows the output's picture, letterboxed
    cx2.fillStyle = '#000'; cx2.fillRect(0, 0, s, s);
    cx2.drawImage(glc, (s - W * k) / 2, (s - H * k) / 2, W * k, H * k);
  };


  /* ---- the deck: what a DJ touches during a set. Scenes on top, then colour and the few faders that matter live;
     the rest of Vybra's controls stay below, folded. Moved, not copied: Vybra's own handlers and MIDI learn keep working */
  const sc = (map, soft, noise, zoom, flow, smear, cx, shape = 'square', mat = 'sabbia') =>
    ({ name: map === 'originale' ? MAT[mat].name : MAPS[map].name, shape, mat, plate: MAT[mat].plate, grain: MAT[mat].grain, map, cx, soft, noise, zoom, flow, smear });
  const SLIDERS = ['cx', 'soft', 'noise', 'zoom', 'flow', 'smear'];
  let scenes = [sc('originale', 0, 6, 100, 0, 0, 45), sc('fuoco', 70, 40, 180, 60, 0, 45), sc('elettrico', 85, 35, 160, 70, 10, 60), sc('notte', 75, 40, 170, 50, 0, 40, 'circle'),
    sc('ambra', 95, 30, 130, 85, 0, 55, 'circle'), sc('static', 60, 45, 220, 30, 70, 70), sc('oranje', 80, 40, 150, 60, 20, 50, 'circle'), sc('mono', 55, 50, 200, 30, 0, 80)];
  try { const saved = JSON.parse(get('vybraLive.scenes') || '[]'); saved.forEach((s, i) => { if (s && i < 8) scenes[i] = s; }); } catch { }
  let scene = +(get('vybraLive.scene') ?? -1), armed = -1, storing = false;
  // Auto: the next scene every 16 bars (a phrase in dance music), on the downbeat when Link gives the beat, else every 30 s
  const PHRASE = 16, AUTO_MS = 30000;
  let auto = get('vybraLive.auto') === '1', autoFrom = -1, autoAt = performance.now(), autoLeft = PHRASE; // autoFrom: the Link beat the phrase began on

  const aside = document.querySelector('aside'), cards = [...aside.querySelectorAll('details.card')];
  const deck = document.createElement('details');
  deck.className = 'card'; deck.id = 'lvDeck'; deck.open = true;
  deck.innerHTML = `<summary>Live</summary><div class="body"><div class="row"><div class="lbl"><span>Scenes · keys 1–8</span>
    <div><button id="lvAuto" title="Next scene every 16 bars, on the downbeat (with Link; without it, every 30 seconds). Picking a scene restarts the count">Auto</button>
    <button id="lvStore" title="Save the look on screen into a scene: press Save, then the scene (or Shift-click a scene)">Save</button></div></div>
    <div id="lvPads"></div></div></div>`;
  aside.prepend(deck);
  const body = deck.lastChild, padsEl = $('lvPads');
  body.append($('mapSeg').closest('.row'), ...['sens', 'cx', 'soft', 'flow', 'zoom'].map(k => $(k).closest('.row')), $('freeze').closest('label'));
  cards.forEach(c => c.open = false); // everything else is one click away, out of the way
  cards[0].style.display = cards[4].style.display = 'none'; // Source (the mixer comes from the Audio input menu) and Poster
  $('hint').textContent = 'Choose the mixer in the Audio input menu';
  // a file dropped on the plate would switch the source away from the mixer mid-set (and must not open in the window either)
  for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); }, true);
  cards[3].querySelector('summary').textContent = 'Style';
  cards[3].querySelector('.desc').textContent = 'Fine tuning of the look on the outputs.';

  padsEl.innerHTML = scenes.map((_, i) => `<button id="lvScene${i + 1}" aria-label="Scene ${i + 1}"><i>${i + 1}</i><span></span></button>`).join('');
  const pads = [...padsEl.children];
  function paint() {
    pads.forEach((b, i) => {
      const s = scenes[i];
      b.style.background = `linear-gradient(180deg, transparent 40%, #000a), linear-gradient(90deg, ${(MAPS[s.map]?.c || [s.plate, s.grain]).join(', ')})`;
      b.lastChild.textContent = s.name; b.title = `${s.name}: key ${i + 1}. Shift-click saves the look on screen here`;
      b.classList.toggle('on', i === scene); b.classList.toggle('arm', i === armed);
    });
    deck.classList.toggle('storing', storing); $('lvStore').classList.toggle('on', storing);
  }
  const fire = el => el.dispatchEvent(new Event('input', { bubbles: true }));
  const pick = (id, v) => $(id).querySelector(`[data-v="${v}"]`)?.click();
  function recall(i) {
    const s = scenes[i]; armed = -1; scene = i; put('vybraLive.scene', i);
    if (s.shape !== S.shape) pick('shapeSeg', s.shape);
    if (s.mat !== S.mat) pick('matSeg', s.mat);
    for (const [k, id] of [['plate', 'cPlate'], ['grain', 'cGrain']]) if (s[k] !== S[k]) { $(id).value = s[k]; fire($(id)); }
    if (s.map !== S.map) pick('mapSeg', s.map);
    for (const k of SLIDERS) if (s[k] !== S[k]) { $(k).value = s[k]; fire($(k)); }
    paint();
  }
  function go(i, store) {
    if (store) {
      scenes[i] = { name: S.map === 'originale' ? MAT[S.mat].name : MAPS[S.map].name, shape: S.shape, mat: S.mat, plate: S.plate, grain: S.grain, map: S.map, ...Object.fromEntries(SLIDERS.map(k => [k, S[k]])) };
      put('vybraLive.scenes', JSON.stringify(scenes)); storing = false; scene = i; paint(); say(`Saved into scene ${i + 1}.`); return;
    }
    autoFrom = -1; autoAt = performance.now(); // a scene picked by hand starts a new phrase
    if (lk?.peers) { armed = i; paint(); } else recall(i); // with Link the change lands on the next beat, like a cue
  }
  padsEl.onclick = e => { const b = e.target.closest('button'); if (b) go(pads.indexOf(b), storing || e.shiftKey); };
  const nextScene = () => recall((scene + 1) % scenes.length);
  $('lvAuto').onclick = () => { auto = !auto; put('vybraLive.auto', auto ? '1' : ''); autoFrom = -1; autoAt = performance.now(); autoLeft = PHRASE; render(); };
  $('lvStore').onclick = () => { storing = !storing; paint(); say(storing ? 'Now tap the scene to save the look on screen into.' : ''); };
  document.addEventListener('keydown', e => {
    const n = /^Digit([1-8])$/.exec(e.code);
    if (!n || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
    e.preventDefault(); go(n[1] - 1, storing || e.shiftKey);
  });
  paint();

  /* ---- MIDI learn: click a slider, button or switch, then move a knob, fader or pad */
  let maps = {}, learning = false, target = null, midiIn = [], note = '', noteUntil = 0;
  try { maps = JSON.parse(get('vybraLive.midi') || '{}'); } catch { }
  const sel = el => el.id ? '#' + el.id : el.dataset.v && el.parentElement.id ? `#${el.parentElement.id} [data-v="${el.dataset.v}"]` : null;
  const nameOf = el => (el.getAttribute('aria-label') || el.closest('.row')?.querySelector('.lbl span')?.textContent || el.closest('label')?.textContent ||
    [el.parentElement.getAttribute('aria-label'), el.textContent].filter(Boolean).join(' ')).trim();
  const hint = (t, ms = 4000) => { note = t; noteUntil = performance.now() + ms; render(); };
  const mark = el => { target?.classList.remove('lv-target'); target = el; el?.classList.add('lv-target'); };
  document.addEventListener('pointerdown', e => {
    if (!learning) return;
    const el = e.target.closest('input[type=range], button') || e.target.closest('label')?.querySelector('input[type=checkbox]');
    if (el && sel(el)) { mark(el); hint('Now move a knob, fader or pad for ' + nameOf(el), 6e4); }
  }, true);
  L.on('learn', v => {
    if (v === 'clear') { maps = {}; put('vybraLive.midi', '{}'); hint('MIDI mappings forgotten'); return; }
    learning = v; document.body.classList.toggle('lv-learn', v); if (!v) { mark(null); hint(''); } else hint('Click a control in Vybra', 6e4);
  });
  const last = {};
  function onMidi({ data: [st, n, v] }) {
    const t = st & 0xF0;
    if (t !== 0xB0 && t !== 0x90) return;
    const key = (t === 0xB0 ? 'cc:' : 'note:') + (st & 15) + ':' + n;
    if (learning && target) {
      maps[key] = sel(target); put('vybraLive.midi', JSON.stringify(maps));
      hint(`${t === 0xB0 ? 'CC' : 'Note'} ${n} (ch ${(st & 15) + 1}) → ${nameOf(target)}. Click the next control, or ⌘L to finish`, 8000); mark(null); return;
    }
    const el = maps[key] && document.querySelector(maps[key]);
    const was = last[key]; last[key] = v;
    if (!el) return;
    if (el.type === 'range') { el.value = +el.min + v / 127 * (el.max - el.min); el.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (t === 0x90 ? v > 0 : v >= 64 && !(was >= 64)) el.click(); // buttons and switches: on press only
  }
  // CoreMIDI sometimes fails to start right after launch: try again for a while rather than lose MIDI for the whole night
  (function midi(n) {
    navigator.requestMIDIAccess?.().then(m => {
      const hook = () => { midiIn = []; m.inputs.forEach(i => { i.onmidimessage = onMidi; midiIn.push(i.name); }); render(); };
      hook(); m.onstatechange = hook;
    }).catch(e => n < 10 ? setTimeout(midi, 2000, n + 1) : console.warn('MIDI unavailable:', e.message));
  })(0);

  /* ---- the panel's text: only written when it changes */
  L.on('status', s => { Object.assign(app, s); render(); });
  function render() {
    const now = performance.now(), chosen = devs.find(d => d.deviceId === inputId)?.label;
    if (S.src && S.src !== 'mic') show(rIn, `${{ file: 'Track', tone: 'Test tone', yt: 'YouTube' }[S.src]}: not the mixer`, 'warn');
    else if (S.src !== 'mic') show(rIn, chosen ? `${chosen} · not listening: pick it again in Audio input` : 'Choose the mixer: Audio input menu, top bar', 'warn');
    else if (!track || track.readyState !== 'live') show(rIn, `${chosen || 'Input'} lost: plug it back in`, 'bad');
    else if (inputId && track.getSettings().deviceId !== inputId) show(rIn, `${track.label} (${chosen || 'chosen input'} not found)`, 'warn');
    else if (now - heardAt > 4000) show(rIn, `${track.label} · no signal: check the booth/rec out`, 'warn');
    else show(rIn, `${track.label} · listening`);
    const lk = app.link;
    show(rLink, !lk ? 'unavailable' : !lk.on ? 'off' : lk.peers ? `${lk.bpm.toFixed(1)} BPM · ${lk.peers} peer${lk.peers > 1 ? 's' : ''}` : 'on · no peers on this network');
    const o = [app.wall && 'Wall: ' + app.wall, app.syphon && `Syphon ${pw && sy.clients ? pw + '×' + ph + ' ' : ''}· ${app.syphon}`].filter(Boolean);
    show(rOut, app.blackout ? 'BLACKOUT' : o.length ? o.join('\n') : 'off: press Wall or Syphon', app.blackout ? 'bad' : o.length ? '' : 'warn');
    rOut.style.whiteSpace = 'pre-line';
    const n = Object.keys(maps).length;
    show($('lvAuto'), auto ? `Auto · ${autoLeft}` : 'Auto', auto ? 'on' : '');
    show(rMidi, note && now < noteUntil ? note : `${midiIn.length ? midiIn.join(', ') : 'no controller'} · ${n} mapped`, learning ? 'warn' : '');
    on(kWall, app.wall); on(kSy, app.syphon); on(kLearn, app.learning); on(kBlack, app.blackout);
  }

  /* ---- every frame: outputs, blackout fade, Link beats; the panel a few times a second */
  let lastBeat = -1, t0 = performance.now(), fr = 0, rate = 1 / 60;
  L.on('link', d => { lk = d; });
  (function tick(t) {
    const dt = Math.min(.1, (t - t0) / 1000 || 0); t0 = t;
    if (wall?.w.closed) { wall = null; dirty = true; }
    dirty = true; // full frame rate: flow, grain and glow keep moving
    rate += ((dt || rate) - rate) * .05; fastScreen = rate < .012;
    if (fade !== fadeTo) fade = fadeTo > fade ? Math.min(fadeTo, fade + dt * 2) : Math.max(fadeTo, fade - dt * 2);
    if (amp > 0) heardAt = t;
    if (lk?.peers) {
      const b = Math.floor(lk.beat + (Date.now() - lk.at) / 60000 * lk.bpm);
      if (lastBeat >= 0 && b > lastBeat) {
        kick = Math.max(kick, b % 4 ? .6 : 1);
        if (auto && b % 4 === 0) { // phrases start and end on a downbeat
          if (autoFrom < 0) autoFrom = b;
          else if (b - autoFrom >= PHRASE * 4) { autoFrom = b; armed = -1; nextScene(); }
        }
        if (armed >= 0) recall(armed);
        autoLeft = autoFrom < 0 ? PHRASE : PHRASE - Math.floor((b - autoFrom) / 4);
      }
      lastBeat = b; autoAt = t; // if Link drops out, the 30 s count starts from there
    } else {
      lastBeat = -1; autoFrom = -1; if (armed >= 0) recall(armed);
      if (auto) { if (t - autoAt >= AUTO_MS) { autoAt = t; nextScene(); } autoLeft = Math.ceil((AUTO_MS - (t - autoAt)) / 1000) + 's'; }
    }
    if (++fr % 15 === 0) render();
    requestAnimationFrame(tick);
  })(performance.now());
  render();
})();
