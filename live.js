// Injected into Vybra's page (main world) after it loads: it sees Vybra's globals (S, kick, dirty, drawGPU, renderPlate…).
(() => {
  const L = window.vybraLive;
  if (!L || window.__vybraLive) return;
  window.__vybraLive = true;
  const t = window.__t || (s => s), tr = t; // English or Italian (i18n.js); tr where t is taken
  // looks.js and visuals.js plug in here: what draws the picture, and what a scene keeps besides the plate
  const stage = window.__stage = {
    plate(W, H) { setAspect(W / H); drawGPU(W, H, H, posterLook(W > 1400 ? 2048 : 1024)); }, // Vybra's sand plate, at the output's size
    render: null, save: null, plan: null, pad: null,
  };
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const add = (tag, parent, props) => Object.assign(parent.appendChild(document.createElement(tag)), props);
  let lk = null; // the Link session's last report: {beat, bpm, peers, at}
  const app = { link: null, wall: '', syphon: '', blackout: false, learning: false }; // what the app reports

  /* ---- LIVE panel, under Vybra's readout: what is on air at a glance. Its buttons are clickable and MIDI-learnable */
  add('style', document.head, { textContent: `
    main { grid-template-columns: 210px minmax(0, 1fr); }
    /* the left bar: one block per thing the DJ plugs in, each with its state (a coloured dot) and its control right there */
    #live { display: flex; flex-direction: column; gap: 22px; width: 100%; }
    #live > span { display: flex; flex-direction: column; gap: 8px; }
    #live b { font-size: 13px; line-height: 1.3; display: flex; gap: 8px; align-items: baseline; }
    #live b::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #30d158; box-shadow: 0 0 6px #30d15899; transform: translateY(-1px); }
    #live b.warn { color: #ffb340; } #live b.warn::before { background: #ffb340; box-shadow: 0 0 6px #ffb34099; }
    #live b.bad { color: #ff5f57; } #live b.bad::before { background: #ff5f57; box-shadow: 0 0 6px #ff5f5799; }
    #live b.off { color: var(--c-sec); } #live b.off::before { background: #ffffff33; box-shadow: none; }
    #live .meter { width: 100%; height: 6px; }
    #lvInput { height: 38px; font-size: 13px; }
    #live .keys { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    #live .keys button { height: 46px; border-radius: 11px; font-size: 13px; letter-spacing: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center;
      gap: 2px; padding: 0 12px; text-align: left; }
    #live .keys button small { font-size: 10px; opacity: .6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    #live .keys button.on { background: var(--lit); color: #000; }
    #live > span > button { height: 34px; border-radius: 9px; font-size: 12px; letter-spacing: 0; }
    #live > span > button.on { background: var(--lit); color: #000; }
    .lv-dots { display: flex; gap: 6px; }
    .lv-dots i { width: 100%; height: 6px; border-radius: 3px; background: var(--incasso); box-shadow: var(--incasso-ombra); transition: background .25s, box-shadow .25s; }
    .lv-dots i.on { background: #fff; box-shadow: 0 0 8px #ffffffa0; transition: none; }
    .lv-dots i.on:first-child { background: #ff3b30; box-shadow: 0 0 8px #ff3b30a0; }
    .lv-inst { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
    .lv-inst i { font: 500 9px/1 "Familjen Grotesk", sans-serif; letter-spacing: .08em; font-style: normal; color: var(--c-muted); padding: 4px 5px 3px; border-radius: 5px; background: var(--incasso); box-shadow: var(--incasso-ombra); transition: color .2s, background .2s; }
    .lv-inst i.on { color: #000; background: #fff; transition: none; }
    .lv-inst i:last-child { min-width: 30px; text-align: center; }
    .lv-inst.lv-ins2 i:last-child { min-width: 0; }
    .lv-inst i.half { color: #fff; background: #ffffff38; }
    .lv-tap { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1fr; gap: 4px; margin-top: 4px; }
    #live .lv-tap button { height: 26px; border-radius: 7px; font-size: 11px; letter-spacing: .04em; padding: 0; }
    #live .lv-tap button.on { background: var(--lit); color: #000; }
    header .sub { display: none; }
    header { position: relative; }
    /* Vybra's READY/LIVE pill only means "a source is on": the tally below means the outputs are on air */
    #pill { display: none; }
    /* the outputs are always the full rectangle, a round plate included: the preview isn't cut to a circle */
    #frame.round { border-radius: 28px; } #frame.round #plate { border-radius: 16px; }
    /* over the middle of the plate, level with the title */
    #lvAir { position: absolute; left: calc(234px + (100% - 234px) / 2); top: 50%; translate: -50% -50%; display: flex; align-items: center; gap: 7px; padding: 7px 12px 6px 10px; border-radius: 8px; background: #ff3b30; color: #fff;
      font-weight: 600; font-size: 12px; line-height: 1; letter-spacing: .1em; box-shadow: 0 0 0 1px #ff3b3040, 0 0 18px #ff3b3059; transition: opacity .35s, transform .35s; }
    #lvAir::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: lvAir 1.6s ease-in-out infinite; }
    #lvAir.off { opacity: 0; transform: translateY(-3px); pointer-events: none; }
    @media (max-width: 860px) and (orientation: portrait) { #lvAir { left: auto; right: 0; translate: 0 -50%; } }
    @keyframes lvAir { 50% { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { #lvAir::before { animation: none; } }
    /* only what a set needs. Hidden, not removed: Vybra's engine still writes to these. The scene decides the look (no plate/poster switch);
       no analysis readings but the level, no other sources than the mixer, no poster, no recording */
    #viewSeg, .readout > span:has(#rNote, #rHz, #rMode, #rTim), #recBtn, #poster { display: none; }
    #lvBlack { flex: 1; height: 48px; border-radius: 999px; font-weight: 600; font-size: 15px; }
    #lvBlack.on { background: #ff3b30; color: #fff; box-shadow: none; }
    #lvDeck .lbl button { height: 26px; padding: 0 12px; border-radius: 8px; font-size: 11px; }
    #lvDeck .lbl button.on { background: #fff; color: #000; }
    #lvDeck .lbl div { display: flex; gap: 6px; }
    #lvSettings { margin-top: auto; align-self: flex-start; width: 34px; padding: 0; height: 34px; border-radius: 9px; font-size: 12px; letter-spacing: 0; background: none; box-shadow: inset 0 0 0 1px #ffffff1f; color: var(--c-sec); display: flex; align-items: center; justify-content: center; gap: 7px; }
    #lvSettings svg { width: 16px; height: 16px; fill: currentColor; flex: none; }
    #live { min-height: 100%; }
    /* the preview takes the output's proportions (a 16:9 wall is a 16:9 picture, not a letterbox) */
    #frame { aspect-ratio: var(--ar, 1); width: min(100cqw, calc(100cqh * var(--ar, 1))); }
    #lvAuto { min-width: 70px; } /* the count changes; the button doesn't jump */
    #lvPads { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    #lvPads button { height: 60px; padding: 7px 8px; border-radius: 11px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
      color: #fff; font-size: 12px; text-shadow: 0 1px 2px #000; box-shadow: inset 0 0 0 1px #ffffff1f, 0 2px 4px #0000008c; }
    #lvPads i { font-style: normal; font-size: 11px; opacity: .75; }
    #lvPads span { text-align: left; font-size: 11.5px; line-height: 1.05; }
    #lvPads button { position: relative; }
    #lvPads b { position: absolute; top: 6px; right: 6px; font-size: 10px; font-weight: 600; line-height: 1; padding: 3px 5px; border-radius: 5px; background: #000000a0; text-shadow: none; }
    #lvPads b:empty { display: none; }
    #lvPads #lvAdd { background: #ffffff0a; box-shadow: inset 0 0 0 1px #ffffff2e; color: var(--c-sec); font-size: 22px; font-weight: 300; align-items: center; justify-content: center; text-shadow: none; }
    #lvMenu { position: fixed; z-index: 60; min-width: 210px; padding: 5px; border-radius: 12px; background: #1b1c1ff5; box-shadow: 0 10px 30px #000c, inset 0 0 0 1px #ffffff1c; display: flex; flex-direction: column; gap: 1px; }
    #lvMenu[hidden] { display: none; }
    #lvMenu button { height: 32px; padding: 0 10px; border-radius: 7px; font-size: 13px; letter-spacing: 0; background: none; box-shadow: none; color: #fff; display: flex; align-items: center; justify-content: space-between; }
    #lvMenu button:hover:not(:disabled), #lvMenu button:focus-visible { background: #ffffff1f; outline: none; }
    #lvMenu button:disabled { opacity: .35; }
    #lvMenu kbd { font: inherit; font-size: 11px; color: var(--c-sec); }
    #lvKeys { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; background: #000a; }
    #lvKeys[hidden] { display: none; }
    #lvKeys > div { width: min(560px, 92vw); max-height: 86vh; overflow: auto; padding: 18px 20px; border-radius: 14px; background: #1b1c1ff7; box-shadow: 0 14px 40px #000d, inset 0 0 0 1px #ffffff1c; font-size: 13px; }
    #lvKeys h3 { margin: 14px 0 6px; font-size: 11px; letter-spacing: .1em; color: var(--c-sec); font-weight: 500; }
    #lvKeys h3:first-child { margin-top: 0; }
    #lvKeys p { margin: 0; display: flex; justify-content: space-between; align-items: center; min-height: 30px; gap: 12px; }
    #lvKeys kbd, #lvKeys p button { font: inherit; font-size: 12px; min-width: 44px; height: 26px; padding: 0 8px; border-radius: 6px; background: #ffffff12; box-shadow: inset 0 0 0 1px #ffffff24; color: #fff; display: inline-grid; place-items: center; }
    #lvKeys p button.wait { box-shadow: inset 0 0 0 1px var(--c-acc, #fff); }
    #lvKeys small { display: block; margin-top: 12px; color: var(--c-sec); }
    #lvMenu hr { border: 0; height: 1px; background: #ffffff14; margin: 4px 6px; }
    .lv-rename { position: fixed; z-index: 60; font: inherit; font-size: 12px; padding: 0 8px; border-radius: 9px; border: 0; background: #000; color: #fff; box-shadow: 0 0 0 2px #fff; }
    #lvPads button.on { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px #fff; }
    #lvPads button.arm { animation: lvArm .25s steps(1) infinite; }
    @keyframes lvArm { 50% { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px #ffffff40; } }
    #lvDeck.storing #lvPads button { outline: 2px dashed #ffffffb0; outline-offset: 2px; }
    #lvDeck .maps button { height: 40px; }
    .lv-target { outline: 2px solid #ff3b30 !important; outline-offset: 3px; }
    .lv-learn :is(input[type=range], input[type=checkbox], button, .chk) { cursor: crosshair; }` });
  document.querySelector('h1').firstChild.textContent = 'Vybra Stage '; // Vybra's own logo stays
  // on air for real (a wall on an external display, or Syphon with a client watching, and no blackout): a red tally, top right
  const air = add('div', document.querySelector('header'), { id: 'lvAir', className: 'off', textContent: 'LIVE', role: 'status' });
  const panel = add('div', document.querySelector('.readout'), { id: 'live' });
  const sec = label => { const s = add('span', panel); s.append(label); return s; };
  const status = s => add('b', s, { textContent: '—' });
  const key = (parent, id, text, title, cmd) => add('button', parent, { id, title, onclick: () => L.send('cmd', cmd), innerHTML: `<span>${text}</span>` });
  // AUDIO IN: the mixer's interface, picked right here (the Audio input menu does the same), how it is, and its level
  const sIn = sec(t('AUDIO IN'));
  const inSel = add('select', sIn, { id: 'lvInput', title: t('The audio interface that carries the mixer’s booth or rec out') });
  inSel.setAttribute('aria-label', t('Audio input'));
  const rIn = status(sIn);
  $('rLvl').closest('.readout > span').style.display = 'none'; sIn.append($('rLvl').parentElement); // Vybra's level meter, moved: it keeps driving it
  // BEAT: Ableton Link's tempo, and the bar's four beats lighting up (the one in red)
  const sLink = sec(t('BEAT')), rLink = status(sLink), dots = add('span', sLink, { className: 'lv-dots', innerHTML: '<i></i><i></i><i></i><i></i>' });
  // what is heard in the mix, lit as it plays: kick, snare or clap, hats, bass, and the note the figure follows
  const inst = add('span', sLink, { className: 'lv-inst', title: t('What Vybra Stage hears in the mix'), innerHTML: `<i>${t('KICK')}</i><i>${t('SNARE')}</i><i>${t('HATS')}</i><i>${t('BASS')}</i><i>—</i>` }), instOn = [0, 0, 0, 0];
  // and the instruments, recognised in the sound (YAMNet, looks.js): lit while they play, half lit while they are faint
  const INST = [['voice', 'VOICE'], ['synth', 'SYNTH'], ['keys', 'KEYS'], ['guitar', 'GUITAR'], ['strings', 'STRINGS'], ['brass', 'BRASS']];
  const ins2 = add('span', sLink, { className: 'lv-inst lv-ins2', title: t('The instruments recognised in the mix, once a second'), innerHTML: INST.map(([, l]) => `<i>${t(l)}</i>`).join('') }), ins2On = INST.map(() => '');
  function instruments() {
    const au = stage.au; if (!au) return;
    const v = [au.kick > .5, au.snare > .5, au.hat > .5, au.bass > .55];
    for (let i = 0; i < 4; i++) if (v[i] !== instOn[i]) { instOn[i] = v[i]; inst.children[i].classList.toggle('on', v[i]); }
    const n = amp > 0 ? noteName() : '—';
    if (inst.lastChild.textContent !== n) inst.lastChild.textContent = n;
    INST.forEach(([k], i) => {
      const x = au.inst?.[k] || 0, c = x > .3 ? 'on' : x > .1 ? 'half' : '';
      if (c !== ins2On[i]) { ins2On[i] = c; ins2.children[i].className = c; }
    });
  }
  // the tempo by hand: TAP (four taps or more), half or double the tempo heard, and "1": the beat just played starts the bar
  const tapRow = add('span', sLink, { className: 'lv-tap', innerHTML: `<button id="lvTap" title="${t('Tap the tempo: four taps or more')}">TAP</button><button id="lvHalf" title="${t('Half the tempo heard')}">÷2</button><button id="lvDouble" title="${t('Double the tempo heard')}">×2</button><button id="lvOne" title="${t('The bar starts here: press it on the one')}">1</button>` });
  let barSet = 0;
  const oneNow = () => { const ck = clock(); if (!ck) return; const r = Math.round(ck.beat(performance.now())); bar -= ((r % 4) + 4) % 4; barSet = performance.now(); downs.fill(0); };
  let tapT = 0;
  $('lvTap').onpointerdown = () => {
    const n = stage.tempo?.tap(performance.now()); $('lvTap').textContent = n < 4 ? '•'.repeat(n) : 'TAP';
    clearTimeout(tapT); tapT = setTimeout(() => { $('lvTap').textContent = 'TAP'; }, 2100); // the taps count again after a pause
  };
  $('lvHalf').onclick = () => stage.tempo?.scale(.5);
  $('lvDouble').onclick = () => stage.tempo?.scale(2);
  $('lvOne').onclick = oneNow;
  // with no "1" pressed, the bar follows the music: a bass line (the note the figure follows) tends to change on the bar's first
  // beat. Changes that land on a beat are counted by the beat's place in the bar; one place well ahead of the rest becomes the one
  const downs = new Float32Array(4);
  let downNote = -1;
  function downbeat(ck, t) {
    if (barSet || amp <= 0 || note === downNote) return;
    downNote = note;
    if (note < 0) return;
    const x = ck.beat(t), r = Math.round(x);
    if (Math.abs(x - r) > .2) return;
    for (let i = 0; i < 4; i++) downs[i] *= .97;
    downs[((r % 4) + 4) % 4] += 1;
    const best = downs.indexOf(Math.max(...downs)), rest = [...downs].sort((a, b) => b - a)[1];
    if (best && downs[best] > 6 && downs[best] > 1.8 * Math.max(rest, downs[0])) { bar -= best; downs.fill(0); }
  }
  // OUTPUT: what is on air, and the two outputs as switches that say where they go
  const sOut = sec(t('OUTPUT')), rOut = status(sOut), keys = add('div', sOut, { className: 'keys' });
  const kWall = key(keys, 'lvWall', 'Wall', t('Wall output (⌘E)'), 'wall'), kSy = key(keys, 'lvSyphon', 'Syphon', t('Syphon output for Resolume, MadMapper…'), 'syphon');
  const wallSub = add('small', kWall), sySub = add('small', kSy);
  kWall.setAttribute('aria-label', 'Wall'); kSy.setAttribute('aria-label', 'Syphon');
  // MIDI: the controller and its mappings, and learning new ones
  const sMidi = sec('MIDI'), rMidi = status(sMidi);
  const kLearn = key(sMidi, 'lvLearn', 'MIDI learn', t('Click a control, then move a knob (⌘L)'), 'learn');
  // the settings (language, the tour) are one click away, under everything else
  add('button', panel, { id: 'lvSettings', innerHTML: `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M13.35 6.34 L15.05 6.56 L15.05 9.44 L13.35 9.66 L12.96 10.60 L14.01 11.97 L11.97 14.01 L10.60 12.96 L9.66 13.35 L9.44 15.05 L6.56 15.05 L6.34 13.35 L5.40 12.96 L4.03 14.01 L1.99 11.97 L3.04 10.60 L2.65 9.66 L0.95 9.44 L0.95 6.56 L2.65 6.34 L3.04 5.40 L1.99 4.03 L4.03 1.99 L5.40 3.04 L6.34 2.65 L6.56 0.95 L9.44 0.95 L9.66 2.65 L10.60 3.04 L11.97 1.99 L14.01 4.03 L12.96 5.40 Z M8 5.6 A2.4 2.4 0 1 0 8 10.4 A2.4 2.4 0 1 0 8 5.6 Z"/></svg>`, title: t('Settings') + ' · ' + t('Language and tour (⌘,)'), ariaLabel: t('Settings'), onclick: () => stage.settings?.() });
  // blackout is the button that must never be hunted for: it takes the main action's place, bottom right
  const kBlack = key(panel, 'lvBlack', 'Blackout', t('Fade the outputs to black and back (⌘B)'), 'blackout');
  document.querySelector('footer .bar').append(kBlack);
  const show = (el, text, cls = '') => { if (el.textContent !== text) el.textContent = text; if (el.className !== cls) el.className = cls; };
  const on = (el, v) => el.classList.toggle('on', !!v);

  /* ---- audio input: the chosen device (the mixer's booth/rec out). Choosing it starts listening; unplugged, it comes back by itself */
  let inputId = get('vybraLive.input') || '', devs = [], track = null, heardAt = 0;
  const md = navigator.mediaDevices, gum = md.getUserMedia.bind(md);
  async function listInputs() {
    devs = (await md.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'default');
    sendInputs();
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
  // the Audio input menu and the panel's list show the same inputs, with the same one chosen
  function sendInputs() {
    L.send('devices', devs.map(d => ({ deviceId: d.deviceId, label: d.label, selected: d.deviceId === inputId })));
    const opts = [['', t(devs.length ? 'Choose the mixer…' : 'No inputs: allow the microphone')], ...devs.map(d => [d.deviceId, d.label || t('Input') + ' ' + d.deviceId.slice(0, 6)])];
    if (inputId && !devs.some(d => d.deviceId === inputId)) opts.push([inputId, t('Chosen input (unplugged)')]);
    const html = opts.map(([v, t]) => `<option value="${v}"${v ? '' : ' disabled'}>${t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}</option>`).join('');
    if (inSel.dataset.html !== html) { inSel.innerHTML = html; inSel.dataset.html = html; }
    inSel.value = inputId;
  }
  // not listInputs(): it would see the stream still opening and open a second one, left running under the next source
  inSel.onchange = () => { inputId = inSel.value; put('vybraLive.input', inputId); setSource('mic'); sendInputs(); };
  md.addEventListener('devicechange', listInputs);
  // input names only show once the microphone is allowed: ask now, so the Audio input menu is ready before the set
  gum({ audio: true }).then(st => st.getTracks().forEach(t => t.stop())).catch(() => { }).finally(listInputs);
  L.on('input', id => { inputId = id; put('vybraLive.input', id); inSel.value = id; setSource('mic'); });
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

  // scene changes morph instead of cutting: the faders glide to the new scene (ease in and out) so the figure and the motion change
  // smoothly; what can't glide (colour map, material, plate shape) dissolves: the last picture is kept and leaves over the new
  // one while the sand finds its new lines. Both reach the wall, Syphon and the control screen
  // with a beat (Link's or the music's) both take one bar, so the change breathes with the music; without it 1.6 s
  const ease = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  // the beat: Ableton Link's when a DJ app shares it, else the tempo heard in the music (looks.js); null when neither is known.
  // beat(now) is the beats counted, with the fraction; the two objects are reused, the clock is asked several times a frame
  // bar: where the bar starts, in beats (the DJ's "1", or what the bass line says, below), for either clock
  let bar = 0;
  const LINK = { link: true, bpm: 0, beat: () => lk.beat + (Date.now() - lk.at) / 60000 * lk.bpm + bar }, HEARD = { link: false, bpm: 0, beat: n => stage.tempo.beat(n) + bar };
  const clock = stage.clock = () => {
    if (lk?.peers && lk.bpm > 0) { LINK.bpm = lk.bpm; return LINK; }
    if (stage.tempo?.locked()) { HEARD.bpm = stage.tempo.bpm; return HEARD; }
    return null;
  };
  const glideMs = stage.glideMs = () => { const ck = clock(); return ck && ck.bpm > 40 ? Math.min(4000, 4 * 60000 / ck.bpm) : 1600; };
  let glide = null, swap = null, snap = null, snapAt = -1e9, snapMs = 1600, P_SNAP = null, gliding = false, seed = 0;
  stage.cut = f => { const g = swap; swap = () => { g?.(); f(); }; }; // a change that dissolves: it happens right after the next picture is kept
  function keep(W, H) { // the picture just drawn, into a texture (a GPU copy)
    if (snap?.w !== W || snap?.h !== H) { if (snap) gl.deleteTexture(snap.t); snap = { t: texture(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), w: W, h: H }; }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, snap.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
    snapAt = performance.now(); snapMs = Math.max(900, glideMs()); seed = Math.random() * 100;
  }
  function dissolve(a, W, H) {
    if (stage.morph) return stage.morph(snap.t, 1 - a, W, H, seed); // looks.js: the old picture leaves through a soft front
    P_SNAP ||= prog(FULL_VS, '#version 300 es\nprecision mediump float; in vec2 v; uniform sampler2D uT; uniform float uA; out vec4 o; void main() { o = vec4(texture(uT, vec2(v.x, 1. - v.y)).rgb, uA); }');
    gl.useProgram(P_SNAP.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, snap.t); gl.uniform1i(P_SNAP.u.uT, 0); gl.uniform1f(P_SNAP.u.uA, a);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(noVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  }
  function glideStep(t) {
    const e = ease(Math.min(1, (t - glide.t0) / glide.ms));
    gliding = true;
    for (const k in glide.to) { const el = $(k); if (!el) continue; const was = el.value; el.value = glide.from[k] + (glide.to[k] - glide.from[k]) * e; if (el.value !== was) fire(el); }
    gliding = false;
    if (e >= 1) glide = null;
  }
  // a fader moved by hand (or by a MIDI knob) during a glide is the DJ's: the glide lets go of it
  document.addEventListener('input', e => { if (glide && !gliding) delete glide.to[e.target.id]; }, true);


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
    const [W, H] = outSize() || [cv.width, cv.width];
    (stage.render || stage.plate)(W, H);
    const sa = 1 - Math.min(1, (performance.now() - snapAt) / snapMs);
    if (sa > .003) dissolve(sa, W, H);
    if (swap) { keep(W, H); const f = swap; swap = null; stage.cutting = true; try { f(); } finally { stage.cutting = false; } } // the new colour or shape shows from the next picture, under this one
    if (fade > .001) blackLayer();
    syphonOut(W, H);
    if (wall) wall.cx.drawImage(glc, 0, 0);
    // the control screen shows the output's picture in the output's proportions (Vybra's canvas is square: its height follows here)
    if (W / H !== shownAr) { shownAr = W / H; $('frame').style.setProperty('--ar', shownAr); }
    const cw = cv.width, ch = Math.round(cw * cv.clientHeight / Math.max(1, cv.clientWidth)) || cw;
    if (cv.height !== ch) cv.height = ch;
    const k = Math.min(cw / W, ch / H);
    cx2.fillStyle = '#000'; cx2.fillRect(0, 0, cw, ch);
    cx2.drawImage(glc, (cw - W * k) / 2, (ch - H * k) / 2, W * k, H * k);
  };
  let shownAr = 1;
  // the GPU reset (driver crash, eGPU unplugged): a fresh page brings everything back, the wall and Syphon included
  glc.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 300));


  /* ---- the deck: what a DJ touches during a set. The visual on top (⌘1–6), its eight presets under it (keys 1–8), then that
     visual's few controls (visuals.js). Each visual has its own presets: the plate's are colour, material, shape and faders */
  const sc = (map, soft, noise, zoom, flow, smear, cx, shape = 'square', mat = 'sabbia') =>
    ({ name: map === 'originale' ? MAT[mat].name : MAPS[map].name, shape, mat, plate: MAT[mat].plate, grain: MAT[mat].grain, map, cx, soft, noise, zoom, flow, smear });
  const SLIDERS = ['cx', 'soft', 'noise', 'zoom', 'flow', 'smear'];
  const plateDefaults = () => [sc('originale', 0, 6, 100, 0, 0, 45), sc('fuoco', 70, 40, 180, 60, 0, 45), sc('elettrico', 85, 35, 160, 70, 10, 60), sc('notte', 75, 40, 170, 50, 0, 40, 'circle'),
    sc('ambra', 95, 30, 130, 85, 0, 55, 'circle'), sc('static', 60, 45, 220, 30, 70, 70), sc('oranje', 80, 40, 150, 60, 20, 50, 'circle'), sc('mono', 55, 50, 200, 30, 0, 80)];
  const presets = {}; // per visual, eight to start with (up to 32); a visual not in here yet starts from visuals.js's defaults
  try { Object.assign(presets, JSON.parse(get('vybraLive.presets') || '{}')); } catch { }
  if (!presets.chladni) { // before the visuals there were only the plate's eight scenes: they become the plate's presets
    const d = plateDefaults(); let old = [];
    try { old = JSON.parse(get('vybraLive.scenes') || '[]'); } catch { }
    old.forEach((s, i) => { if (s && i < 8 && (!s.vis || s.vis === 'chladni')) d[i] = s; });
    presets.chladni = d;
  }
  let picked = {}; // the preset each visual is on
  try { picked = JSON.parse(get('vybraLive.picked') || '{}'); } catch { }
  const cat = () => stage.cat?.() || 'chladni';
  const listOf = c => presets[c] ||= JSON.parse(JSON.stringify(stage.defaults?.[c] || plateDefaults())), list = () => listOf(cat());
  const persistP = () => put('vybraLive.presets', JSON.stringify(presets));
  let armed = null, storing = false; // armed: { c, i }, the preset that lands on the next beat
  // Auto: the next preset every 16 bars (a phrase in dance music), on the downbeat when Link gives the beat, else every 30 s
  const PHRASE = 16, AUTO_MS = 30000;
  let auto = get('vybraLive.auto') === '1', autoFrom = -1, autoAt = performance.now(), autoLeft = PHRASE; // autoFrom: the Link beat the phrase began on

  const aside = document.querySelector('aside'), cards = [...aside.querySelectorAll('details.card')];
  const deck = document.createElement('details');
  deck.className = 'card'; deck.id = 'lvDeck'; deck.open = true;
  deck.innerHTML = `<summary>Live</summary><div class="body"><div class="row" id="lvPresetRow"><div class="lbl"><span>${t('Presets · keys 1–8')}</span>
    <div><button id="lvAuto" title="${t('Next preset every 16 bars, on the downbeat (Link’s, or the tempo heard in the music; with neither, every 30 seconds), and right on a drop, when the kick comes back after a break. Picking a preset restarts the count')}">Auto</button>
    <button id="lvStore" title="${t('Save the look on screen into a preset: press Save, then the preset (or Shift-click it)')}">${t('Save')}</button>
    <button id="lvKeysBtn" title="${t('Every shortcut, and the keys you can change (?)')}" aria-label="${t('Shortcuts')}">?</button></div></div>
    <div id="lvPads"></div></div></div>`;
  aside.prepend(deck);
  const body = deck.lastChild, padsEl = $('lvPads');
  body.append($('sens').closest('.row'));
  // Vybra's own cards go: what the stage needs of them is in the Live card (visuals.js moves the plate's controls into it)
  cards.forEach(c => c.style.display = 'none');
  $('hint').textContent = t('Choose the mixer under AUDIO IN');
  // a file dropped on the plate would switch the source away from the mixer mid-set (and must not open in the window either)
  for (const ev of ['dragover', 'drop']) document.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); }, true);

  // the pads: this visual's presets (up to 32) and a + that adds the look on screen as a new one. The first eight answer to keys
  // 1–8; any preset can have a key of its own, which brings it back from any visual. A right-click (or ctrl-click) opens its menu
  const MAXP = 32;
  let pads = [];
  const KEYS = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '␣', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '\'', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', Backquote: '`' };
  const keyName = c => !c ? '' : KEYS[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
  const padName = s => t(stage.pad?.(s)?.name || s.name);
  function paint() {
    const ps = list(), on = picked[cat()] ?? -1, arm = armed?.c === cat() ? armed.i : -1;
    if (pads.length !== ps.length || !$('lvAdd') !== ps.length >= MAXP) {
      padsEl.innerHTML = ps.map((_, i) => `<button id="lvScene${i + 1}"><i></i><span></span><b></b></button>`).join('')
        + (ps.length < MAXP ? `<button id="lvAdd" title="${t('New preset: the look on screen')}" aria-label="${t('New preset')}">+</button>` : '');
      pads = [...padsEl.querySelectorAll('button:not(#lvAdd)')];
    }
    pads.forEach((b, i) => {
      const s = ps[i];
      const look = stage.pad?.(s) || { name: s.name, c: MAPS[s.map]?.c || [s.plate, s.grain] };
      const name = t(look.name), keys = [i < 8 && i + 1, keyName(s.key)].filter(Boolean).join(' · ');
      b.style.background = `linear-gradient(180deg, transparent 40%, #000a), linear-gradient(90deg, ${look.c.join(', ')})`;
      const [ni, nm, nk] = b.children;
      if (nm.textContent !== name) nm.textContent = name;
      ni.textContent = i < 8 ? i + 1 : ''; nk.textContent = keyName(s.key);
      b.setAttribute('aria-label', `${t('Preset')} ${i + 1}: ${name}`);
      b.title = t('{name}: key {n}. Right-click to rename, set a shortcut, move or delete. Shift-click saves the look on screen here', { name, n: keys || '—' });
      b.classList.toggle('on', i === on); b.classList.toggle('arm', i === arm);
    });
    deck.classList.toggle('storing', storing); $('lvStore').classList.toggle('on', storing);
  }
  stage.paint = () => paint();
  stage.onCat = () => { if (armed?.c !== cat()) armed = null; paint(); }; // another visual: its own presets on the pads
  const fire = el => el.dispatchEvent(new Event('input', { bubbles: true }));
  const pick = (id, v) => $(id).querySelector(`[data-v="${v}"]`)?.click();
  // a preset of visual c (this one unless a shortcut says otherwise): another visual comes in live, and what the plate can't glide
  // then is set at once, as the plate isn't on screen yet
  const atOnce = f => { stage.cutting = true; try { f(); } finally { stage.cutting = false; } };
  function recall(i, c = cat()) {
    const s = listOf(c)[i];
    armed = null;
    if (!s) return paint();
    const switching = c !== cat();
    picked[c] = i; put('vybraLive.picked', JSON.stringify(picked));
    glide = { t0: performance.now(), ms: glideMs(), from: {}, to: {} };
    if (c === 'chladni') {
      if (s.shape !== S.shape || s.mat !== S.mat || s.map !== S.map || s.plate !== S.plate || s.grain !== S.grain) (switching ? atOnce : stage.cut)(() => {
        if (s.shape !== S.shape) pick('shapeSeg', s.shape);
        if (s.mat !== S.mat) pick('matSeg', s.mat);
        for (const [k, id] of [['plate', 'cPlate'], ['grain', 'cGrain']]) if (s[k] !== S[k]) { $(id).value = s[k]; fire($(id)); }
        if (s.map !== S.map) pick('mapSeg', s.map);
      });
      for (const k of SLIDERS) if (s[k] !== undefined && s[k] !== S[k]) { glide.from[k] = S[k]; glide.to[k] = s[k]; }
    }
    // the visual's own settings and the FX: what can't glide changes under the morph, the rest glides
    const x = stage.plan?.(s);
    if (x) {
      for (const [id, [a, b]] of Object.entries(x.glide)) { glide.from[id] = a; glide.to[id] = b; }
      if (x.swap) stage.cut(x.swap);
      x.now?.();
    }
    if (!Object.keys(glide.to).length) glide = null;
    paint();
  }
  // the look on screen, as a preset (a renamed preset keeps its name, and its shortcut)
  const lookNow = was => ({
    ...(cat() === 'chladni'
      ? { name: S.map === 'originale' ? MAT[S.mat].name : MAPS[S.map].name, shape: S.shape, mat: S.mat, plate: S.plate, grain: S.grain, map: S.map, ...Object.fromEntries(SLIDERS.map(k => [k, S[k]])), ...stage.save?.() }
      : { name: was?.name || cat(), ...stage.save?.() }),
    ...(was?.custom ? { name: was.name, custom: true } : {}), ...(was?.key ? { key: was.key } : {}),
  });
  const keepPicked = () => put('vybraLive.picked', JSON.stringify(picked));
  function go(i, store, c = cat()) {
    if (store && c === cat()) {
      const ps = list();
      ps[i] = lookNow(ps[i]);
      persistP(); storing = false; picked[c] = i; keepPicked(); paint(); say(t('Saved into preset {n}.', { n: i + 1 })); return;
    }
    autoFrom = -1; autoAt = performance.now(); // a preset picked by hand starts a new phrase
    if (clock()) { armed = { c, i }; paint(); } else recall(i, c); // with a beat (Link's or the music's) the change lands on the next one, like a cue
  }
  function addPreset() {
    const ps = list();
    if (ps.length >= MAXP) return;
    const s = lookNow();
    if (cat() !== 'chladni') Object.assign(s, { name: `${t('Preset')} ${ps.length + 1}`, custom: true });
    ps.push(s); picked[cat()] = ps.length - 1; persistP(); keepPicked(); paint(); say(t('New preset {n}: the look on screen.', { n: ps.length }));
  }
  padsEl.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'lvAdd') return addPreset();
    go(pads.indexOf(b), storing || e.shiftKey);
  };

  /* ---- a pad's menu */
  const menu = document.createElement('div');
  menu.id = 'lvMenu'; menu.hidden = true; menu.setAttribute('role', 'menu'); document.body.append(menu);
  let menuAt = -1, capturing = null; // capturing: the preset waiting for its key, { c, i }
  function openMenu(i, x, y) {
    const ps = list(); menuAt = i;
    const items = [['rename', 'Rename…'], ['key', 'Shortcut…', keyName(ps[i].key)], ['save', 'Save the look on screen here'], '-', ['dup', 'Duplicate', '', ps.length < MAXP],
      ['left', 'Move left', '', i > 0], ['right', 'Move right', '', i < ps.length - 1], '-', ['del', 'Delete', '', ps.length > 1]];
    menu.innerHTML = items.map(m => m === '-' ? '<hr>' : `<button role="menuitem" data-k="${m[0]}"${m[3] === false ? ' disabled' : ''}><span>${t(m[1])}</span><kbd>${m[2] || ''}</kbd></button>`).join('');
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; menu.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
    menu.querySelector('button:not(:disabled)')?.focus();
  }
  const closeMenu = () => { menu.hidden = true; };
  padsEl.addEventListener('contextmenu', e => {
    const b = e.target.closest('button');
    if (!b || b.id === 'lvAdd') return;
    e.preventDefault(); openMenu(pads.indexOf(b), e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); }, true);
  menu.addEventListener('keydown', e => {
    const bs = [...menu.querySelectorAll('button:not(:disabled)')], k = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); }
  });
  menu.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) { closeMenu(); act(k, menuAt); } };
  function act(k, i) {
    const c = cat(), ps = list(), s = ps[i], name = padName(s);
    const move = (from, to) => { const p = picked[c]; picked[c] = p === from ? to : p === to ? from : p; [ps[from], ps[to]] = [ps[to], ps[from]]; };
    if (k === 'rename') return rename(i);
    if (k === 'key') { capturing = { c, i }; say(t('Press a key for “{name}”. Esc cancels, Backspace removes the shortcut.', { name })); return paint(); }
    if (k === 'save') return go(i, true);
    if (k === 'dup') { ps.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(s)), key: undefined, name: `${name} 2`, custom: true }); if (picked[c] > i) picked[c]++; }
    if (k === 'left') move(i, i - 1);
    if (k === 'right') move(i, i + 1);
    if (k === 'del') {
      if (!confirm(t('Delete the preset “{name}”?', { name }))) return;
      ps.splice(i, 1); picked[c] = picked[c] === i ? undefined : picked[c] > i ? picked[c] - 1 : picked[c];
      if (armed?.c === c) armed = null;
    }
    persistP(); keepPicked(); paint();
  }
  // a name typed over the pad: Enter keeps it, Esc doesn't
  function rename(i) {
    const s = list()[i], b = pads[i], r = b.getBoundingClientRect(), inp = document.createElement('input');
    inp.className = 'lv-rename'; inp.maxLength = 32; inp.value = padName(s); inp.setAttribute('aria-label', t('Preset name'));
    Object.assign(inp.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    document.body.append(inp); inp.focus(); inp.select();
    let over = false;
    const done = keep => {
      if (over) return; over = true;
      const v = inp.value.trim();
      if (keep && v) { s.name = v; s.custom = true; persistP(); }
      inp.remove(); paint();
    };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); };
    inp.onblur = () => done(true);
  }
  // a key for a preset: any key but 1–8 (the first eight presets'), Esc, Tab and the modifiers; taken from any preset that had it
  function takeKey(e) {
    const s = listOf(capturing.c)[capturing.i];
    e.preventDefault(); e.stopImmediatePropagation();
    if (/^(Shift|Meta|Alt|Control|OS|CapsLock)/.test(e.code)) return;
    capturing = null;
    if (!s) return say('');
    if (e.code === 'Escape') return say('');
    if (e.code === 'Backspace' || e.code === 'Delete') { delete s.key; persistP(); paint(); return say(t('“{name}” has no shortcut now.', { name: padName(s) })); }
    if (/^Digit[1-8]$/.test(e.code) || e.code === 'Tab' || e.metaKey || e.ctrlKey) return say(t('{key} is taken: keys 1–8 pick the first eight presets, ⌘ keys are the menu’s.', { key: keyName(e.code) }));
    const act = actFor(e.code);
    if (act) return say(t('{key} is {what}’s: change it in the shortcuts list (?) first.', { key: keyName(e.code), what: t(act[1]) }));
    for (const ps of Object.values(presets)) for (const p of ps) if (p?.key === e.code) delete p.key;
    s.key = e.code; persistP(); paint();
    say(t('{key} → “{name}”, from any visual.', { key: keyName(e.code), name: padName(s) }));
  }
  const nextScene = () => recall(((picked[cat()] ?? -1) + 1) % list().length);
  const prevScene = () => recall(((picked[cat()] ?? 0) - 1 + list().length) % list().length);
  /* ---- shortcuts that do something on stage, each on a key you can change (kept in vybraLive.keys). A preset's own key wins */
  const fxKey = f => () => $(`v-fx-${f}-on`)?.click();
  const ACTS = [['prev', 'Previous preset', 'ArrowLeft', prevScene], ['next', 'Next preset', 'ArrowRight', nextScene],
    ['auto', 'Auto on and off', 'Digit0', () => $('lvAuto').click()], ['save', 'Save into a preset', 'KeyS', () => $('lvStore').click()],
    ['tap', 'Tap the tempo', 'KeyT', () => $('lvTap').onpointerdown()], ['one', 'The bar starts here', 'KeyD', () => oneNow()],
    ['mirror', 'Mirror', 'KeyM', fxKey('mirror')], ['radial', 'Radial', 'KeyK', fxKey('radial')], ['ascii', 'ASCII', 'KeyA', fxKey('ascii')],
    ['blobs', 'Blob tracking', 'KeyB', fxKey('blobs')], ['black', 'Blackout', 'KeyX', () => $('lvBlack').click()]];
  let actKeys = {};
  try { actKeys = JSON.parse(get('vybraLive.keys') || '{}'); } catch { }
  const keyOf = id => id in actKeys ? actKeys[id] : ACTS.find(a => a[0] === id)[2];
  const actFor = code => ACTS.find(a => keyOf(a[0]) === code);
  const keysEl = Object.assign(document.createElement('div'), { id: 'lvKeys', hidden: true });
  keysEl.setAttribute('role', 'dialog'); keysEl.setAttribute('aria-label', t('Shortcuts')); document.body.append(keysEl);
  let rebinding = null;
  function showKeys() {
    const row = (what, k) => `<p><span>${what}</span><kbd>${k}</kbd></p>`;
    const own = Object.entries(presets).flatMap(([c, ps]) => (ps || []).filter(p => p?.key).map(p => row(`${padName(p).replace(/[<&]/g, x => x === '<' ? '&lt;' : '&amp;')} <small style="display:inline;margin:0">· ${t(c === 'chladni' ? 'Chladni' : stage.looks?.[c]?.name || c)}</small>`, keyName(p.key))));
    keysEl.innerHTML = `<div><h3>${t('ON STAGE · CLICK A KEY TO CHANGE IT')}</h3>` +
      ACTS.map(([id, what]) => `<p><span>${t(what)}</span><button data-k="${id}" class="${rebinding === id ? 'wait' : ''}">${rebinding === id ? t('press a key') : keyName(keyOf(id)) || '—'}</button></p>`).join('') +
      `<h3>${t('PRESETS')}</h3>` + row(t('The first eight presets of this visual'), '1–8') + row(t('Save into one of them'), '⇧ 1–8') + row(t('Another visual'), '⌘ 1–6') +
      (own.length ? `<h3>${t('PRESETS WITH THEIR OWN KEY')}</h3>` + own.join('') : '') +
      `<h3>${t('THE APP')}</h3>` + row('Blackout', '⌘B') + row(t('Wall output'), '⌘E') + row('MIDI learn', '⌘L') + row(t('Settings…'), '⌘,') + row(t('This list'), '?') +
      `<small>${t('Backspace while a key waits takes the key away; Esc leaves it as it was.')}</small></div>`;
    keysEl.hidden = false;
  }
  const closeKeys = () => { keysEl.hidden = true; rebinding = null; };
  keysEl.onclick = e => { const b = e.target.closest('button[data-k]'); if (b) { rebinding = b.dataset.k; showKeys(); } else if (e.target === keysEl) closeKeys(); };
  $('lvKeysBtn').onclick = showKeys;
  function rebind(e) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (/^(Shift|Meta|Alt|Control|OS|CapsLock)/.test(e.code)) return;
    const id = rebinding; rebinding = null;
    if (e.code === 'Escape') return showKeys();
    if (/^Digit[1-8]$/.test(e.code) || e.code === 'Tab' || e.metaKey || e.ctrlKey) { say(t('{key} is taken: keys 1–8 pick the first eight presets, ⌘ keys are the menu’s.', { key: keyName(e.code) })); return showKeys(); }
    const code = e.code === 'Backspace' || e.code === 'Delete' ? '' : e.code;
    if (code) { for (const a of ACTS) if (a[0] !== id && keyOf(a[0]) === code) actKeys[a[0]] = ''; for (const ps of Object.values(presets)) for (const p of ps || []) if (p?.key === code) delete p.key; persistP(); paint(); }
    actKeys[id] = code; put('vybraLive.keys', JSON.stringify(actKeys)); showKeys();
  }
  $('lvAuto').onclick = () => { auto = !auto; put('vybraLive.auto', auto ? '1' : ''); autoFrom = -1; autoAt = performance.now(); autoLeft = PHRASE; render(); };
  $('lvStore').onclick = () => { storing = !storing; paint(); say(storing ? t('Now tap the preset to save the look on screen into.') : ''); };
  // 1–8: a preset of this visual; ⌘1–6: another visual; Shift: save. A preset's own key: this visual's first, then any other's
  document.addEventListener('keydown', e => {
    if (capturing) return takeKey(e);
    if (rebinding) return rebind(e);
    if (!keysEl.hidden) { if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); closeKeys(); } return; }
    if (e.key === '?' && !e.target.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea')) { e.preventDefault(); return showKeys(); }
    if (!menu.hidden) { if (e.key === 'Escape') { e.preventDefault(); closeMenu(); } return; }
    if (e.ctrlKey || e.altKey || e.target.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
    const n = /^Digit([1-8])$/.exec(e.code);
    if (n) {
      e.preventDefault();
      if (e.metaKey) { const c = stage.cats?.[n[1] - 1]; if (c) stage.setCat(c); return; }
      if (n[1] <= list().length) go(n[1] - 1, storing || e.shiftKey);
      return;
    }
    if (e.metaKey || e.repeat) return;
    for (const c of [cat(), ...Object.keys(presets).filter(x => x !== cat())]) {
      const i = presets[c]?.findIndex(s => s?.key === e.code) ?? -1;
      if (i >= 0) { e.preventDefault(); e.stopPropagation(); go(i, c === cat() && (storing || e.shiftKey), c); return; }
    }
    const a = !e.shiftKey && actFor(e.code);
    if (a && !(/^Arrow/.test(e.code) && e.target.matches?.('input[type=range]'))) { e.preventDefault(); e.stopPropagation(); a[3](); } // a focused fader keeps its arrows
  }, true);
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
    if (el && sel(el)) { mark(el); hint(t('Now move a knob, fader or pad for {name}', { name: nameOf(el) }), 6e4); }
  }, true);
  L.on('learn', v => {
    if (v === 'clear') { maps = {}; put('vybraLive.midi', '{}'); hint(t('MIDI mappings forgotten')); return; }
    learning = v; document.body.classList.toggle('lv-learn', v); if (!v) { mark(null); hint(''); } else hint(t('Click a control, then move a knob, fader or pad'), 6e4);
  });
  const last = {};
  function onMidi({ data: [st, n, v] }) {
    const t = st & 0xF0;
    if (t !== 0xB0 && t !== 0x90) return;
    const key = (t === 0xB0 ? 'cc:' : 'note:') + (st & 15) + ':' + n;
    if (learning && target) {
      maps[key] = sel(target); put('vybraLive.midi', JSON.stringify(maps));
      hint(tr('{what} {n} (ch {ch}) → {name}. Click the next control, or ⌘L to finish', { what: t === 0xB0 ? 'CC' : 'Note', n, ch: (st & 15) + 1, name: nameOf(target) }), 8000); mark(null); return;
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
    if (S.src && S.src !== 'mic') show(rIn, t('{src}: not the mixer', { src: t({ file: 'Track', tone: 'Test tone', yt: 'YouTube' }[S.src] || S.src) }), 'warn');
    else if (S.src !== 'mic') show(rIn, t(chosen ? 'not listening: choose it again' : 'Choose the mixer above (or in the Audio input menu)'), 'warn');
    else if (!track || track.readyState !== 'live') show(rIn, t('lost: plug it back in'), 'bad');
    else if (inputId && track.getSettings().deviceId !== inputId) show(rIn, t('not found: listening to {name}', { name: track.label }), 'warn');
    else if (now - heardAt > 4000) show(rIn, t('no signal: check the booth/rec out'), 'warn');
    else show(rIn, t('listening'));
    const lk = app.link, heard = stage.tempo?.locked() && t('{bpm} BPM · heard in the music', { bpm: Math.round(stage.tempo.bpm) });
    show(rLink, lk?.peers ? `${lk.bpm.toFixed(1)} BPM · ${lk.peers} ${t(lk.peers > 1 ? 'peers' : 'peer')}` : heard || (!lk ? t('Link unavailable') : !lk.on ? t('Link off') : t('no Link peers: turn on Link in the DJ software')), lk?.peers || heard ? '' : 'off');
    const o = [app.wall && 'Wall: ' + t(app.wall), app.syphon && `Syphon ${pw && sy.clients ? pw + '×' + ph + ' ' : ''}· ${t(app.syphon)}`].filter(Boolean);
    show(rOut, app.blackout ? 'BLACKOUT' : o.length ? o.join('\n') : t('off: press Wall or Syphon'), app.blackout ? 'bad' : o.length ? '' : 'warn');
    rOut.style.whiteSpace = 'pre-line';
    show(wallSub, !app.wall ? t('off') : /preview/.test(app.wall) ? t('preview window') : app.wall.split(' · ')[0]);
    show(sySub, t(!app.syphon ? 'off' : sy.clients ? 'sending' : 'no client yet'));
    const n = Object.keys(maps).length;
    show($('lvAuto'), auto ? `Auto · ${autoLeft}` : 'Auto', auto ? 'on' : '');
    show(rMidi, note && now < noteUntil ? note : `${midiIn.length ? midiIn.join(', ') : t('no controller')} · ${t('{n} mapped', { n })}`, learning ? 'warn' : midiIn.length ? '' : 'off');
    air.classList.toggle('off', !(((app.wall && !/preview/.test(app.wall)) || /sending/.test(app.syphon)) && !app.blackout));
    on(kWall, app.wall); on(kSy, app.syphon); on(kLearn, app.learning); on(kBlack, app.blackout);
  }

  /* ---- every frame: outputs, blackout fade, Link beats; the panel a few times a second */
  let lastBeat = -1, lastLink = null, t0 = performance.now(), fr = 0, rate = 1 / 60, lastKickB = -1, lastKickT = 0, kickSeen = 0;
  // a kick heard in the music since the last beat (the kick band's own hits: Link's beats don't count), caught as it happens
  const kickSince = () => { const k = kickSeen; kickSeen = 0; return k; };
  L.on('link', d => { lk = d; });
  (function tick(t) {
    const dt = Math.min(.1, (t - t0) / 1000 || 0); t0 = t;
    if (wall?.w.closed) { wall = null; dirty = true; }
    dirty = true; // full frame rate: flow, grain and glow keep moving
    rate += ((dt || rate) - rate) * .05; fastScreen = rate < .012;
    if (glide) glideStep(t);
    if (fade !== fadeTo) fade = fadeTo > fade ? Math.min(fadeTo, fade + dt * 2) : Math.max(fadeTo, fade - dt * 2);
    if (amp > 0) heardAt = t;
    if (stage.fast?.hit[0]) kickSeen = 1;
    const ck = clock();
    if (ck) {
      downbeat(ck, t);
      const b = Math.floor(ck.beat(t));
      if (ck.link !== lastLink || b < lastBeat - 4) { lastBeat = -1; autoFrom = -1; } // another clock (or the heard one re-locked): count afresh
      lastLink = ck.link;
      if (lastBeat >= 0 && b > lastBeat) {
        if (ck.link) kick = Math.max(kick, b % 4 ? .6 : 1); // Link's beats make the sand jump; the music's own kicks already do
        [...dots.children].forEach((d, i) => d.classList.toggle('on', i === b % 4));
        setTimeout(() => dots.children[b % 4].classList.remove('on'), 120); // a flash: the transition fades it
        // a drop: the kick back after a break, four bars and 6 s or more without it (a fill's gap is shorter). With Auto on, the
        // next preset lands right on it
        if (lastKickB < 0) { lastKickB = b; lastKickT = t; }
        const quiet = b - lastKickB, gap = t - lastKickT;
        if (kickSince()) { lastKickB = b; lastKickT = t; }
        const drop = quiet >= 16 && gap >= 6000 && b === lastKickB;
        if (auto && drop) { autoFrom = b; armed = null; nextScene(); }
        else if (auto && b % 4 === 0) { // phrases start and end on a downbeat
          if (autoFrom < 0) autoFrom = b;
          else if (b - autoFrom >= PHRASE * 4) { autoFrom = b; armed = null; nextScene(); }
        }
        if (armed) recall(armed.i, armed.c);
        autoLeft = autoFrom < 0 ? PHRASE : PHRASE - Math.floor((b - autoFrom) / 4);
      }
      lastBeat = b; autoAt = t; // if Link drops out, the 30 s count starts from there
    } else {
      if (lastBeat >= 0) for (const d of dots.children) d.classList.remove('on');
      lastBeat = -1; lastLink = null; autoFrom = -1; if (armed) recall(armed.i, armed.c);
      if (auto) { if (t - autoAt >= AUTO_MS) { autoAt = t; nextScene(); } autoLeft = Math.ceil((AUTO_MS - (t - autoAt)) / 1000) + 's'; }
    }
    instruments();
    if (++fr % 15 === 0) render();
    requestAnimationFrame(tick);
  })(performance.now());
  render();
})();
