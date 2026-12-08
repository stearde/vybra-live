// Injected into Vybra's page (main world) after it loads: it sees Vybra's globals (S, kick, dirty, drawGPU, renderPlate…).
(() => {
  const L = window.vybraLive;
  if (!L || window.__vybraLive) return;
  window.__vybraLive = true;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const add = (tag, parent, props) => Object.assign(parent.appendChild(document.createElement(tag)), props);
  const app = { link: null, wall: '', syphon: '', look: 'plate', blackout: false, learning: false }; // what the app reports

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
    #live .keys #lvBlack { grid-column: span 2; }
    #live .keys #lvBlack.on { background: #ff3b30; color: #fff; box-shadow: none; }
    .lv-target { outline: 2px solid #ff3b30 !important; outline-offset: 3px; }
    .lv-learn :is(input[type=range], input[type=checkbox], button, .chk) { cursor: crosshair; }` });
  const panel = add('div', document.querySelector('.readout'), { id: 'live' });
  const row = label => add('b', add('span', panel, { textContent: label }), { textContent: '—' });
  const rIn = row('INPUT'), rLink = row('LINK'), rOut = row('OUTPUT'), rMidi = row('MIDI');
  const keys = add('div', panel, { className: 'keys' });
  const key = (id, text, title, cmd) => add('button', keys, { id, textContent: text, title, onclick: () => L.send('cmd', cmd) });
  const kWall = key('lvWall', 'Wall', 'Wall output (⌘E)', 'wall'), kSy = key('lvSyphon', 'Syphon', 'Syphon output for Resolume, MadMapper…', 'syphon');
  const kLook = key('lvLook', 'Poster look', 'Outputs in the poster style instead of the plate', 'look'), kLearn = key('lvLearn', 'MIDI learn', 'Click a control, then move a knob (⌘L)', 'learn');
  const kBlack = key('lvBlack', 'Blackout', 'Fade the outputs to black and back (⌘B)', 'blackout');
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
  let wall = null, look = 'plate', inRec = false;
  const sy = { on: false, clients: false, inflight: 0, sent: 0 };
  // a wall window that has no size yet (just opened) doesn't count: 0/0 would make the plate's proportions NaN
  const outSize = () => wall?.c.width && wall.c.height ? [wall.c.width, wall.c.height] : sy.on ? [1920, 1080] : null;
  const plateLook = ds => ({ st: [S.plate, S.grain], soft: 0, noise: .06, zoom: 1, flow: 0, smear: 0, relief: .3, ds });
  // while on air, Vybra's Plate/Poster switch and its Style sliders choose the outputs' look; the page itself stays on the plate
  const baseView = setView;
  const syncSeg = () => { if (outSize()) for (const b of $('viewSeg').children) b.classList.toggle('on', b.dataset.v === look); };
  setView = v => {
    if (!outSize()) return baseView(v);
    if (!inRec && v !== look) L.send('cmd', v);
    baseView('plate'); syncSeg();
  };
  function openWall() {
    const w = window.open('', 'vybra-wall');
    if (!w) return;
    const d = w.document, c = d.createElement('canvas');
    d.title = 'Vybra Wall';
    d.body.style.cssText = 'margin:0;background:#000;overflow:hidden;cursor:none';
    c.style.cssText = 'display:block;width:100vw;height:100vh';
    d.body.append(c);
    const fit = () => { const W = Math.round(w.innerWidth * w.devicePixelRatio), H = Math.round(w.innerHeight * w.devicePixelRatio); if (W !== c.width || H !== c.height) { c.width = W; c.height = H; dirty = true; } };
    w.addEventListener('resize', fit); fit();
    wall = { w, c, cx: c.getContext('2d', { alpha: false }) };
    baseView('plate'); syncSeg();
  }
  L.on('out', () => (wall && !wall.w.closed) || openWall()); // closing is done by the app; tick() notices
  L.on('look', v => { look = v; dirty = true; syncSeg(); });
  L.on('syphon', d => { sy.on = d.on; sy.clients = d.clients; if (!d.on) sy.inflight = 0; dirty = true; });
  L.on('syphon-ack', () => { sy.inflight = Math.max(0, sy.inflight - 1); });

  // Syphon readback. Copying pixels out of WebGL costs ~4 ms per 8 MB whatever the method (pixel buffers, fences, VideoFrame were
  // all measured), so the GPU first scales the plate to at most ~1080p's pixel count; Resolume/MadMapper scale it back to the wall.
  // Then into one of two pixel buffers, each fenced; the newest one whose fence has passed is sent, so the page never waits on the GPU
  // and Syphon always gets the freshest frame. At most two frames in flight to the app (the send copies the pixels): no queue, no lag
  const MAXPX = 1920 * 1080, pbo = [], fence = [null, null], age = [0, 0];
  let pw = 0, ph = 0, px = null, fbo = null, rb = null, count = 0;
  const drop = i => { gl.deleteSync(fence[i]); fence[i] = null; };
  function readOut(W, H) {
    const k = Math.min(1, Math.sqrt(MAXPX / (W * H))), w = Math.floor(W * k), h = Math.floor(H * k);
    if (w !== pw || h !== ph) {
      for (let i = 0; i < 2; i++) { pbo[i] ||= gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo[i]); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); if (fence[i]) drop(i); }
      rb ||= gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
      fbo ||= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
      px = new Uint8Array(w * h * 4); pw = w; ph = h;
    }
    const now = performance.now();
    if (sy.inflight < 2 && now - sy.sent > 15.5) { // 60 fps is what VJ software runs at: more would only cost the page time
      let best = -1;
      for (let i = 0; i < 2; i++) if (fence[i] && gl.getSyncParameter(fence[i], gl.SYNC_STATUS) === gl.SIGNALED && (best < 0 || age[i] > age[best])) best = i;
      if (best >= 0) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo[best]); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
        for (let i = 0; i < 2; i++) if (fence[i] && age[i] <= age[best]) drop(i); // this frame and anything older are done
        sy.inflight++; sy.sent = now; L.frame(px, w, h);
      }
    }
    // this frame goes into a free buffer, or replaces the oldest one still waiting
    const a = !fence[0] ? 0 : !fence[1] ? 1 : age[0] < age[1] ? 0 : 1;
    if (fence[a]) drop(a);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo[a]);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); fence[a] = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); age[a] = ++count; gl.flush();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); // Vybra's own readPixels write to client memory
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
  L.on('saved', t => window.say(t, /^Not/.test(t))); // Vybra's own message line

  // recording while on air: Vybra's Record button films the outputs' picture (at most 1080p), not a poster that no longer moves
  function outToPv() {
    const [W, H] = outSize(), s = Math.min(1, 1920 / W, 1080 / H), w = Math.round(W * s) & ~1, h = Math.round(H * s) & ~1;
    if (pv.width !== w || pv.height !== h) { pv.width = w; pv.height = h; }
    pv.getContext('2d').drawImage(glc, 0, 0, w, h);
  }
  const baseCompose = composePoster;
  composePoster = (c, k, ds) => c === pv && outSize() ? outToPv() : baseCompose(c, k, ds);
  const baseRec = startRecording;
  startRecording = () => { inRec = true; try { baseRec(); } finally { inRec = false; } };

  const baseRender = renderPlate;
  renderPlate = () => {
    const o = outSize();
    if (!o) return baseRender();
    // the plate takes the output's proportions, so it fills it edge to edge; a round plate fits its height
    const [W, H] = o, ds = W > 1400 ? 2048 : 1024;
    setAspect(W / H);
    drawGPU(W, H, H, look === 'poster' ? posterLook(ds) : plateLook(ds));
    if (fade > .001) blackLayer();
    if (sy.on && sy.clients) readOut(W, H);
    if (wall) wall.cx.drawImage(glc, 0, 0);
    if (recorder) outToPv();
    const s = cv.width, k = s / Math.max(W, H); // the control screen shows the output's picture, letterboxed
    cx2.fillStyle = '#000'; cx2.fillRect(0, 0, s, s);
    cx2.drawImage(glc, (s - W * k) / 2, (s - H * k) / 2, W * k, H * k);
  };

  /* ---- MIDI learn: click a slider, button or switch, then move a knob, fader or pad */
  let maps = {}, learning = false, target = null, midiIn = [], note = '', noteUntil = 0;
  try { maps = JSON.parse(get('vybraLive.midi') || '{}'); } catch { }
  const sel = el => el.id ? '#' + el.id : el.dataset.v && el.parentElement.id ? `#${el.parentElement.id} [data-v="${el.dataset.v}"]` : null;
  const nameOf = el => (el.closest('.row')?.querySelector('.lbl span')?.textContent || el.closest('label')?.textContent ||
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
    else if (S.src !== 'mic') show(rIn, chosen ? `${chosen} · not listening (press Mic)` : 'Choose the mixer: Audio input menu, top bar', 'warn');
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
    show(rMidi, note && now < noteUntil ? note : `${midiIn.length ? midiIn.join(', ') : 'no controller'} · ${n} mapped`, learning ? 'warn' : '');
    on(kWall, app.wall); on(kSy, app.syphon); on(kLook, app.look === 'poster'); on(kLearn, app.learning); on(kBlack, app.blackout);
  }

  /* ---- every frame: outputs, blackout fade, Link beats; the panel a few times a second */
  let lk = null, lastBeat = -1, t0 = performance.now(), fr = 0;
  L.on('link', d => { lk = d; });
  (function tick(t) {
    const dt = Math.min(.1, (t - t0) / 1000 || 0); t0 = t;
    if (wall?.w.closed) { wall = null; dirty = true; }
    if (outSize()) dirty = true; // outputs run at full frame rate: flow, grain and glow keep moving
    else { setAspect(1); if (view === 'plate' && $('viewSeg').children[1].classList.contains('on')) baseView('plate'); } // back to Vybra's own square plate
    if (fade !== fadeTo) fade = fadeTo > fade ? Math.min(fadeTo, fade + dt * 2) : Math.max(fadeTo, fade - dt * 2);
    if (amp > 0) heardAt = t;
    if (lk?.peers) {
      const b = Math.floor(lk.beat + (Date.now() - lk.at) / 60000 * lk.bpm);
      if (lastBeat >= 0 && b > lastBeat) kick = Math.max(kick, b % 4 ? .6 : 1);
      lastBeat = b;
    } else lastBeat = -1;
    if (++fr % 15 === 0) render();
    requestAnimationFrame(tick);
  })(performance.now());
  render();
})();
