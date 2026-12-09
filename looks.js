// Injected after live.js: the visuals other than Vybra's Chladni plate, and the FX that work on any of them.
// Each one draws into Vybra's own WebGL canvas (glc) at the output's size, so the wall, Syphon and the control screen get it
// exactly as they get the plate. visuals.js builds their controls and switches between them.
(() => {
  const ST = window.__stage;
  if (!ST || window.__vybraLooks) return;
  window.__vybraLooks = true;

  /* ---- shared: GLSL noise and hash, palettes, the music as numbers */
  const NOISE = `
vec3 sn_m(vec3 x) { return x - floor(x * (1. / 289.)) * 289.; } vec4 sn_m(vec4 x) { return x - floor(x * (1. / 289.)) * 289.; }
vec4 sn_p(vec4 x) { return sn_m(((x * 34.) + 1.) * x); }
float snoise(vec3 v) {
  const vec2 C = vec2(1. / 6., 1. / 3.); const vec4 D = vec4(0., .5, 1., 2.);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx), g = step(x0.yzx, x0.xyz), l = 1. - g, i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy; i = sn_m(i);
  vec4 p = sn_p(sn_p(sn_p(i.z + vec4(0., i1.z, i2.z, 1.)) + i.y + vec4(0., i1.y, i2.y, 1.)) + i.x + vec4(0., i1.x, i2.x, 1.));
  vec3 ns = .142857142857 * D.wyz - D.xzx; vec4 j = p - 49. * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7. * x_);
  vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1. - abs(x) - abs(y), b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2. + 1., s1 = floor(b1) * 2. + 1., sh = -step(h, vec4(0.)), a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
  vec4 nm = 1.79284291400159 - .85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)); p0 *= nm.x; p1 *= nm.y; p2 *= nm.z; p3 *= nm.w;
  vec4 m = max(.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.); m = m * m;
  return 42. * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}`;
  const HASH = `uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uint v) { return float(pcg(v)) / 4294967295.; }`;
  const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';

  // every program is listed here and compiled once, ahead of time (ST.warm): a shader compiled while on air stalls the frame it is first used in
  const SH = {}, PR = {};
  const use = n => PR[n] ||= prog(...SH[n]);
  ST.warm = () => Object.keys(SH).filter(n => !PR[n]);
  ST.warmOne = n => { try { use(n); } catch (e) { console.error('shader', n, e.message); } };

  // palettes: Vybra's colour maps plus a few for light on black
  const PALS = Object.assign(Object.fromEntries(Object.entries(MAPS).filter(([k]) => k !== 'originale').map(([k, v]) => [k, { name: v.name, c: v.c }])), {
    nebula: { name: 'Nebula', c: ['#000000', '#0b1f7a', '#2f6bff', '#c98a5a', '#ffe2c4'] },
    ice: { name: 'Ice', c: ['#000000', '#0a2a3a', '#7fd6ff', '#ffffff'] },
    acid: { name: 'Acid', c: ['#000000', '#1a3300', '#b6ff00', '#f4ffd0'] },
    rose: { name: 'Rose', c: ['#000000', '#3a0a2a', '#ff4fa3', '#ffd9ec'] },
    aurora: { name: 'Aurora', c: ['#000000', '#002b2b', '#00d39a', '#6a5cff', '#f2e9ff'] },
    lava: { name: 'Lava', c: ['#000000', '#3d0000', '#ff1e00', '#ffb000', '#fffbe0'] },
  });
  const palTex = {};
  function pal(k) { // a 256×1 texture of the palette
    if (palTex[k]) return palTex[k];
    const t = texture(256, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, mapLUT((PALS[k] || PALS.mono).c));
    return palTex[k] = t;
  }
  const lut = {}, lutOf = k => lut[k] ||= mapLUT((PALS[k] || PALS.mono).c);
  const rgbAt = (L, x) => { const i = Math.round(Math.min(1, Math.max(0, x)) * 255) * 4; return [L[i] / 255, L[i + 1] / 255, L[i + 2] / 255]; };
  const palRGB = (k, x) => rgbAt(lutOf(k), x);

  /* ---- what morphs instead of switching: a palette glides colour by colour, a shape flows into the next. ST.morphSet(v, k, val)
     stands for v[k] = val; mixOf(v, k) is { from, e } (e eased from 0 to 1) while it lasts, then null. It lasts as long as a
     glide: a bar when there is a beat, else 1.6 s */
  const MX = new WeakMap(), ease5 = x => x * x * x * (x * (x * 6 - 15) + 10);
  function mixOf(v, k) {
    const m = MX.get(v)?.[k];
    if (!m) return null;
    const x = (performance.now() - m.t0) / m.ms;
    if (x >= 1) { delete MX.get(v)[k]; return null; }
    m.e = ease5(Math.max(0, x)); return m;
  }
  ST.morphSet = (v, k, val) => {
    if (v[k] === val) return;
    let m = MX.get(v); if (!m) MX.set(v, m = {});
    const lutNow = k === 'pal' ? Uint8Array.from(palLUT(v)) : null; // a palette caught halfway starts from what is on screen
    m[k] = { from: v[k], t0: performance.now(), ms: Math.max(900, ST.glideMs?.() || 1600), lut: lutNow };
    v[k] = val;
  };
  // a setting that morphs rather than cuts: palettes (not the source's own colours), and the shapes a look says it can flow between
  ST.morphs = (c, k, kind, a, b) => a !== b && (kind === 'pal' ? a !== 'source' && b !== 'source' : !!looks[c]?.morph?.(k, a, b));
  // the palette a look draws with this frame: its own, or the glide between two, mixed on the CPU (1 KB) and uploaded once a frame
  const PMX = new WeakMap();
  function palLUT(v) {
    const m = mixOf(v, 'pal');
    if (!m) return lutOf(v.pal);
    let s = PMX.get(v); if (!s) PMX.set(v, s = { buf: new Uint8Array(1024), tex: null, at: -1, up: false });
    if (s.at !== au.t) {
      const A = m.lut || lutOf(m.from), B = lutOf(v.pal), e = m.e;
      for (let i = 0; i < 1024; i++) s.buf[i] = A[i] + (B[i] - A[i]) * e;
      s.at = au.t; s.up = true;
    }
    return s.buf;
  }
  function palOf(v) {
    const L = palLUT(v), s = PMX.get(v);
    if (!s || L !== s.buf) return pal(v.pal);
    s.tex ||= texture(256, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    if (s.up) { gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, L); s.up = false; }
    return s.tex;
  }
  const palRGBv = (v, x) => rgbAt(palLUT(v), x);

  /* ---- as little delay as the sound allows. Vybra reads the notes from the last 85 ms of sound (pitch needs that much); the drums
     are read here from the last 10 ms instead, in three bands, each against its own recent average: below 150 Hz the kick (and the
     bass's level), around 1.8 kHz the snare and the clap, above 7 kHz the hats. Measured on a click track: a frame (~16 ms) ahead of
     Vybra's own beats. The kick makes the plate's sand jump; the snare nudges it */
  const BANDS = [['lowpass', 150, 0, 120], ['bandpass', 1800, .8, 120], ['highpass', 7000, 0, 60]]; // type, Hz, Q, ms between two hits
  const fast = ST.fast = { a: null, buf: new Float32Array(1024), avg: [1e-4, 1e-4, 1e-4], pk: [1e-5, 1e-5, 1e-5], env: [0, 0, 0], at: [0, 0, 0], hits: 0, hit: [0, 0, 0] };
  function tap() {
    if (fast.a || typeof analyser === 'undefined' || !analyser || !ac) return false;
    fast.a = BANDS.map(([type, f, q]) => {
      const b = ac.createBiquadFilter(), a = ac.createAnalyser(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; a.fftSize = 1024; a.smoothingTimeConstant = 0;
      analyser.connect(b); b.connect(a); return a; // Vybra's analyser passes the sound on unchanged
    });
    ears();
    return true;
  }
  /* ---- the instruments: YAMNet in a worker (ears/worker.js) hears which ones play, once a second. An AudioWorklet hands it the
     sound directly, through a port: the page's thread never touches it. au.inst holds each group, 0–1, smoothed over about a second */
  const inst = { voice: 0, synth: 0, keys: 0, guitar: 0, strings: 0, brass: 0, drums: 0, bass: 0, music: 0, ready: '', ms: 0 };
  async function ears() {
    if (inst.started || !ac.audioWorklet) return;
    inst.started = true;
    try {
      const src = `registerProcessor('vybra-ears', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.port.onmessage = e => { this.out = e.data.port; }; }
  process(ins) {
    const c = ins[0], l = c && c[0];
    if (!l || !this.out) return true;
    const r = c[1] || l;
    for (let i = 0; i < l.length; i++) this.b[this.n + i] = (l[i] + r[i]) * .5;
    this.n += l.length;
    if (this.n >= 2048) { this.out.postMessage(this.b.slice(0, this.n)); this.n = 0; }
    return true;
  }
});`;
      await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      const node = new AudioWorkletNode(ac, 'vybra-ears', { numberOfInputs: 1, numberOfOutputs: 0 });
      const w = new Worker('/__ears/worker.js'), ch = new MessageChannel();
      node.port.postMessage({ port: ch.port1 }, [ch.port1]); w.postMessage({ port: ch.port2, sr: ac.sampleRate }, [ch.port2]);
      w.onmessage = ({ data }) => {
        if (data.g) { for (const k in data.g) inst[k] += (data.g[k] - inst[k]) * .6; }
        else if (data.ready) inst.ready = data.ready;
        else if (data.error) console.warn('Instruments not heard:', data.error);
      };
      analyser.connect(node);
    } catch (e) { console.warn('Instruments not heard:', e.message); }
  }
  function onset(now) {
    if (!fast.a && !tap()) return 0;
    const d = fast.buf, n = Math.min(1024, Math.round(ac.sampleRate * .01));
    let hit = 0;
    for (let j = 0; j < 3; j++) {
      fast.a[j].getFloatTimeDomainData(d);
      let s = 0, all = 0;
      for (let i = 0; i < 1024; i++) { const x = d[i] * d[i]; all += x; if (i >= 1024 - n) s += x; }
      const e = Math.sqrt(s / n), a = fast.avg[j];
      fast.pk[j] = Math.max(e, fast.pk[j] * .996, 1e-5);
      fast.env[j] = Math.min(1, Math.sqrt(all / 1024) / fast.pk[j] * 1.25); // ~21 ms: a 50 Hz kick's ripple doesn't flicker it
      const rise = (e - a * 1.5) / fast.pk[j];
      if (!j) tempoFeed(now, Math.max(0, rise));
      fast.hit[j] = 0;
      if (rise > .15 && now - fast.at[j] > BANDS[j][3]) { // one hit per band per window: a kick's tail doesn't fire again
        fast.at[j] = now; fast.hit[j] = Math.min(1, .35 + rise * 1.6);
        if (!j) { hit = Math.max(hit, fast.hit[0]); fast.hits++; } else if (j === 1) hit = Math.max(hit, .4);
      }
      fast.avg[j] += (e - a) * .06;
    }
    return hit;
  }

  /* ---- the tempo, heard in the music when there is no Link: the kick band's onsets over the last 8 s, autocorrelated. The beat then
     runs on by itself (through a breakdown too) and is pulled, gently, onto the kicks it hears */
  const tempo = ST.tempo = { bpm: 0, conf: 0, P: 0, t0: 0, n0: 0, odd: 0, mult: 1, held: 0, taps: [], locked: () => tempo.conf > .12 && tempo.bpm > 0, beat: now => tempo.n0 + (now - tempo.t0) / tempo.P };
  // the DJ's hand on the tempo heard: ×2 and ÷2 (the tracker keeps the factor), and tapping (four taps or more; it holds for 30 s
  // against the tracker, which then only fine-tunes it). The count of beats goes on without a jump
  const setP = (P, at) => { tempo.n0 = tempo.P ? tempo.beat(at) : 0; tempo.t0 = at; tempo.P = P; tempo.bpm = 60000 / P; tempo.odd = 0; };
  tempo.scale = k => {
    if (!tempo.P) return;
    const m = tempo.mult * k;
    if (m < .25 || m > 4 || 60000 / (tempo.P / k) > 250 || 60000 / (tempo.P / k) < 40) return;
    tempo.mult = m; setP(tempo.P / k, performance.now());
  };
  tempo.tap = now => {
    const T = tempo.taps;
    if (T.length && now - T[T.length - 1] > 2000) T.length = 0;
    T.push(now); if (T.length > 8) T.shift();
    if (T.length < 4) return T.length;
    const d = T.slice(1).map((x, i) => x - T[i]).sort((a, b) => a - b), P = d[d.length >> 1];
    if (tempo.raw) tempo.mult = 2 ** Math.round(Math.log2(tempo.raw / P)); // the tracker's octave, brought to the tapped one
    setP(P, now); tempo.n0 = Math.round(tempo.n0); tempo.conf = Math.max(tempo.conf, .5); tempo.held = now + 30000;
    return T.length;
  };
  const TN = 800, ons = new Float32Array(TN), tx = new Float32Array(TN), tr = new Float32Array(200); // 10 ms bins
  let tBin = -1, tHold = 0, tNext = 0, tFill = 0; // tFill: how many bins hold music since the last reset
  function tempoFeed(now, v) {
    const b = Math.floor(now / 10);
    if (tBin < 0 || b - tBin > TN) { ons.fill(0); tBin = b - 1; tFill = 0; }
    while (tBin < b) { ons[++tBin % TN] = tHold * .5; tFill++; } // the bins between two frames
    ons[b % TN] = Math.max(ons[b % TN], v); tHold = v;
    if (now >= tNext && tFill >= 400) { tNext = now + 500; tempoEstimate(now); } // 4 s of music before a first tempo
  }
  function tempoEstimate(now) {
    let m = 0;
    for (let i = 0; i < TN; i++) { tx[i] = ons[(tBin + 1 + i) % TN]; m += tx[i]; }
    m /= TN; let v0 = 0;
    for (let i = 0; i < TN; i++) { tx[i] -= m; v0 += tx[i] * tx[i]; }
    if (v0 < 1e-6) { tempo.conf *= .9; return; }
    const corr = L => { let s = 0; for (let i = L; i < TN; i++) s += tx[i] * tx[i - L]; return s / (TN - L); };
    for (let L = 30; L <= 190; L++) tr[L] = corr(L);
    // 70–190 BPM, the lag scored with its double too (a steady pulse repeats); dance tempos (around 124) win an octave doubt
    let best = 0, bl = 0;
    for (let L = 32; L <= 86; L++) {
      const bpm = 6000 / L, w = Math.exp(-.5 * (Math.log2(bpm / 124) / .45) ** 2), sc = (tr[L] + .5 * tr[2 * L]) * w;
      if (sc > best) { best = sc; bl = L; }
    }
    if (!bl) return;
    const b = tr[bl];
    // refined over 4, then 8 beats: a bin is 10 ms, over 8 beats only 1.25 ms of a beat
    let P = bl * 10;
    for (const m of [4, 8]) {
      const c0 = Math.round(m * P / 10); let bm = c0, bv = -Infinity;
      for (let L = c0 - 3; L <= c0 + 3; L++) { const v = corr(L); if (v > bv) { bv = v; bm = L; } }
      const y0 = corr(bm - 1), y2 = corr(bm + 1), dd = y0 - 2 * bv + y2;
      P = (bm + (dd < 0 ? .5 * (y0 - y2) / dd : 0)) * 10 / m;
    }
    tempo.raw = P; P /= tempo.mult; // the DJ's ×2 or ÷2
    const conf = b / (v0 / TN);
    tempo.conf += (conf - tempo.conf) * .5;
    if (now < tempo.held) tempo.conf = Math.max(tempo.conf, .2); // tapped: it stays, even through a break
    if (tempo.conf < .12) return;
    // the phase: where a comb of beats P apart collects the most kick over the last 8 s
    let bp = 0, bs = -1;
    for (let ph = 0; ph < P / 10; ph++) { let sc = 0; for (let t = TN - 1 - ph; t >= 0; t -= P / 10) sc += tx[Math.round(t)]; if (sc > bs) { bs = sc; bp = ph; } }
    const heard = (tBin - bp) * 10; // the time of the last beat heard
    if (tempo.P && Math.abs(P / tempo.P - 1) > .04 && now < tempo.held) return; // a tapped tempo holds
    if (!tempo.P || Math.abs(P / tempo.P - 1) > .04) { // a new tempo: taken after it is heard twice in a row
      if (++tempo.odd < 2 && tempo.P) return;
      tempo.n0 = tempo.P ? Math.round(tempo.beat(heard)) : 0; tempo.P = P; tempo.t0 = heard; // the count goes on
    } else {
      tempo.P += (P - tempo.P) * .6;
      const e = tempo.beat(heard), err = e - Math.round(e); // the phase error, in beats
      tempo.t0 += err * tempo.P * .4;
    }
    tempo.odd = 0; tempo.bpm = 60000 / tempo.P;
  }
  // the figure: with "Beat" or "Bar" a new note waits for the next beat (or bar) to redraw the plate, so the figures change in time
  // instead of with every note of the bass line. Vybra takes a new note once it has held a few frames; until the beat it never does
  let gateB = -1, gateNote = -1;
  const figureGate = now => {
    const every = { beat: 1, bar: 4 }[ST.figureOn?.()], ck = every && ST.clock?.();
    if (!ck) return true;
    const b = Math.floor(ck.beat(now) / every);
    if (b !== gateB) { gateB = b; gateNote = note; } // the window opens on the beat; one new figure per window
    return (ck.beat(now) / every - b) * every * 60000 / ck.bpm < 120 && note === gateNote;
  };
  const baseAnalyse = analyse;
  analyse = (...x) => {
    const before = kick; kick = 0; // before: Link's beats (live.js) stay in
    if (figureGate(performance.now())) { if (candN < 0) candN = 99; } else candN = -1e6;
    const r = baseAnalyse(...x);
    fast.vy = kick; // Vybra's own (late) reading alone, kept for the latency test
    kick = amp > 0 ? Math.max(before * .85, onset(performance.now())) : 0;
    return r;
  };

  // the music: level, bass, mids and highs (each against its own recent peak, so quiet and loud sets both move), the kick, and beats
  // snare and hat: 1 on a hit, fading in ~150 ms. beat: the beats counted (Link's, or the tempo heard), else the kicks
  const au = ST.au = { inst, amp: 0, kick: 0, bass: 0, mid: 0, high: 0, snare: 0, hat: 0, mix: 0, t: 0, dt: 0, beat: 0, beatAt: 0, since: 9 };
  const band = [160, 2000, 1e-6];
  let lastT = performance.now(), kickWas = 0;
  function listen(now) {
    au.dt = Math.min(.1, (now - lastT) / 1000); lastT = now; au.t += au.dt; au.since += au.dt;
    au.amp += (amp - au.amp) * .3; au.kick = kick; au.mix = mix;
    const on = amp > 0;
    au.bass += ((on ? fast.env[0] : 0) - au.bass) * (fast.env[0] > au.bass ? .7 : .15);
    au.high += ((on ? fast.env[2] : 0) - au.high) * (fast.env[2] > au.high ? .7 : .15);
    const fall = Math.exp(-au.dt * 14);
    au.snare = on ? Math.max(au.snare * fall, fast.hit[1]) : 0; au.hat = on ? Math.max(au.hat * fall, fast.hit[2]) : 0;
    let e = 0;
    if (on && fd && ac) { const hz = ac.sampleRate / analyser.fftSize; for (let i = Math.ceil(band[0] / hz), n = Math.floor(band[1] / hz); i <= n; i++) e += 10 ** (Math.max(-160, fd[i]) / 10); }
    band[2] = Math.max(e, band[2] * .995, 1e-6);
    const v = on ? Math.sqrt(e / band[2]) : 0;
    au.mid += (v - au.mid) * (v > au.mid ? .5 : .12);
    const ck = ST.clock?.();
    if (ck) { const b = Math.floor(ck.beat(now)); if (b !== au.beat) { au.beat = b; au.beatAt = now; au.since = 0; } }
    else if (kick > .5 && kickWas <= .3) { au.beat++; au.beatAt = now; au.since = 0; } // no tempo known: every kick is a beat
    kickWas = kick;
  }

  // the output's size; the canvas grows with it
  const size = (W, H) => { if (glc.width !== W || glc.height !== H) { glc.width = W; glc.height = H; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); };
  const full = (P) => { gl.useProgram(P.p); gl.bindVertexArray(noVao); };
  const tex = (unit, t, P, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[name], unit); };
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  // three.js changes how pictures are unpacked (flipped, premultiplied) and doesn't always put it back
  const unpack = () => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); };

  // a texture as big as the output, for what was just drawn (trails, FX, the Mosaic's source)
  const grabs = {};
  function grab(name, W, H) {
    let g = grabs[name];
    if (!g || g.w !== W || g.h !== H) { if (g) gl.deleteTexture(g.t); g = grabs[name] = { t: texture(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), w: W, h: H }; }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, g.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
    return g.t;
  }
  SH.copy = [FULL_VS, HEAD + 'in vec2 v; uniform sampler2D uT; uniform float uA; out vec4 o; void main() { o = vec4(texture(uT, vec2(v.x, 1. - v.y)).rgb * uA, 1.); }'];
  // the last picture, fainter: what moves leaves a trail
  function trails(W, H, k, name) {
    const g = grabs['trail-' + name];
    if (k > .01 && g && g.w === W && g.h === H) { const P = use('copy'); full(P); tex(0, g.t, P, 'uT'); gl.uniform1f(P.u.uA, k); gl.disable(gl.BLEND); tri(); }
    else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  }
  const keepTrail = (W, H, k, name) => { if (k > .01) grab('trail-' + name, W, H); }; // one per look: two can draw at once in a change

  /* ---- glow: the picture's light, blurred at a quarter of its size and added back. It swells with the bass, flashes on the kick */
  SH.bdown = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT; uniform vec2 uPx; out vec4 o;
void main() { vec2 q = vec2(v.x, 1. - v.y); vec3 c = (texture(uT, q - uPx).rgb + texture(uT, q + uPx).rgb + texture(uT, q + vec2(uPx.x, -uPx.y)).rgb + texture(uT, q - vec2(uPx.x, -uPx.y)).rgb) * .25;
  o = vec4(max(c - .08, 0.) * 1.1, 1.); }`];
  SH.blur = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT; uniform vec2 uD; out vec4 o;
void main() { vec2 q = vec2(v.x, 1. - v.y); vec3 c = texture(uT, q).rgb * .227 + (texture(uT, q + uD * 1.385).rgb + texture(uT, q - uD * 1.385).rgb) * .316
  + (texture(uT, q + uD * 3.23).rgb + texture(uT, q - uD * 3.23).rgb) * .07; o = vec4(c, 1.); }`];
  SH.badd = [FULL_VS, HEAD + 'in vec2 v; uniform sampler2D uT; uniform float uK; out vec4 o; void main() { o = vec4(texture(uT, vec2(v.x, 1. - v.y)).rgb * uK, 1.); }'];
  let bl = null;
  ST.bloom = (W, H, k) => {
    if (k < .01) return;
    const w = Math.max(2, W >> 2), h = Math.max(2, H >> 2);
    if (!bl || bl.w !== w || bl.h !== h) {
      if (bl) for (const x of [bl.a, bl.b]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
      const mk = () => target(texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR));
      bl = { w, h, a: mk(), b: mk() };
    }
    const src = grab('fx', W, H);
    const run = (name, from, to, set) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? w : W, to ? h : H);
      const P = use(name); full(P); tex(0, from, P, 'uT'); set(P); tri();
    };
    gl.disable(gl.BLEND);
    run('bdown', src, bl.a, P => gl.uniform2f(P.u.uPx, 1.5 / W, 1.5 / H));
    for (const r of [1, 2.6]) { run('blur', bl.a.t, bl.b, P => gl.uniform2f(P.u.uD, r / w, 0)); run('blur', bl.b.t, bl.a, P => gl.uniform2f(P.u.uD, 0, r / h)); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    run('badd', bl.a.t, null, P => gl.uniform1f(P.u.uK, k));
    gl.disable(gl.BLEND);
  };
  // the glow a look asks for, moved by the music
  ST.glow = (W, H, g) => ST.bloom(W, H, g / 100 * (.55 + au.bass * .35 + au.kick * .6 + au.snare * .35)); // the snare flashes every visual

  /* ---- the change between two pictures (scenes, visuals): the old one is laid over the new and leaves through a soft noise front,
     its dark parts first, its light last, drifting slowly towards the viewer as it goes. Plain alpha over: no burnt edges, no dim
     moment halfway, and p is eased so it starts and lands without a jolt */
  SH.morph = [FULL_VS, HEAD + NOISE + `in vec2 v; uniform sampler2D uT; uniform float uP, uS, uAr; out vec4 o;
void main() {
  vec2 q = .5 + (v - .5) / (1. + uP * .06);
  vec3 a = texture(uT, vec2(q.x, 1. - q.y)).rgb;
  float n = snoise(vec3(v * vec2(1.7 * uAr, 1.7), uS)) * .5 + .5, l = dot(a, vec3(.299, .587, .114));
  float t = mix(n, sqrt(l), .4), e = uP * 1.5 - .25;
  o = vec4(a, smoothstep(e - .25, e + .25, t));
}`];
  ST.morph = (t, p, W, H, seed) => {
    const P = use('morph'); size(W, H); full(P); tex(0, t, P, 'uT');
    gl.uniform1f(P.u.uP, ease5(Math.min(1, Math.max(0, p)))); gl.uniform1f(P.u.uS, seed); gl.uniform1f(P.u.uAr, W / H);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); tri(); gl.disable(gl.BLEND);
  };
  // the picture drawn so far, kept for a change (the visual that is leaving, drawn live under the one arriving)
  ST.hold = (W, H) => grab('xf', W, H);

  const looks = ST.looks = {}, fx = ST.fx = {};
  const GLOW = def => ['glow', 'Glow', 'range', def, 0, 100, '%'];

  /* ---- Particles: a cloud of points on a shape that breathes with the bass, shivers with the highs; every kick sends a shock wave
     across it and lights it up */
  SH.part = [HEAD + NOISE + HASH + `
uniform float uT, uN, uSize, uDeform, uReact, uKick, uBass, uHigh, uAspect, uShape, uShape0, uMix, uZoom, uRes, uWave; uniform sampler2D uPal; out vec3 vC;
vec3 shp(float s, float i, float n, uint id) {
  vec3 p;
  if (s < .5) { float y = 1. - 2. * (i + .5) / n, r = sqrt(1. - y * y), a = i * 2.39996323; p = vec3(cos(a) * r, y, sin(a) * r); }
  else if (s < 1.5) { float a = rnd(id) * 6.2832, b = rnd(id + 7u) * 6.2832; p = vec3((.75 + .3 * cos(b)) * cos(a), .3 * sin(b), (.75 + .3 * cos(b)) * sin(a)); }
  else if (s < 2.5) { vec3 q = vec3(rnd(id), rnd(id + 3u), rnd(id + 5u)) * 2. - 1.; float f = floor(rnd(id + 9u) * 3.); if (f < 1.) q.x = sign(q.x); else if (f < 2.) q.y = sign(q.y); else q.z = sign(q.z); p = q * .7; }
  else if (s < 3.5) { float k = floor(rnd(id) * 7.), a = rnd(id + 2u) * 6.2832; p = vec3(cos(a), (k - 3.) * .22, sin(a)) * (1. - abs(k - 3.) * .09); }
  else { float a = rnd(id) * 6.2832, r = pow(rnd(id + 4u), .5) * 1.25, arm = floor(rnd(id + 8u) * 3.); a = arm * 2.094 + r * 2.6 + rnd(id + 6u) * .5; p = vec3(cos(a) * r, (rnd(id + 3u) - .5) * .12 * (1.3 - r), sin(a) * r); }
  return p;
}
void main() {
  float i = float(gl_VertexID), n = uN; uint id = uint(gl_VertexID);
  vec3 p = shp(uShape, i, n, id);
  // a change of shape: each point flies from where it was to its place in the new one, on an arc, a little after or before the others
  if (uMix < 1.) { vec3 a = shp(uShape0, i, n, id); float k = clamp(uMix * 1.6 - (rnd(id + 13u) * .25 + (.5 - .5 * clamp(a.y, -1., 1.)) * .35), 0., 1.); k = k * k * (3. - 2. * k);
    p = mix(a, p, k) * (1. + sin(k * 3.1416) * .18); }
  float t = uT * .35, d = snoise(p * 1.4 + vec3(0., 0., t)) * (uDeform + uBass * uReact * .9) + snoise(p * 4.1 + 7. + t * 2.) * .22 * uHigh * uReact;
  // the shock wave: from the top down, fading as it goes
  float lat = acos(clamp(normalize(p + 1e-5).y, -1., 1.)) / 3.1416, w = exp(-pow((lat - uWave * 1.5) * 8., 2.)) * exp(-uWave * 2.2) * uReact;
  p *= 1. + d * .45 + uKick * uReact * .12 + w * .28;
  float ca = cos(uT * .4), sa = sin(uT * .4); p.xz = mat2(ca, -sa, sa, ca) * p.xz; p.yz = mat2(.96, -.28, .28, .96) * p.yz;
  vec3 c = p; c.z -= 3.1 / uZoom;
  gl_Position = vec4(c.x * 2.5 / -c.z / uAspect, c.y * 2.5 / -c.z, 0., 1.);
  float front = clamp(.6 - p.z * .45, .18, 1.), spark = step(.993 - uHigh * uReact * .02, rnd(id + uint(uT * 24.)));
  gl_PointSize = max(1.5, uSize * uRes * (1.6 + p.z * .5) * (1. + spark));
  vC = texture(uPal, vec2(clamp(.35 + d * .9 + p.z * .22 + w * .6, 0., 1.), .5)).rgb * front * (1. + w * 1.5 + spark * 2.);
}`, HEAD + 'in vec3 vC; uniform float uGain; out vec4 o; void main() { vec2 c = gl_PointCoord * 2. - 1.; float m = max(0., 1. - dot(c, c)); o = vec4(vC * m * uGain, 1.); }'];
  looks.particles = {
    name: 'Particles', main: ['pal', 'shape', 'react', 'glow'], morph: k => k === 'shape',
    ctl: [['pal', 'Colour', 'pal', 'ice'], ['shape', 'Shape', 'seg', 'sphere', [['sphere', 'Sphere'], ['torus', 'Torus'], ['cube', 'Cube'], ['ring', 'Rings'], ['galaxy', 'Galaxy']]],
      ['react', 'Music reaction', 'range', 75, 0, 100, '%'], GLOW(55), ['count', 'Particles', 'range', 140, 20, 300, 'k'], ['size', 'Size', 'range', 35, 5, 100, '%'],
      ['deform', 'Deform', 'range', 40, 0, 100, '%'], ['spin', 'Spin', 'range', 25, 0, 100, '%'], ['zoom', 'Zoom', 'range', 100, 50, 200, '%'], ['trail', 'Trails', 'range', 30, 0, 95, '%']],
    draw(W, H, v) {
      size(W, H); trails(W, H, v.trail / 100, 'part');
      const n = Math.round(v.count * 1000), P = use('part');
      full(P); tex(0, palOf(v), P, 'uPal');
      const SHP = { sphere: 0, torus: 1, cube: 2, ring: 3, galaxy: 4 }, sh = SHP[v.shape] || 0, mx = mixOf(v, 'shape');
      gl.uniform1f(P.u.uShape0, mx ? SHP[mx.from] || 0 : sh); gl.uniform1f(P.u.uMix, mx ? mx.e : 1);
      gl.uniform1f(P.u.uT, au.t * (.3 + v.spin / 40)); gl.uniform1f(P.u.uN, n); gl.uniform1f(P.u.uSize, .5 + v.size / 25); gl.uniform1f(P.u.uRes, H / 1080);
      gl.uniform1f(P.u.uDeform, v.deform / 100); gl.uniform1f(P.u.uReact, v.react / 100); gl.uniform1f(P.u.uKick, au.kick); gl.uniform1f(P.u.uBass, au.bass); gl.uniform1f(P.u.uHigh, au.high);
      gl.uniform1f(P.u.uAspect, W / H); gl.uniform1f(P.u.uShape, sh); gl.uniform1f(P.u.uZoom, v.zoom / 100); gl.uniform1f(P.u.uWave, au.since);
      gl.uniform1f(P.u.uGain, Math.min(1.2, 190 / Math.sqrt(n)));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, n); gl.disable(gl.BLEND);
      keepTrail(W, H, v.trail / 100, 'part');
    },
  };

  /* ---- Nebula: streaks of light flying out of a core, bent by turbulence; the kick blows them outwards and flashes the core */
  SH.neb = [HEAD + NOISE + HASH + `
uniform float uT, uFlow, uLen, uTurb, uKick, uBurst, uBass, uAspect, uZoom; uniform sampler2D uPal; out vec4 vC;
void main() {
  uint id = uint(gl_VertexID / 2); float tail = float(gl_VertexID % 2);
  float h1 = rnd(id), h2 = rnd(id + 11u), h3 = rnd(id + 23u), z = h2 * 2. - 1., a = h3 * 6.2832;
  vec3 dir = vec3(sqrt(1. - z * z) * cos(a), sqrt(1. - z * z) * sin(a), z);
  float ph = fract(uFlow * (.5 + h1) + h1 * 17.), r = pow(ph, .6) * (1. + uKick * uBurst * .6);
  vec3 p = dir * r, q = p * 1.6 + uT * .15;
  p += vec3(snoise(q), snoise(q + 31.), snoise(q + 71.)) * uTurb * r * .55;
  vec3 back = normalize(p + 1e-4) * uLen * (.04 + .3 * uBass + .12 * h1) * r;
  p -= back * tail;
  float ca = cos(uT * .05), sa = sin(uT * .05); p.xz = mat2(ca, -sa, sa, ca) * p.xz;
  vec3 c = p; c.z -= 2.7 / uZoom;
  gl_Position = vec4(c.x * 2.6 / -c.z / uAspect, c.y * 2.6 / -c.z, 0., 1.);
  float fade = sin(ph * 3.1416) * (1. - tail * .85) * (1. + uKick * uBurst * (1. - r) * 1.5);
  vC = vec4(texture(uPal, vec2(clamp(1. - r * .75 + h1 * .1, 0., 1.), .5)).rgb * fade, 1.);
}`, HEAD + 'in vec4 vC; uniform float uGain; out vec4 o; void main() { o = vec4(vC.rgb * uGain, 1.); }'];
  looks.nebula = {
    name: 'Nebula', main: ['pal', 'burst', 'glow'],
    ctl: [['pal', 'Colour', 'pal', 'nebula'], ['burst', 'Kick burst', 'range', 65, 0, 100, '%'], GLOW(25), ['count', 'Streaks', 'range', 90, 10, 250, 'k'],
      ['length', 'Streak length', 'range', 45, 5, 100, '%'], ['turb', 'Turbulence', 'range', 40, 0, 100, '%'], ['speed', 'Speed', 'range', 35, 0, 100, '%'],
      ['zoom', 'Zoom', 'range', 100, 50, 200, '%'], ['trail', 'Trails', 'range', 55, 0, 95, '%']],
    draw(W, H, v) {
      size(W, H); trails(W, H, v.trail / 100, 'neb');
      const n = Math.round(v.count * 1000), P = use('neb');
      v._flow = (v._flow || 0) + au.dt * (.02 + v.speed / 400) * (1 + au.amp + au.kick * v.burst / 100);
      full(P); tex(0, palOf(v), P, 'uPal');
      gl.uniform1f(P.u.uT, au.t); gl.uniform1f(P.u.uFlow, v._flow); gl.uniform1f(P.u.uLen, v.length / 40); gl.uniform1f(P.u.uTurb, v.turb / 100);
      gl.uniform1f(P.u.uKick, au.kick); gl.uniform1f(P.u.uBurst, v.burst / 100); gl.uniform1f(P.u.uBass, au.bass); gl.uniform1f(P.u.uAspect, W / H); gl.uniform1f(P.u.uZoom, v.zoom / 100);
      gl.uniform1f(P.u.uGain, Math.min(1, 30 / Math.sqrt(n)) * (H / 1080 + .3));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.LINES, 0, n * 2); gl.disable(gl.BLEND);
      keepTrail(W, H, v.trail / 100, 'neb');
    },
  };

  /* ---- media: the DJ's videos and pictures as textures. A video only uploads a frame when it has a new one */
  const media = ST.media = { list: [], els: {} };
  function mediaEl(m) {
    let e = media.els[m.id];
    if (e) return e;
    const url = '/__media/' + encodeURIComponent(m.file); // same origin as the page: WebGL may read it
    if (m.kind === 'video') {
      const el = Object.assign(document.createElement('video'), { src: url, muted: true, loop: true, playsInline: true, preload: 'auto' });
      e = { el, t: null, fresh: true, w: 0, h: 0, at: -1 };
    } else if (m.kind === 'image') {
      const el = new Image(); el.src = url; e = { el, t: null, fresh: true, w: 0, h: 0 }; el.onload = () => { e.fresh = true; };
    } else return null;
    return media.els[m.id] = e;
  }
  function mediaTex(m) { // the item's texture, refreshed when it has a new frame; null until it has one
    const e = m && mediaEl(m);
    if (!e) return null;
    const el = e.el, ready = m.kind === 'video' ? el.readyState >= 2 : el.complete && el.naturalWidth;
    if (!ready) return e.t ? e : null;
    if (m.kind === 'video' && el.currentTime !== e.at) { e.at = el.currentTime; e.fresh = true; } // a new frame (playing, or stepped back)
    if (e.fresh) {
      e.t ||= texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      gl.bindTexture(gl.TEXTURE_2D, e.t); unpack(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      e.w = el.videoWidth || el.naturalWidth; e.h = el.videoHeight || el.naturalHeight; e.fresh = false;
    }
    return e;
  }
  const byId = id => media.list.find(m => m.id === id);

  // a texture drawn to fill the output (cropped, never stretched), through a palette or as it is; uZ zooms in (the kick's punch)
  SH.cover = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT, uPal; uniform vec2 uS; uniform float uUse, uCon, uBright, uZ; out vec4 o;
void main() { vec2 q = (v - .5) * uS / uZ + .5; vec3 c = texture(uT, q).rgb; float l = dot(c, vec3(.299, .587, .114));
  l = clamp((l - .5) * uCon + .5, 0., 1.); vec3 m = texture(uPal, vec2(l, .5)).rgb; o = vec4(mix(c, m, uUse) * uBright, 1.); }`];
  function cover(t, tw, th, W, H, v, opts = {}) {
    const palK = v.pal;
    const P = use('cover');
    full(P); tex(0, t, P, 'uT'); tex(1, palK === 'source' ? pal('mono') : palOf(v), P, 'uPal');
    const ra = (tw / th) / (W / H);
    gl.uniform2f(P.u.uS, ra > 1 ? 1 / ra : 1, ra > 1 ? 1 : ra);
    gl.uniform1f(P.u.uUse, palK === 'source' ? 0 : 1); gl.uniform1f(P.u.uCon, opts.con || 1); gl.uniform1f(P.u.uBright, opts.bright ?? 1); gl.uniform1f(P.u.uZ, opts.zoom || 1);
    gl.disable(gl.BLEND); tri();
  }

  /* ---- Video: the DJ's clips, driven by the music. Louder plays faster; the kick punches in; on the beats it can jump, run
     backwards, change clip */
  const vid = { cur: null, dir: 1, lastBeat: 0, clipIdx: 0, next: -1, prev: null, fadeAt: 0, fadeMs: 800, snareWas: 0 };
  looks.video = {
    name: 'Video', main: ['clip', 'pal', 'react', 'jump', 'blend'],
    ctl: [['clip', 'Clip', 'media', '*', 'video'], ['pal', 'Colour', 'pal', 'source', true], ['react', 'Music drives speed', 'range', 60, 0, 100, '%'],
      ['jump', 'Jump on', 'seg', 'bar', [['off', 'Off'], ['beat', 'Beat'], ['bar', 'Bar'], ['phrase', '4 bars']]],
      ['blend', 'Clip change', 'seg', 'fade', [['cut', 'Cut'], ['fade', 'Fade']]], ['speed', 'Speed', 'range', 100, 10, 300, '%'],
      ['tempo', 'Speed follows the tempo', 'seg', 'off', [['off', 'Off'], ['on', 'On']]],
      ['punch', 'Kick punch', 'range', 40, 0, 100, '%'], ['stutter', 'Snare stutter', 'range', 0, 0, 100, '%'], ['reverse', 'Backwards', 'range', 25, 0, 100, '%'],
      ['change', 'Next clip', 'seg', 'off', [['off', 'Off'], ['8', '8 bars'], ['16', '16 bars'], ['32', '32 bars']]],
      ['order', 'Order', 'seg', 'turn', [['turn', 'In turn'], ['random', 'Random']]], ['land', 'Jump to', 'seg', 'random', [['random', 'Anywhere'], ['start', 'The start']]], GLOW(20)],
    hint: v => !media.list.some(m => m.kind === 'video') ? 'Add a video: the clips play with the music' : '',
    draw(W, H, v) {
      size(W, H);
      const clips = media.list.filter(m => m.kind === 'video'), cycle = v.clip === '*' || +v.change, n = clips.length;
      if (vid.base !== v.clip) { vid.base = v.clip; vid.clipIdx = Math.max(0, clips.findIndex(c => c.id === v.clip)); }
      const nextIdx = () => { const i = vid.next >= 0 && vid.next < n && vid.next !== vid.clipIdx ? vid.next : (vid.clipIdx + 1) % n; vid.next = -1; return i; };
      if (vid.next < 0 && n > 1) vid.next = v.order === 'random' && n > 2 ? (vid.clipIdx + 1 + Math.floor(Math.random() * (n - 1))) % n : (vid.clipIdx + 1) % n;
      let m = cycle ? clips[vid.clipIdx % Math.max(1, n)] : byId(v.clip) || clips[0];
      const ck = ST.clock?.();
      // beats: jumps, a bar played backwards now and then, the next clip every few bars
      if (au.beat !== vid.lastBeat) {
        vid.lastBeat = au.beat;
        const b = au.beat, every = { beat: 1, bar: 4, phrase: 16 }[v.jump], ch = v.clip === '*' && !+v.change ? 16 : +v.change;
        if (ch && b % (ch * 4) === 0 && n > 1) { vid.clipIdx = nextIdx(); m = clips[vid.clipIdx]; }
        const e = m && media.els[m.id];
        if (e && every && b % every === 0 && e.el.duration) e.el.currentTime = v.land === 'start' ? 0 : Math.random() * e.el.duration;
        if (b % 4 === 0) vid.dir = Math.random() < v.reverse / 100 ? -1 : 1;
      }
      if (cycle && n > 1) mediaEl(clips[vid.next]); // the next clip loads ahead: no black frame when it comes
      // a new clip: the last one stays on screen until the new one has a picture, then fades out over it (Fade)
      if (vid.cur !== (m?.id ?? null)) {
        const ready = m && mediaTex(m);
        if (ready || !vid.cur) {
          if (vid.prev && vid.prev !== m?.id) media.els[vid.prev]?.el.pause();
          vid.prev = v.blend === 'fade' ? vid.cur : null; if (!vid.prev && vid.cur) media.els[vid.cur]?.el.pause();
          vid.cur = m?.id ?? null; vid.fadeAt = performance.now(); vid.fadeMs = Math.min(1500, (ST.glideMs?.() || 1600) / 2);
        }
      }
      const cur = vid.cur && byId(vid.cur), e = cur && mediaTex(cur);
      if (!e) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      const el = e.el, base = v.speed / 100 * (v.tempo === 'on' && ck ? ck.bpm / 120 : 1);
      const rate = Math.max(.1, Math.min(4, base * (1 + v.react / 100 * (au.amp * 1.6 + au.kick * .6 - .6))));
      // the snare's stutter: back a sixteenth, so the clip repeats a moment on the hit
      if (au.snare > .9 && vid.snareWas <= .9 && Math.random() < v.stutter / 100 && el.duration) el.currentTime = Math.max(0, el.currentTime - (ck ? 15 / ck.bpm : .12) * rate);
      vid.snareWas = au.snare;
      if (vid.dir < 0) { // backwards: <video> can't play in reverse, so it steps back frame by frame
        if (!el.paused) el.pause();
        if (!el.seeking && el.duration) el.currentTime = (el.currentTime - au.dt * rate + el.duration) % el.duration;
      } else {
        if (Math.abs(el.playbackRate - rate) > .02) el.playbackRate = rate;
        if (el.paused) el.play().catch(() => { });
      }
      const k = au.kick * v.punch / 100, look = { zoom: 1 + k * .08, bright: 1 + k * .35 + au.snare * v.punch / 100 * .25 };
      const x = (performance.now() - vid.fadeAt) / vid.fadeMs, pm = vid.prev && x < 1 && byId(vid.prev), pe = pm && mediaTex(pm);
      if (pe) { cover(pe.t, pe.w, pe.h, W, H, v, look); const held = grab('vprev', W, H); cover(e.t, e.w, e.h, W, H, v, look); ST.morph(held, x, W, H, 7); }
      else { if (vid.prev) { media.els[vid.prev]?.el.pause(); vid.prev = null; } cover(e.t, e.w, e.h, W, H, v, look); }
    },
    stop() { for (const id of [vid.cur, vid.prev]) if (id) media.els[id]?.el.pause(); vid.cur = vid.prev = null; },
  };

  /* ---- Mosaic: the source cut into blocks, each one treated differently (inverted, posterised, as lines, shifted…); the blocks
     change with the beats and flash on the kick. The source is a picture or video of the DJ's, or the Chladni plate */
  const mos = { rects: new Float32Array(48 * 4), fx: new Float32Array(48), n: 0, beat: -1, seed: 1 };
  const rand = () => (mos.seed = (mos.seed * 16807) % 2147483647) / 2147483647;
  function shuffle(v) { // cut the frame into blocks: split the biggest pieces until there are enough, keep some as tiles
    let parts = [[0, 0, 1, 1]];
    const want = 4 + Math.round(v.tiles / 100 * 40);
    while (parts.length < want) {
      parts.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
      const [x, y, w, h] = parts.shift(), k = .25 + rand() * .5;
      if (w > h) parts.push([x, y, w * k, h], [x + w * k, y, w * (1 - k), h]); else parts.push([x, y, w, h * k], [x, y + h * k, w, h * (1 - k)]);
    }
    mos.n = 0;
    for (const p of parts) if (rand() < .35 + v.glitch / 160 && mos.n < 48) { mos.rects.set(p, mos.n * 4); mos.fx[mos.n++] = 1 + Math.floor(rand() * 7); }
  }
  SH.mos = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT; uniform vec4 uR[48]; uniform float uF[48]; uniform int uN; uniform vec2 uPx; uniform float uT0, uG, uFl; out vec4 o;
vec3 at(vec2 q) { return texture(uT, vec2(q.x, 1. - q.y)).rgb; }
void main() {
  vec2 q = v; float f = 0.; vec4 r = vec4(0.);
  for (int i = 0; i < 48; i++) { if (i >= uN) break; vec4 b = uR[i]; if (q.x >= b.x && q.y >= b.y && q.x < b.x + b.z && q.y < b.y + b.w) { f = uF[i]; r = b; } }
  vec3 c = at(q), l = vec3(dot(c, vec3(.299, .587, .114)));
  if (f == 1.) c = 1. - c;                                                     // inverted
  else if (f == 2.) c = floor(c * 3.) / 3. + .5 * sin(vec3(0., 2., 4.) + l.r * 9. + uT0);   // posterised, colours cycling
  else if (f == 3.) c = vec3(step(.45, l.r));                                   // black and white
  else if (f == 4.) c = vec3(at(q + vec2(uG * .02, 0.)).r, c.g, at(q - vec2(uG * .02, 0.)).b); // RGB split
  else if (f == 5.) { vec2 s = vec2(.02 + .03 * uG); c = at((floor(q / s) + .5) * s); }        // big pixels
  else if (f == 6.) c = at(r.xy + fract((q - r.xy) / r.zw + vec2(.5, .0)) * r.zw);   // the block's own picture, shifted
  else if (f == 7.) { float e = length(vec2(dot(at(q + vec2(uPx.x, 0.)) - at(q - vec2(uPx.x, 0.)), vec3(1.)), dot(at(q + vec2(0., uPx.y)) - at(q - vec2(0., uPx.y)), vec3(1.)))); c = vec3(smoothstep(.1, .5, e)); } // lines
  if (f > 0.) { c += uFl * .35 * step(.5, fract(f * .37 + uT0 * 3.1)); vec2 d = min(q - r.xy, r.xy + r.zw - q) / uPx; if (min(d.x, d.y) < 1.5) c = mix(c, vec3(1.), .5 + uFl * .5); }  // kick flash, block edges
  o = vec4(c, 1.);
}`];
  looks.mosaic = {
    name: 'Mosaic', main: ['src', 'pal', 'glitch', 'every'],
    ctl: [['src', 'Source', 'media', 'plate', 'visual'], ['pal', 'Colour', 'pal', 'source', true], ['glitch', 'Glitch', 'range', 60, 0, 100, '%'],
      ['every', 'Change on', 'seg', 'beat', [['beat', 'Beat'], ['bar', 'Bar'], ['phrase', '4 bars']]], ['tiles', 'Blocks', 'range', 50, 0, 100, '%'], GLOW(25)],
    draw(W, H, v) {
      const m = byId(v.src), e = m && mediaTex(m);
      if (e && m.kind === 'video' && e.el.paused) e.el.play().catch(() => { });
      let src;
      if (e) { size(W, H); cover(e.t, e.w, e.h, W, H, v); src = grab('mosaic', W, H); }
      else { ST.plate(W, H); src = grab('mosaic', W, H); } // the plate underneath, as the source
      const every = { beat: 1, bar: 4, phrase: 16 }[v.every] || 1;
      if (mos.beat < 0 || (au.beat !== mos.beat && au.beat % every === 0)) { mos.beat = au.beat; shuffle(v); }
      const P = use('mos');
      size(W, H); full(P); tex(0, src, P, 'uT');
      gl.uniform4fv(P.u['uR[0]'], mos.rects); gl.uniform1fv(P.u['uF[0]'], mos.fx); gl.uniform1i(P.u.uN, mos.n);
      gl.uniform2f(P.u.uPx, 1 / W, 1 / H); gl.uniform1f(P.u.uT0, au.t); gl.uniform1f(P.u.uG, v.glitch / 100 * (1 + au.kick + au.hat * .5)); gl.uniform1f(P.u.uFl, au.kick * v.glitch / 100);
      gl.disable(gl.BLEND); tri();
    },
    needsPlate: v => !byId(v.src),
  };

  /* ---- 3D: a shape (or the DJ's own GLB model) turning in space, breathing with the bass; every kick sends a ripple through it.
     three.js draws it into the same WebGL context, so it goes out like everything else */
  let T = null, R3 = null, loading = null;
  const d3 = { key: '', items: [], mats: [], clips: [], make: null, uni: { uT: { value: 0 }, uDef: { value: 0 }, uRip: { value: 0 }, uWave: { value: 9 }, uM: { value: 1 }, uCM: { value: 0 }, uPh: { value: 0 }, uScat: { value: 0 }, uPalT: { value: null } }, models: {}, hist: new Float32Array(256), hi: 0, spin: 0 };
  async function three() {
    if (T || loading) return loading;
    if (!document.querySelector('script[type=importmap]')) document.head.append(Object.assign(document.createElement('script'), { type: 'importmap', textContent: JSON.stringify({ imports: { three: '/__three/build/three.module.js', 'three/addons/': '/__three/examples/jsm/' } }) }));
    return loading = (async () => {
      T = await import('three');
      d3.GLTF = (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader;
      d3.clone = (await import('three/addons/utils/SkeletonUtils.js')).clone; // a rigged model keeps its bones
      const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
      R3 = new T.WebGLRenderer({ canvas: glc, context: gl, antialias: false });
      R3.autoClear = true; R3.setPixelRatio(1); R3.outputColorSpace = T.SRGBColorSpace;
      d3.scene = new T.Scene(); d3.cam = new T.PerspectiveCamera(40, 16 / 9, .05, 100); d3.cam.position.set(0, 0, 3);
      // a studio around the shape: what the metal reflects
      R3.resetState(); const pm = new T.PMREMGenerator(R3); d3.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); R3.resetState();
      d3.scene.environmentIntensity = .5;
      d3.hemi = new T.HemisphereLight(0xffffff, 0x000000, 1.2); d3.sun = new T.DirectionalLight(0xffffff, 2.2); d3.sun.position.set(2, 3, 4);
      d3.scene.add(d3.hemi, d3.sun);
      d3.group = new T.Group(); d3.scene.add(d3.group);
      d3.palT = d3.uni.uPalT.value = new T.DataTexture(new Uint8Array(1024), 256, 1); d3.palT.magFilter = d3.palT.minFilter = T.LinearFilter; d3.palT.needsUpdate = true;
      // every kind of material compiled now, for the shapes and for models, not in the middle of the set
      const ico = new T.IcosahedronGeometry(1, 2), pg = primGeo(), probe = new T.Group();
      for (const mode of ['wire', 'points', 'solid', 'facets']) {
        probe.add(mode === 'points' ? new T.Points(ico, material(mode, false)) : new T.Mesh(ico, material(mode, false)));
        probe.add(mode === 'points' ? new T.Points(pg.g, material(mode, true)) : mode === 'wire' ? new T.LineSegments(pg.lines, material(mode, true)) : new T.Mesh(pg.g, material(mode, true)));
      }
      d3.scene.add(probe); R3.resetState(); R3.compile(d3.scene, d3.cam); R3.resetState(); d3.scene.remove(probe);
      d3.warm = d3.mats; d3.mats = []; // kept, never disposed: they hold the compiled programs, which the real shapes then share
      size(glc.width, glc.height);
    })();
  }
  // every material gets the same displacement: the surface is pushed along its normals by noise that follows the bass, plus the kick's
  // ripple. The base shapes also flow from one to the next (VY_MORPH): each vertex goes from where it is (position) to its place in
  // the new shape (aTo), the top first, on an arc outwards
  function deform(mat, morph) {
    mat.customProgramCacheKey = () => morph ? 'vybra-morph' : 'vybra-deform'; // one program per kind of material, compiled once
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, d3.uni);
      sh.vertexShader = (morph ? '#define VY_MORPH\n' : '') + (mat.isPointsMaterial ? '#define VY_PTS\n' : '') + sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uT, uDef, uRip, uWave, uM, uCM, uPh, uScat; uniform sampler2D uPalT; varying vec3 vyCol;
#ifdef VY_MORPH
attribute vec3 aTo; attribute vec3 aNTo; attribute float aW; attribute float aWTo; varying float vyW;
float vyK() { float k = clamp(uM * 1.6 - clamp(.5 - .5 * aTo.y, 0., 1.) * .6, 0., 1.); return k * k * (3. - 2. * k); }
#endif
` + NOISE)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef VY_MORPH
objectNormal = normalize(mix(objectNormal, aNTo, vyK()));
#endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef VY_MORPH
float vk = vyK(); transformed = mix(position, aTo, vk) * (1. + sin(vk * 3.14159) * .16); vec3 vn = normalize(mix(normal, aNTo, vk)); vyW = mix(aW, aWTo, vk);
#else
vec3 vn = normal;
#endif
transformed += vn * (snoise(transformed * 1.6 + vec3(0., 0., uT)) * uDef + sin(transformed.y * 9. - uWave * 16.) * exp(-uWave * 3.5) * uRip);
#ifdef VY_PTS
transformed += vn * snoise(position * 9. + vec3(uT * 1.5)) * uScat; // the points leave the surface, a cloud around it
#endif
// the colour along the palette: by height, by depth, by the light, or in bands that run with the beat
float cx = uCM < 1.5 ? transformed.y * .45 + .5 : uCM < 2.5 ? clamp(1.6 - length((modelViewMatrix * vec4(transformed, 1.)).xyz) * .45, 0., 1.)
  : uCM < 3.5 ? .5 + .5 * dot(normalize(normalMatrix * vn), vec3(.3, .55, .78)) : fract(transformed.y * 1.5 - uPh);
vyCol = uCM < .5 ? vec3(1.) : texture(uPalT, vec2(clamp(cx, .02, .98), .5)).rgb;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vyCol;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vyCol;');
      if (morph) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vyW;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a *= vyW;\n#include <opaque_fragment>'); // additive looks: less light where lines bunch
    };
    d3.mats.push(mat); return mat;
  }
  // colours come from the palette every frame (a palette glides), except a model's own
  function material(mode, morph, original) {
    if (mode === 'original' && original) return deform(original.clone(), morph);
    const tint = m => { m.userData.tint = true; return deform(m, morph); };
    if (mode === 'wire') return tint(morph ? new T.LineBasicMaterial({ transparent: true, opacity: .9, blending: T.AdditiveBlending, depthWrite: false })
      : new T.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: .95, blending: T.AdditiveBlending, depthWrite: false }));
    if (mode === 'points') return tint(new T.PointsMaterial({ size: .016, sizeAttenuation: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    return tint(new T.MeshPhysicalMaterial({ roughness: .3, metalness: .85, clearcoat: .6, clearcoatRoughness: .15, flatShading: mode === 'facets', side: T.DoubleSide }));
  }

  /* ---- the base shapes: each a surface f(u, v) on the same U×V grid, so any one can flow into any other vertex by vertex. Sized to
     a radius of 1, centred, and turned so their normals point out */
  const TAU = Math.PI * 2, GRIDS = { low: [100, 32], medium: [200, 64], high: [320, 104], ultra: [480, 160] };
  let GU = 200, GV = 64; // the grid of the detail in use
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const sph = (u, v) => { const t = u * TAU, p = v * Math.PI; return [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)]; };
  const superq = k => (u, v) => { const [x, y, z] = sph(u, v), n = (Math.abs(x) ** k + Math.abs(y) ** k + Math.abs(z) ** k) ** (1 / k) || 1; return [x / n, y / n, z / n]; };
  const tube = (C, r, up) => (u, v) => { // a tube of radius r along the curve C(u)
    const P = C(u), Tn = unit(sub(C(u + 1e-3), C(u - 1e-3))), N = unit(cross(Tn, up)), B = cross(Tn, N), w = v * TAU, c = Math.cos(w) * r, s = Math.sin(w) * r;
    return [P[0] + c * N[0] + s * B[0], P[1] + c * N[1] + s * B[1], P[2] + c * N[2] + s * B[2]];
  };
  const PRIM = {
    sphere: sph,
    knot: tube(u => { const t = u * 2 * TAU, R = 2 + Math.cos(1.5 * t); return [R * Math.cos(t) * .5, R * Math.sin(t) * .5, Math.sin(1.5 * t) * .5]; }, .32, [0, 0, 1]),
    torus: (u, v) => { const t = u * TAU, p = v * TAU, R = .72 + .3 * Math.cos(p); return [R * Math.cos(t), .3 * Math.sin(p), R * Math.sin(t)]; },
    cube: superq(10),
    ico: (u, v) => { const [x, y, z] = superq(1)(u, v); return [x, y * 1.4, z]; }, // a crystal: a long octahedron
    flower: (u, v) => { const [x, y, z] = sph(u, v), r = 1 + .3 * Math.cos(6 * u * TAU) * Math.sin(v * Math.PI) ** 3; return [x * r, z * r, y * .55]; },
    star: (u, v) => { const [x, y, z] = sph(u, v), r = .55 + .5 * Math.abs(Math.cos(2.5 * u * TAU)) ** 3; return [x * r, z * r, y * .4]; },
    shell: (u, v) => { const a = u * 6 * Math.PI, b = v * TAU, e = Math.exp(a / (6 * Math.PI)), c = Math.cos(b / 2) ** 2;
      return [2 * (1 - e) * Math.cos(a) * c, 1 - Math.exp(a / (3 * Math.PI)) - Math.sin(b) + e * Math.sin(b), 2 * (e - 1) * Math.sin(a) * c]; },
    spring: tube(u => [.6 * Math.cos(u * 5 * TAU), u * 2 - 1, .6 * Math.sin(u * 5 * TAU)], .14, [0, 1, 0]),
    mobius: (u, v) => { const t = u * TAU, w = (v - .5) * .8, r = 1 + w * Math.cos(t / 2); return [r * Math.cos(t), w * Math.sin(t / 2), r * Math.sin(t)]; },
  };
  const FIT = { cube: 1.05, ico: 1.05 };
  const primCache = {};
  function primArrays(k) {
    const ck = `${k}@${GU}`;
    if (primCache[ck]) return primCache[ck];
    const n = (GU + 1) * (GV + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    const fill = f => {
      const e = 1e-3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let j = 0, i3 = 0; j <= GV; j++) for (let i = 0; i <= GU; i++, i3 += 3) {
        const u = i / GU, v = j / GV, vv = Math.min(1 - 2e-3, Math.max(2e-3, v)), p = f(u, v); // normals a hair off the poles, where u collapses
        const nn = unit(cross(sub(f(u + e, vv), f(u - e, vv)), sub(f(u, vv + e), f(u, vv - e))));
        for (let c = 0; c < 3; c++) { pos[i3 + c] = p[c]; nor[i3 + c] = nn[c]; lo[c] = Math.min(lo[c], p[c]); hi[c] = Math.max(hi[c], p[c]); }
      }
      const mid = lo.map((l, c) => (l + hi[c]) / 2);
      let out = 0, r = 0;
      for (let i = 0; i < n * 3; i += 3) {
        const x = pos[i] - mid[0], y = pos[i + 1] - mid[1], z = pos[i + 2] - mid[2];
        out += x * nor[i] + y * nor[i + 1] + z * nor[i + 2]; r = Math.max(r, Math.hypot(x, y, z));
      }
      return { mid, out, r };
    };
    let f = PRIM[k], m = fill(f);
    if (m.out < 0) { const g = f; f = (u, v) => g(1 - u, v); m = fill(f); } // inside out: u runs the other way, normals and winding turn together
    const s = (FIT[k] || 1) / m.r;
    for (let i = 0; i < n * 3; i += 3) for (let c = 0; c < 3; c++) pos[i + c] = (pos[i + c] - m.mid[c]) * s;
    // how much light a vertex gives in the wire and points looks: less where the grid's columns close in (a sphere's poles, a
    // shell's tip), measured against the shape's usual spacing, so the drawing keeps an even brightness
    const wt = new Float32Array(n), du = new Float32Array(n);
    for (let j = 0, q = 0; j <= GV; j++) for (let i = 0; i <= GU; i++, q++) { const o = i < GU ? q + 1 : q - 1; du[q] = Math.hypot(pos[o * 3] - pos[q * 3], pos[o * 3 + 1] - pos[q * 3 + 1], pos[o * 3 + 2] - pos[q * 3 + 2]); }
    const med = Float32Array.from(du).sort()[n >> 1] || 1;
    for (let q = 0; q < n; q++) { const x = Math.min(1, du[q] / med * 2.2); wt[q] = x * x * (3 - 2 * x); }
    return primCache[ck] = { pos, nor, wt };
  }
  // one grid for all of them: triangles for the solid looks, lines for the wire (rings every other row, meridians every fourth: no
  // diagonals, a clean drawing), the points for the points. The four attributes are shared
  function primGeo(detail = 'medium') {
    const [gu, gv] = GRIDS[detail] || GRIDS.medium;
    if (d3.pg && d3.pg.gu === gu) return d3.pg;
    if (d3.pg) { d3.pg.g.dispose(); d3.pg.lines.dispose(); }
    GU = gu; GV = gv;
    const n = (GU + 1) * (GV + 1), mk = (d = 3) => new T.BufferAttribute(new Float32Array(n * d), d), at = { position: mk(), normal: mk(), aTo: mk(), aNTo: mk(), aW: mk(1), aWTo: mk(1) };
    const tri = [], seg = [], ring = Math.max(1, Math.round(GV / 32)), mer = Math.max(2, Math.round(GU / 50)); // the wire: about 32 rings and 50 meridians at any detail
    for (let j = 0; j < GV; j++) for (let i = 0; i < GU; i++) { const a = j * (GU + 1) + i, c = a + GU + 1; tri.push(a, a + 1, c, a + 1, c + 1, c); }
    for (let j = 0; j <= GV; j += ring) for (let i = 0; i < GU; i++) { const a = j * (GU + 1) + i; seg.push(a, a + 1); }
    for (let i = 0; i <= GU; i += mer) for (let j = 0; j < GV; j++) { const a = j * (GU + 1) + i; seg.push(a, a + GU + 1); }
    const g = new T.BufferGeometry(), lines = new T.BufferGeometry();
    for (const k in at) { at[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, at[k]); lines.setAttribute(k, at[k]); }
    g.setIndex(n > 65535 ? new T.Uint32BufferAttribute(tri, 1) : tri); lines.setIndex(n > 65535 ? new T.Uint32BufferAttribute(seg, 1) : seg);
    g.boundingSphere = lines.boundingSphere = new T.Sphere(new T.Vector3(), 2);
    return d3.pg = { g, lines, at, n, to: '', gu };
  }
  const flowK = (m, y) => { const k = Math.min(1, Math.max(0, m * 1.6 - Math.min(1, Math.max(0, .5 - .5 * y)) * .6)); return k * k * (3 - 2 * k); }; // vyK, on the CPU
  // the grid flows to shape k; e is how far along (1: there). A new shape mid-flow starts from the blend on screen
  function primTo(k, e) {
    const pg = d3.pg, A = pg.at;
    if (pg.to !== k) {
      const S = primArrays(k), p = A.position.array, pn = A.normal.array, q = A.aTo.array, qn = A.aNTo.array, w = A.aW.array, wq = A.aWTo.array;
      if (!pg.to) { p.set(S.pos); pn.set(S.nor); w.set(S.wt); }
      else {
        const m = d3.uni.uM.value;
        for (let i = 0, v = 0; v < pg.n; i += 3, v++) {
          const f = flowK(m, q[i + 1]), arc = 1 + Math.sin(f * Math.PI) * .16;
          for (let c = 0; c < 3; c++) { p[i + c] = (p[i + c] + (q[i + c] - p[i + c]) * f) * arc; pn[i + c] += (qn[i + c] - pn[i + c]) * f; }
          w[v] += (wq[v] - w[v]) * f;
        }
      }
      q.set(S.pos); qn.set(S.nor); wq.set(S.wt);
      for (const a of Object.values(A)) a.needsUpdate = true;
      pg.to = k;
    }
    d3.uni.uM.value = e;
  }
  // built ahead, one shape per quiet moment, then the grid sent to the GPU (into a 4-pixel target, never seen)
  ST.warm3d = () => [...Object.keys(PRIM).map(k => () => primArrays(k)), () => {
    const pg = d3.pg || primGeo(); if (!pg.to) primTo('knot', 1); const rt = d3.rt ||= new T.WebGLRenderTarget(4, 4), sc = new T.Scene();
    sc.add(new T.Mesh(pg.g, d3.warm[5]), new T.LineSegments(pg.lines, d3.warm[1]), new T.Points(pg.g, d3.warm[3])); // the morph kinds: solid, wire, points
    R3.resetState(); R3.setRenderTarget(rt); R3.render(sc, d3.cam); R3.setRenderTarget(null); R3.resetState(); size(glc.width, glc.height);
  }];

  /* ---- the object, and its copies: a primitive or a model, in the chosen look. A copy shares geometry and materials; a model's
     copy has its own bones and its own mixer */
  function build(v) {
    for (const m of d3.mats) m.dispose(); d3.mats = [];
    for (const it of d3.items) { d3.group.remove(it.obj); it.mixer?.stopAllAction(); }
    d3.items = []; d3.clips = []; d3.anim = undefined; d3.make = null;
    if (PRIM[v.shape]) {
      const pg = primGeo(v.detail), mode = v.look === 'original' ? 'solid' : v.look, mat = material(mode, true);
      d3.make = () => { const o = mode === 'points' ? new T.Points(pg.g, mat) : mode === 'wire' ? new T.LineSegments(pg.lines, mat) : new T.Mesh(pg.g, mat); o.frustumCulled = false; return { obj: o, base: 1 }; };
    } else {
      const src = d3.models[v.shape];
      if (!src) return false;
      const proto = d3.clone(src.scene);
      proto.traverse(o => {
        if (!o.isMesh) return;
        o.userData.keep = true; // the model's geometry belongs to the cached model
        // points can't follow bones in three.js: a rigged model's points look is its wire, so it still moves
        if (v.look === 'points' && !o.isSkinnedMesh) { const p = new T.Points(o.geometry, material('points', false)); p.position.copy(o.position); p.quaternion.copy(o.quaternion); p.scale.copy(o.scale); o.parent.add(p); o.visible = false; }
        else { const look = v.look === 'points' ? 'wire' : v.look; o.material = Array.isArray(o.material) ? o.material.map(m => material(look, false, m)) : material(look, false, o.material); }
      });
      d3.clips = src.animations;
      d3.make = () => {
        const model = d3.clone(proto), obj = new T.Group(); obj.add(model); // a fresh copy of the model at rest; inside a pivot, centred in it
        // what the animation carries across the floor: the rig's root bone, else the first object an animation moves
        let root = null; model.traverse(o => { if (!root && o.isBone && !o.parent?.isBone) root = o; });
        if (!root) for (const c of d3.clips) for (const tr of c.tracks) root ||= /\.position$/.test(tr.name) && model.getObjectByName(T.PropertyBinding.parseTrackName(tr.name).nodeName) || null;
        return { obj, model, root, base: 1, mixer: d3.clips.length ? new T.AnimationMixer(model) : null };
      };
    }
    copies(v); play(v);
    return true;
  }
  // as many copies as asked, added or taken away without rebuilding the rest (the count glides in a preset)
  function copies(v) {
    const n = Math.max(1, Math.min(25, Math.round(v.count || 1)));
    while (d3.items.length > n) { const it = d3.items.pop(); d3.group.remove(it.obj); it.mixer?.stopAllAction(); }
    while (d3.items.length < n) {
      const it = d3.make(), first = d3.items[0];
      d3.items.push(it); d3.group.add(it.obj);
      if (first?.model) { // the same centring as the first; the same animation, a little later down the line
        it.model.position.copy(first.model.position); it.base = first.base;
        if (first.action) { it.action = it.mixer.clipAction(first.action.getClip()).play(); it.action.time = first.action.time; it.mixer.update(0); }
        if (it.root) it.r0 = rootAt(it, new T.Vector3());
      }
    }
  }
  // the chosen animation ('' the model's first, 'none' standing still, else its number). A new choice crossfades from the old one;
  // the first one also centres and sizes the model in its first pose
  // 'none' (Still) holds the pose it is in: the clip stays, stopped
  function play(v) {
    const first = d3.anim === undefined, clips = d3.clips.filter(c => c.duration > .001), c = d3.clips[+v.anim], clip = v.anim !== '' && c?.duration > .001 ? c : clips[0] || null; // a number another model had: its first
    d3.anim = v.anim; d3.still = v.anim === 'none';
    for (const it of d3.items) {
      if (!it.mixer) continue;
      const next = clip && it.mixer.clipAction(clip);
      if (first || !it.action) { it.mixer.stopAllAction(); next?.reset().play(); }
      else if (next !== it.action && next) { next.reset().play(); it.action.crossFadeTo(next, .5, false); }
      it.action = next; it.mixer.update(0);
    }
    const it = d3.items[0];
    if (!first || !it?.model) return;
    const m = it.model;
    d3.group.remove(it.obj); it.obj.scale.setScalar(1); it.obj.position.set(0, 0, 0); it.obj.rotation.set(0, 0, 0); m.position.set(0, 0, 0); it.obj.updateMatrixWorld(true);
    let skinned = false; m.traverse(o => { skinned ||= !!o.isSkinnedMesh; });
    const box = new T.Box3().setFromObject(m, skinned); // skinned: the pose itself, not the bind pose
    m.position.sub(box.getCenter(new T.Vector3()));
    it.base = 1.9 / Math.max(...box.getSize(new T.Vector3()).toArray(), 1e-6); it.obj.scale.setScalar(it.base);
    d3.group.add(it.obj);
    for (const c of d3.items) { c.model.position.copy(m.position); c.base = it.base; c.obj.scale.setScalar(it.base); c.obj.updateMatrixWorld(true); c.r0 = c.root ? rootAt(c, new T.Vector3()) : null; }
  }
  const rootAt = (it, out) => { it.root.updateWorldMatrix(true, false); return it.obj.worldToLocal(it.root.getWorldPosition(out)); };
  // always where it was put: what the animation moves across the floor is moved back every frame; its bounce up and down stays
  let rootV = null;
  function follow(it) {
    const p = rootAt(it, rootV ||= new T.Vector3());
    it.model.position.x -= p.x - it.r0.x; it.model.position.z -= p.z - it.r0.z;
  }
  // where each copy goes: in a line, a grid, a circle or a sunflower spiral, all facing the viewer. Returns the scale that fits them all
  function arrange(v, ar) {
    const n = d3.items.length, s = v.spacing / 100 * 2.1;
    let ex = 0, ey = 0;
    d3.items.forEach((it, i) => {
      let x = 0, y = 0;
      if (n > 1) {
        if (v.layout === 'grid') { const c = Math.ceil(Math.sqrt(n)), r = Math.ceil(n / c); x = (i % c - (c - 1) / 2) * s; y = ((r - 1) / 2 - Math.floor(i / c)) * s; }
        else if (v.layout === 'circle') { const a = Math.PI / 2 - i / n * TAU, R = s / (2 * Math.sin(Math.PI / n)); x = Math.cos(a) * R; y = Math.sin(a) * R; }
        else if (v.layout === 'spiral') { const a = i * 2.39996, R = s * .62 * Math.sqrt(i + .5); x = Math.cos(a) * R; y = Math.sin(a) * R; }
        else x = (i - (n - 1) / 2) * s;
      }
      it.x = x; it.y = y; ex = Math.max(ex, Math.abs(x)); ey = Math.max(ey, Math.abs(y));
    });
    return 1 / Math.max(1, (ex + 1) / (1.1 * ar), (ey + 1) / 1.1);
  }
  // a model's clips; an empty one (many FBX exports carry a "Take 001" of no length) isn't listed
  ST.anims = id => (d3.models[id]?.animations || []).map((c, i) => [String(i), c.name && !/^(mixamo\.com|Take 001|Armature\|?)$/i.test(c.name) ? c.name : `${window.__t('Animation')} ${i + 1}`, c.duration > .001]).filter(x => x.pop());
  // GLB and glTF, OBJ (with its .mtl), FBX: each loader gives { scene, animations }; the folder's other files load by their relative paths
  async function loadModel(id) {
    const m = byId(id);
    if (!m || d3.models[id] !== undefined) return;
    d3.models[id] = null;
    const url = '/__media/' + m.file.split('/').map(encodeURIComponent).join('/'), dir = url.slice(0, url.lastIndexOf('/') + 1), ext = m.file.split('.').pop().toLowerCase();
    const done = (scene, animations = []) => { d3.models[id] = { scene, animations }; d3.key = ''; ST.onModel?.(); };
    try {
      if (ext === 'glb' || ext === 'gltf') { const g = await new d3.GLTF().loadAsync(url); done(g.scene, g.animations); }
      else if (ext === 'fbx') { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'); const o = await new FBXLoader().loadAsync(url); done(o, o.animations); }
      else if (ext === 'obj') {
        const [{ OBJLoader }, { MTLLoader }] = await Promise.all([import('three/addons/loaders/OBJLoader.js'), import('three/addons/loaders/MTLLoader.js')]);
        const text = await (await fetch(url)).text(), lib = /^mtllib\s+(.+?)\s*$/m.exec(text)?.[1], ol = new OBJLoader();
        if (lib) try { const mats = await new MTLLoader().setPath(dir).loadAsync(lib); mats.preload(); ol.setMaterials(mats); } catch (e) { console.warn('OBJ materials not loaded:', e.message); }
        done(ol.parse(text));
      } else throw new Error('not a 3D model: ' + m.file);
    } catch (e) { console.warn('Model not loaded:', e.message); d3.models[id] = false; }
  }
  const DEG = Math.PI / 180, CMODES = { flat: 0, height: 1, depth: 2, normal: 3, bands: 4 };
  looks.shape3d = {
    name: '3D', main: ['shape', 'anim', 'look', 'pal', 'cmode', 'react', 'count'],
    ctl: [['shape', 'Shape', 'media', 'knot', 'model'], ['anim', 'Animation', 'anim', '', 'shape'], ['look', 'Look', 'seg', 'wire', [['wire', 'Wire'], ['points', 'Points'], ['solid', 'Solid'], ['facets', 'Facets'], ['original', 'Model']]],
      ['pal', 'Colour', 'pal', 'ice'], ['cmode', 'Colour by', 'seg', 'flat', [['flat', 'Flat'], ['height', 'Height'], ['depth', 'Depth'], ['normal', 'Light'], ['bands', 'Bands']]],
      ['react', 'Music reaction', 'range', 70, 0, 100, '%'], ['count', 'Copies', 'range', 1, 1, 25, ''],
      ['detail', 'Detail', 'seg', 'medium', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]], ['psize', 'Point size', 'range', 100, 20, 400, '%'], ['scatter', 'Scatter (points)', 'range', 0, 0, 100, '%'],
      ['layout', 'Arrangement', 'seg', 'line', [['line', 'Line'], ['grid', 'Grid'], ['circle', 'Circle'], ['spiral', 'Spiral']]],
      ['spacing', 'Spacing', 'range', 100, 40, 300, '%'], ['wave', 'Wave between copies', 'range', 30, 0, 100, '%'],
      GLOW(45), ['deform', 'Deform', 'range', 30, 0, 100, '%'], ['spin', 'Spin', 'range', 30, 0, 100, '%'], ['zoom', 'Zoom', 'range', 100, 50, 200, '%'],
      ['size', 'Size', 'range', 100, 20, 300, '%'], ['x', 'Position X', 'range', 0, -100, 100, '%'], ['y', 'Position Y', 'range', 0, -100, 100, '%'],
      ['tilt', 'Tilt', 'range', 0, -90, 90, '°'], ['roll', 'Roll', 'range', 0, -180, 180, '°'],
      ['sync', 'Animation timing', 'seg', 'beat', [['free', 'Free'], ['beat', 'Beat'], ['bar', 'Bar'], ['2bars', '2 bars']]], ['aspeed', 'Animation speed', 'range', 100, 25, 200, '%']],
    morph: (k, a, b) => k === 'shape' && !!PRIM[a] && !!PRIM[b],
    draw(W, H, v) {
      if (!R3 || !d3.scene) { three(); size(W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (byId(v.shape)) loadModel(v.shape);
      const key = [PRIM[v.shape] ? '*' : v.shape, v.look, d3.models[v.shape] ? 1 : 0, PRIM[v.shape] ? v.detail : ''].join(); // the base shapes share one object: they flow
      if (key !== d3.key && build(v)) d3.key = key;
      else if (d3.items[0]?.model && v.anim !== d3.anim) play(v);
      if (!d3.items.length) { size(W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (PRIM[v.shape]) { const mx = mixOf(v, 'shape'); primTo(v.shape, mx ? mx.e : 1); }
      copies(v);
      const r = v.react / 100, now = performance.now(), ck = ST.clock?.();
      d3.uni.uT.value = au.t * .5; d3.uni.uDef.value = (v.deform / 100) * .06 + au.bass * r * .05; // the shape stays recognisable
      d3.uni.uRip.value = .06 * r * (1 + au.snare * 1.5); d3.uni.uWave.value = au.since; // the kick's ripple, stronger with a snare
      // the colours: the palette's, gliding when it changes
      const c = palRGBv(v, .85), cs = palRGBv(v, .62), e = palRGBv(v, .3), L = palLUT(v), cm = v.look === 'original' ? 0 : CMODES[v.cmode] || 0;
      if (L !== d3.palSrc || mixOf(v, 'pal')) { d3.palT.image.data.set(L); d3.palT.needsUpdate = true; d3.palSrc = L; }
      d3.uni.uCM.value = cm; d3.uni.uPh.value = ck ? ck.beat(now) * .25 : au.t * .3; d3.uni.uScat.value = v.scatter / 100 * (.25 + au.high * r * .25);
      for (const m of d3.mats) if (m.userData.tint) {
        if (cm) m.color.setRGB(.95, .95, .95); // the palette comes per vertex
        else if (m.emissive) m.color.setRGB(cs[0], cs[1], cs[2]); // lit: a deeper colour, the light does the rest
        else m.color.setRGB(c[0], c[1], c[2]);
        m.emissive?.setRGB(e[0] * .3, e[1] * .3, e[2] * .3);
        if (m.isPointsMaterial) m.size = .016 * v.psize / 100 * (1 + au.high * r * .5);
      }
      d3.hemi.color.setRGB(...palRGBv(v, .9)); d3.hemi.groundColor.setRGB(...palRGBv(v, .15));
      // the whole: where it is, how it leans; the hats give it a fine shiver
      const half = Math.tan(20 * DEG) * 3 / (v.zoom / 100);
      d3.group.position.set(v.x / 100 * half * W / H, v.y / 100 * half, 0);
      d3.group.rotation.set(v.tilt * DEG + Math.sin(au.t * .21) * .35, 0, v.roll * DEG + au.hat * r * .02 * Math.sin(au.t * 80));
      d3.spin += au.dt * (.1 + v.spin / 60) * (1 + au.mid * .5 + au.kick * r);
      // each copy: its place, and the kick reaching it a little later than the one before (the wave)
      d3.hist[d3.hi = (d3.hi + 1) & 255] = au.kick;
      const fit = arrange(v, W / H), lag = Math.round(v.wave / 100 * 6), lagB = v.wave / 100 * .5, spd = v.aspeed / 100;
      d3.items.forEach((it, i) => {
        const k = d3.hist[(d3.hi - i * lag + 2560) & 255] * r;
        it.obj.position.set(it.x * fit, it.y * fit + k * .04 * fit, 0);
        it.obj.scale.setScalar(it.base * fit * v.size / 100 * (1 + k * .1));
        it.obj.rotation.y = d3.spin - i * lagB * .6;
        // the animation: on the beat it loops over a whole number of beats (or bars) near its own pace, locked to the clock; free,
        // it follows the tempo. A copy runs a little behind the one before
        const a = it.action, D = a?.getClip().duration;
        if (!it.mixer) return;
        if (a && (d3.still || !(D > .001))) { a.timeScale = 0; it.mixer.update(au.dt); } // still, or a clip with no length (looping that gave NaN)
        else if (a && ck && v.sync !== 'free') {
          const unitB = { bar: 4, '2bars': 8 }[v.sync] || 1, beats = unitB * 2 ** Math.max(0, Math.round(Math.log2(D / spd / (60 / ck.bpm) / unitB)));
          const ph = (((ck.beat(now) - i * lagB) / beats) % 1 + 1) % 1;
          a.timeScale = 0; a.time = ph * D; it.mixer.update(au.dt);
        } else {
          if (a) a.timeScale = 1;
          it.mixer.update(au.dt * spd * (ck ? Math.min(1.6, Math.max(.6, ck.bpm / 120)) : 1));
        }
        if (it.root && it.r0) follow(it);
      });
      d3.cam.aspect = W / H; d3.cam.position.z = 3 / (v.zoom / 100); d3.cam.updateProjectionMatrix();
      R3.resetState(); R3.setSize(W, H, false); R3.setClearColor(0x000000, 1); R3.render(d3.scene, d3.cam); R3.resetState();
      size(W, H);
    },
  };
  ST.models = () => ({ list: [['sphere', 'Sphere'], ['knot', 'Knot'], ['torus', 'Torus'], ['cube', 'Cube'], ['ico', 'Crystal'], ['flower', 'Flower'], ['star', 'Star'], ['shell', 'Shell'], ['spring', 'Spring'], ['mobius', 'Möbius']] });

  /* ---- FX, on whatever the visual drew. Each takes the picture so far and draws over it, moved by the music */
  const fxDef = (name, body) => { SH['fx-' + name] = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT, uAtlas; uniform vec2 uRes; uniform float uTime, uKick, uBass, uA, uB, uC; out vec4 o;
vec3 at(vec2 q) { return texture(uT, vec2(q.x, 1. - q.y)).rgb; }
void main() { ${body} }`]; };
  function pass(name, W, H, set) {
    const src = grab('fx', W, H), P = use('fx-' + name);
    size(W, H); full(P); tex(0, src, P, 'uT');
    gl.uniform2f(P.u.uRes, W, H); gl.uniform1f(P.u.uTime, au.t); gl.uniform1f(P.u.uKick, au.kick); gl.uniform1f(P.u.uBass, au.bass); set(P);
    gl.disable(gl.BLEND); tri();
  }
  const REACT = def => ['react', 'Music reaction', 'range', def, 0, 100, '%'];
  // the mirror's axis sways with the music and the picture punches in on the kick
  fxDef('mirror', `vec2 q = .5 + (v - .5) / (1. + uKick * uB * .1); vec2 m = .5 + vec2(sin(uTime * .37), cos(uTime * .29)) * .07 * uB * (.4 + uBass);
  if (uA != 1.) q.x = m.x - abs(q.x - m.x); if (uA != 0.) q.y = m.y - abs(q.y - m.y); o = vec4(at(clamp(q, 0., 1.)), 1.);`);
  fx.mirror = {
    name: 'Mirror', ctl: [['mode', 'Mirror', 'seg', 'lr', [['lr', 'Left ↔ right'], ['tb', 'Top ↕ bottom'], ['quad', 'Four ways']]], REACT(50)],
    draw(W, H, v) { pass('mirror', W, H, P => { gl.uniform1f(P.u.uA, { lr: 0, tb: 1, quad: 2 }[v.mode] ?? 0); gl.uniform1f(P.u.uB, v.react / 100); }); },
  };
  // a kaleidoscope: it turns (faster on the kick), breathes with the bass and twists on the kick
  fxDef('radial', `vec2 p = (v - .5) * vec2(uRes.x / uRes.y, 1.); float r = length(p) * (1. - uBass * uC * .18), a = atan(p.y, p.x) + uB + r * uKick * uC * 1.4, s = 6.28318 / uA;
  a = mod(a, s); a = min(a, s - a); vec2 q = vec2(cos(a), sin(a)) * r; o = vec4(at(q / vec2(uRes.x / uRes.y, 1.) + .5), 1.);`);
  fx.radial = {
    name: 'Radial mirror', ctl: [['seg', 'Segments', 'range', 6, 2, 16, ''], ['spin', 'Spin', 'range', 20, 0, 100, '%'], REACT(60)],
    draw(W, H, v) {
      v._a = (v._a || 0) + au.dt * v.spin / 100 * (.3 + au.kick * (1 + v.react / 50));
      pass('radial', W, H, P => { gl.uniform1f(P.u.uA, Math.round(v.seg)); gl.uniform1f(P.u.uB, v._a); gl.uniform1f(P.u.uC, v.react / 100); });
    },
  };
  /* ---- ASCII: characters for light. Two passes: one pixel per cell (the brightest of nine samples, so thin lines don't slip
     through) eased from the cell's last value (Stability) into a small texture that keeps it, with the character itself, which
     only changes when the light has moved past it by the Hysteresis; then the characters, drawn from that. The kick makes them
     denser and brighter */
  SH.asciiCells = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT, uPrev; uniform vec2 uRes, uCell, uGrid; uniform float uKeep, uHys, uN, uKick, uC, uCon, uFirst; out vec4 o;
vec3 at(vec2 q) { return texture(uT, vec2(q.x, 1. - q.y)).rgb; }
void main() {
  vec2 c0 = (floor(v * uGrid) + .5) * uCell; vec3 c = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c = max(c, at((c0 + vec2(i, j) * uCell * .33) / uRes));
  vec4 p = texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0);
  vec3 cs = uFirst > .5 ? c : mix(c, p.rgb, uKeep);
  float l = clamp(pow(sqrt(dot(cs, vec3(.299, .587, .114))), 1. / uCon) * (1.1 + uKick * uC * .5) + uKick * uC * .12, 0., .999), g = floor(l * uN), pg = floor(p.a * 16. + .5);
  if (uFirst < .5 && abs(l * uN - (pg + .5)) < .5 + uHys) g = pg;
  o = vec4(cs, g / 16.);
}`];
  SH.asciiDraw = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uCells, uAtlas; uniform vec2 uRes, uCell, uGrid; uniform float uN, uB, uKick, uC; out vec4 o;
void main() {
  vec2 px = v * uRes, ci = floor(px / uCell), u = (ci + .5) / uGrid; vec4 k = texture(uCells, vec2(u.x, 1. - u.y));
  float g = floor(k.a * 16. + .5); vec2 f = fract(px / uCell);
  float m = texture(uAtlas, vec2((g + .18 + f.x * .64) / uN, f.y)).r; vec3 c = k.rgb;
  vec3 col = uB == 0. ? c / max(.25, max(c.r, max(c.g, c.b))) : uB == 1. ? vec3(1.) : vec3(.35, 1., .45); o = vec4(col * m * (1. + uKick * uC * .6), 1.);
}`];
  const RAMPS = { classic: ' .:-=+*o#%@', blocks: ' ░▒▓█', dots: ' ·∙•●', binary: ' .01' }, atlases = {};
  const asc = { a: null, b: null, gw: 0, gh: 0, first: true };
  fx.ascii = {
    name: 'ASCII', ctl: [['cell', 'Character size', 'range', 12, 6, 40, 'px'], ['color', 'Colour', 'seg', 'source', [['source', 'Picture'], ['mono', 'White'], ['green', 'Terminal']]], REACT(60),
      ['chars', 'Characters', 'seg', 'classic', [['classic', 'Classic'], ['blocks', 'Blocks'], ['dots', 'Dots'], ['binary', 'Binary']]], ['contrast', 'Contrast', 'range', 100, 50, 250, '%'],
      // stability: how much of each cell's last light it keeps, and how far the light must move before the character changes
      ['stable', 'Stability', 'range', 45, 0, 95, '%'], ['hys', 'Character hysteresis', 'range', 20, 0, 60, '%']],
    draw(W, H, v) {
      const ramp = RAMPS[v.chars] || RAMPS.classic, N = ramp.length;
      let atlas = atlases[v.chars];
      if (!atlas) { // the characters, from light to dense, drawn once per set
        const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 64 * N; c.height = 64;
        x.fillStyle = '#000'; x.fillRect(0, 0, c.width, 64); x.fillStyle = '#fff'; x.font = '600 56px "Familjen Grotesk", Menlo, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
        [...ramp].forEach((ch, i) => x.fillText(ch, i * 64 + 32, 34));
        atlas = atlases[v.chars] = texture(c.width, 64, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); unpack(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, c.width, 64, gl.RGBA, gl.UNSIGNED_BYTE, c);
      }
      const k = H / 1080, cw = v.cell * .62 * k, ch = v.cell * k, gw = Math.ceil(W / cw), gh = Math.ceil(H / ch);
      if (asc.gw !== gw || asc.gh !== gh) { // the cells' memory, two textures taking turns
        for (const x of [asc.a, asc.b]) if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
        const mk = () => target(texture(gw, gh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST));
        Object.assign(asc, { a: mk(), b: mk(), gw, gh, first: true });
      }
      const src = grab('fx', W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, asc.b.f); gl.viewport(0, 0, gw, gh); gl.disable(gl.BLEND);
      let P = use('asciiCells'); full(P); tex(0, src, P, 'uT'); tex(1, asc.a.t, P, 'uPrev');
      gl.uniform2f(P.u.uRes, W, H); gl.uniform2f(P.u.uCell, cw, ch); gl.uniform2f(P.u.uGrid, gw, gh);
      gl.uniform1f(P.u.uKeep, v.stable / 100); gl.uniform1f(P.u.uHys, v.hys / 100); gl.uniform1f(P.u.uN, N); gl.uniform1f(P.u.uKick, au.kick); gl.uniform1f(P.u.uC, v.react / 100);
      gl.uniform1f(P.u.uCon, v.contrast / 100); gl.uniform1f(P.u.uFirst, asc.first ? 1 : 0); tri();
      [asc.a, asc.b] = [asc.b, asc.a]; asc.first = false;
      size(W, H); P = use('asciiDraw'); full(P); tex(0, asc.a.t, P, 'uCells'); tex(1, atlas, P, 'uAtlas');
      gl.uniform2f(P.u.uRes, W, H); gl.uniform2f(P.u.uCell, cw, ch); gl.uniform2f(P.u.uGrid, gw, gh);
      gl.uniform1f(P.u.uN, N); gl.uniform1f(P.u.uB, { source: 0, mono: 1, green: 2 }[v.color] ?? 0); gl.uniform1f(P.u.uKick, au.kick); gl.uniform1f(P.u.uC, v.react / 100); tri();
    },
  };

  /* ---- Blob tracking: the bright shapes in the picture, found and boxed, labelled with their place and joined by lines. The page only
     snapshots the picture (createImageBitmap: a GPU copy that doesn't wait); a worker shrinks it to 160×90, reads it and finds the
     blobs, and the boxes follow a frame or two later. Reading pixels on the page's own thread cost up to 5 ms */
  const FINDER = `const BW = 160, BH = 90, lab = new Int32Array(BW * BH), par = new Int32Array(BW * BH); let c, x, topS = 0;
onmessage = ({ data: { b, th, lo, min, max } }) => {
  if (!x) { c = new OffscreenCanvas(BW, BH); x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.filter = 'blur(1.5px)'; }
  x.drawImage(b, 0, 0, BW, BH); b.close(); // averaged and softened: thin lines and dots join into shapes instead of specks
  const px = x.getImageData(0, 0, BW, BH).data, find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  let n = 0, top = 1;
  for (let q = 0; q < px.length; q += 4) top = Math.max(top, px[q] * .299 + px[q + 1] * .587 + px[q + 2] * .114);
  topS = topS ? topS + (top - topS) * .15 : top; // the brightest spot, smoothed: a flash doesn't make every blob vanish
  th *= topS / 255; lo *= topS / 255; // relative to it: a dim picture still has blobs
  // hysteresis: a blob grows over everything above the low threshold, and counts if some of it reaches the high one
  for (let y = 0; y < BH; y++) for (let X = 0; X < BW; X++) {
    const i = y * BW + X, q = i * 4;
    if (px[q] * .299 + px[q + 1] * .587 + px[q + 2] * .114 < lo) { lab[i] = -1; continue; }
    const l = X > 0 ? lab[i - 1] : -1, u = y > 0 ? lab[i - BW] : -1;
    if (l < 0 && u < 0) { lab[i] = n; par[n] = n; n++; }
    else if (l >= 0 && u >= 0) { const a = find(l), c = find(u); lab[i] = Math.min(a, c); par[Math.max(a, c)] = Math.min(a, c); }
    else lab[i] = l >= 0 ? l : u;
  }
  const box = new Map();
  for (let i = 0; i < BW * BH; i++) {
    if (lab[i] < 0) continue;
    const r = find(lab[i]), X = i % BW, y = (i / BW) | 0;
    let k = box.get(r); if (!k) box.set(r, k = [X, y, X, y, 0, 0]);
    if (X < k[0]) k[0] = X; if (y < k[1]) k[1] = y; if (X > k[2]) k[2] = X; if (y > k[3]) k[3] = y; k[4]++;
    const q = i * 4; k[5] = Math.max(k[5], px[q] * .299 + px[q + 1] * .587 + px[q + 2] * .114);
  }
  // x0 y0 x1 y1 in 0–1 with GL's y going up
  postMessage([...box.values()].filter(k => k[4] >= min && k[5] >= th).sort((a, c) => c[4] - a[4]).slice(0, max).map(k => [k[0] / BW, 1 - (k[3] + 1) / BH, (k[2] + 1) / BW, 1 - k[1] / BH]));
};`;
  // the tracks: each blob found is matched to the nearest track it was (same blob, same number, its box easing to the new place);
  // a new one shows once it has been seen a few times, a lost one stays where it was for the memory's time. No more boxes swapping places
  const blobs = { worker: null, busy: false, list: [], fresh: false, tracks: [], next: 1 };
  function track(v, now) {
    const T = blobs.tracks, cen = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    if (blobs.fresh) {
      blobs.fresh = false;
      const used = new Set(), pairs = [];
      for (const [bi, b] of blobs.list.entries()) { const c = cen(b); for (const [ti, t] of T.entries()) { const d = cen(t.to); pairs.push([Math.hypot(c[0] - d[0], c[1] - d[1]), bi, ti]); } }
      pairs.sort((a, b) => a[0] - b[0]);
      const gotB = new Set();
      for (const [d, bi, ti] of pairs) if (d < .18 && !gotB.has(bi) && !used.has(ti)) { gotB.add(bi); used.add(ti); const t = T[ti]; t.to = blobs.list[bi]; t.seen = now; t.hits++; }
      blobs.list.forEach((b, bi) => { if (!gotB.has(bi)) T.push({ id: 0, to: b, box: b.slice(), seen: now, hits: 1 }); });
    }
    const keep = v.hold, k = 1 - (v.smooth / 100) ** (au.dt * 60 / 2.5); // the easing per frame: 0% smoothing follows at once
    blobs.tracks = T.filter(t => now - t.seen <= Math.max(keep, 120)); // the worker answers a frame or two later: a track must outlive that
    for (const t of blobs.tracks) {
      for (let i = 0; i < 4; i++) t.box[i] += (t.to[i] - t.box[i]) * k;
      if (!t.id && t.hits >= v.confirm) t.id = blobs.next++; // shown, and numbered, once it is sure
    }
    return blobs.tracks.filter(t => t.id).sort((a, b) => a.id - b.id).slice(0, Math.round(v.max));
  }
  SH.line = [HEAD + 'in vec2 aPos; uniform vec2 uOff; void main() { gl_Position = vec4(aPos + uOff, 0., 1.); }', HEAD + 'uniform vec3 uC; out vec4 o; void main() { o = vec4(uC, 1.); }'];
  SH.label = [FULL_VS, HEAD + 'in vec2 v; uniform sampler2D uT; out vec4 o; void main() { o = texture(uT, v); }'];
  let lineVao = null, lineBuf = null;
  const lines = new Float32Array(16384), lab = { c: null, x: null, t: null, w: 0, h: 0 };
  const COLS = { white: [[1, 1, 1], '#fff'], acid: [[.83, 1, .23], '#d4ff3b'], red: [[1, .23, .19], '#ff3b30'] };
  function labels(W, H, boxes, css, ids) { // the boxes' numbers and places, as text: drawn on a 2D canvas at half size, laid over the picture
    const w = W >> 1, h = H >> 1;
    if (!lab.c) { lab.c = document.createElement('canvas'); lab.x = lab.c.getContext('2d'); }
    if (lab.w !== w || lab.h !== h) { lab.c.width = lab.w = w; lab.c.height = lab.h = h; if (lab.t) gl.deleteTexture(lab.t); lab.t = texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); }
    const x = lab.x, fs = Math.max(9, Math.round(h / 62));
    x.clearRect(0, 0, w, h); x.font = `500 ${fs}px "Familjen Grotesk", monospace`; x.fillStyle = css; x.textBaseline = 'bottom';
    boxes.forEach(([x0, , , y1], i) => x.fillText(`${String(ids[i] % 100).padStart(2, '0')}  ${x0.toFixed(3)}  ${y1.toFixed(3)}`, x0 * w, (1 - y1) * h - 3)); // a blob keeps its number
    gl.bindTexture(gl.TEXTURE_2D, lab.t); unpack(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, lab.c);
    const P = use('label'); size(W, H); full(P); tex(0, lab.t, P, 'uT');
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); tri(); gl.disable(gl.BLEND);
  }
  fx.blobs = {
    name: 'Blob tracking', ctl: [['th', 'Threshold', 'range', 55, 5, 95, '%'], ['max', 'Blobs', 'range', 12, 1, 30, ''],
      ['links', 'Lines', 'seg', 'chain', [['none', 'None'], ['chain', 'Chain'], ['web', 'Web']]], ['color', 'Colour', 'seg', 'acid', [['white', 'White'], ['acid', 'Acid'], ['red', 'Red']]],
      ['text', 'Labels', 'seg', 'on', [['on', 'On'], ['off', 'Off']]], REACT(50),
      // stability: how calmly the boxes follow, how long a lost blob stays, how sure a new one must be, how small one may be
      ['smooth', 'Smoothing', 'range', 60, 0, 95, '%'], ['hold', 'Memory', 'range', 300, 0, 1500, ' ms'], ['confirm', 'Seen before showing', 'range', 3, 1, 10, '×'],
      ['hyst', 'Hysteresis', 'range', 30, 0, 80, '%'], ['minsize', 'Minimum size', 'range', 6, 1, 200, ' px']],
    draw(W, H, v) {
      // 1. the picture so far, to the worker (one at a time)
      if (!blobs.worker) {
        blobs.worker = new Worker(URL.createObjectURL(new Blob([FINDER], { type: 'text/javascript' })));
        blobs.worker.onmessage = e => { blobs.list = e.data; blobs.fresh = true; blobs.busy = false; };
        blobs.worker.onerror = e => { console.error('blob finder', e.message); blobs.busy = false; };
      }
      if (!blobs.busy) { blobs.busy = true; createImageBitmap(glc).then(b => blobs.worker.postMessage({ b, th: v.th / 100 * 255, lo: v.th / 100 * (1 - v.hyst / 100) * 255, min: Math.round(v.minsize), max: 40 }, [b]), () => { blobs.busy = false; }); }
      // 2. the tracks follow the blobs, and the boxes open up on the kick
      const shown = track(v, performance.now()), g = au.kick * v.react / 100 * .012;
      const boxes = shown.map(({ box: [x0, y0, x1, y1] }) => [x0 - g, y0 - g * W / H, x1 + g, y1 + g * W / H]);
      // 3. lines: boxes, a cross in each centre, and the links between the centres
      let n = 0;
      const seg = (x0, y0, x1, y1) => { if (n + 4 <= lines.length) { lines[n++] = x0 * 2 - 1; lines[n++] = y0 * 2 - 1; lines[n++] = x1 * 2 - 1; lines[n++] = y1 * 2 - 1; } };
      const cs = boxes.map(([x0, y0, x1, y1]) => { seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); seg(x1, y1, x0, y1); seg(x0, y1, x0, y0); return [(x0 + x1) / 2, (y0 + y1) / 2]; });
      if (v.links === 'chain') { const o = [...cs].sort((a, b) => a[0] - b[0]); for (let i = 1; i < o.length; i++) seg(...o[i - 1], ...o[i]); }
      if (v.links === 'web') for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (Math.hypot(cs[i][0] - cs[j][0], cs[i][1] - cs[j][1]) < .35) seg(...cs[i], ...cs[j]);
      for (const [x, y] of cs) { seg(x - 9 / W, y, x + 9 / W, y); seg(x, y - 9 / H, x, y + 9 / H); }
      if (!n) return;
      const P = use('line'), [col, css] = COLS[v.color] || COLS.white;
      if (!lineVao) { lineVao = gl.createVertexArray(); lineBuf = gl.createBuffer(); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, lines.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
      size(W, H); gl.useProgram(P.p); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines, 0, n);
      gl.uniform3fv(P.u.uC, col);
      // WebGL draws 1-pixel lines only: twice more, a pixel aside, for lines a wall can show
      for (const [ox, oy] of [[0, 0], [2 / W, 0], [0, 2 / H]]) { gl.uniform2f(P.u.uOff, ox, oy); gl.drawArrays(gl.LINES, 0, n / 2); }
      gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindVertexArray(noVao); // never leave a buffer bound: Vybra's transform feedback refuses to run
      if (v.text === 'on') labels(W, H, boxes, css, shown.map(t => t.id));
    },
  };

  /* ---- the instruments move every look: the voice brings up the glow, a synth turns the colours, strings and brass swell the
     picture. One pass over what was drawn, skipped when nothing asks for it */
  SH.sway = [FULL_VS, HEAD + `in vec2 v; uniform sampler2D uT; uniform float uZ, uH; out vec4 o;
void main() {
  vec2 q = .5 + (v - .5) / uZ; vec3 c = texture(uT, vec2(q.x, 1. - q.y)).rgb;
  vec3 k = vec3(.57735); float a = uH * 6.2832, cs = cos(a);
  o = vec4(max(c * cs + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cs), 0.), 1.);
}`];
  const ISPEC = [['ivoice', 'Voice → glow', 'range', 40, 0, 100, '%'], ['isynth', 'Synth → colour', 'range', 30, 0, 100, '%'], ['iswell', 'Strings & brass → swell', 'range', 30, 0, 100, '%']];
  for (const c in looks) looks[c].ctl.push(...ISPEC);
  let hueT = 0, hueAt = -1;
  ST.sway = (W, H, v) => {
    const syn = inst.synth * v.isynth / 100, sw = Math.max(inst.strings, inst.brass) * v.iswell / 100;
    // the colours drift while the synth plays, then find their way back the short way round
    if (hueAt !== au.t) hueAt = au.t, hueT = syn > .03 ? (hueT + au.dt * syn * .08) % 1 : hueT + ((hueT > .5 ? 1 : 0) - hueT) * Math.min(1, au.dt * .4);
    const z = 1 + sw * (.06 + au.mid * .05), h = hueT * Math.min(1, v.isynth / 10);
    if (z < 1.002 && Math.min(h, 1 - h) < .002) return;
    const t = grab('sway', W, H), P = use('sway'); full(P); tex(0, t, P, 'uT');
    gl.uniform1f(P.u.uZ, z); gl.uniform1f(P.u.uH, h); gl.disable(gl.BLEND); tri();
  };
  ST.voiceGlow = v => inst.voice * (v.ivoice ?? 0) * .5;

  ST.listen = listen; ST.pals = PALS; ST.palRGB = palRGB; ST.three = three;
})();
