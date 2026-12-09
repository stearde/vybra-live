// The tour: shown at the first launch, and from Help › Vybra Stage tour. A light that moves over the real controls, one step at a time,
// each with a small animation of what the control does. Injected after live.js.
(() => {
  const L = window.vybraLive;
  if (!L || window.__vybraTour) return;
  window.__vybraTour = true;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };

  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
    #tour { position: fixed; inset: 0; z-index: 1000; font-family: "Familjen Grotesk", sans-serif; transition: opacity .35s; }
    #tour[hidden] { display: none; }
    #tourSpot { position: fixed; border-radius: 18px; box-shadow: 0 0 0 200vmax #030304cc, 0 0 0 2px #ffffff40, 0 0 40px 4px #ffffff14;
      transition: top .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)), left .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)), width .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)), height .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)); pointer-events: none; }
    #tourCard { position: fixed; width: 360px; padding: 24px; border-radius: 22px; background: #141416; border: 1px solid #ffffff17;
      box-shadow: 0 30px 80px -20px #000, inset 0 1px 0 #ffffff12; color: var(--c-primary, #fff);
      transition: top .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)), left .6s var(--ease-out, cubic-bezier(.2, .8, .2, 1)); }
    #tourCard .in { transition: opacity .25s, transform .25s; }
    #tourCard .in.out { opacity: 0; transform: translateY(6px); }
    #tourCard .n { font-size: 11px; letter-spacing: .1em; color: var(--c-muted, #888); }
    #tourCard h2 { margin: 10px 0 10px; font-size: 30px; line-height: .92; font-weight: 600; letter-spacing: -.025em; }
    #tourCard p { margin: 0; font-size: 14px; line-height: 1.45; color: var(--c-sec, #bbb); }
    #tourCard kbd { font: 500 12px "Familjen Grotesk", sans-serif; padding: 1px 6px; border-radius: 6px; background: #ffffff14; color: #fff; }
    #tourCard .demo { height: 112px; margin: 18px 0 20px; border-radius: 14px; background: #0b0b0c; box-shadow: inset 0 1px 3px #000, inset 0 0 0 1px #ffffff0d;
      position: relative; overflow: hidden; display: grid; place-items: center; }
    #tourCard .foot { display: flex; align-items: center; gap: 10px; }
    #tourCard .dots { display: flex; gap: 5px; flex: 1; }
    #tourCard .dots i { width: 6px; height: 6px; border-radius: 50%; background: #ffffff26; transition: background .3s, width .3s; }
    #tourCard .dots i.on { width: 18px; border-radius: 3px; background: #fff; }
    #tourCard button { height: 40px; border-radius: 999px; padding: 0 16px; font-size: 14px; }
    #tourBack { background: none; box-shadow: none; color: var(--c-sec, #bbb); }
    #tourNext { padding: 0 22px; font-weight: 600; color: #2b2d30; text-shadow: 0 1px 0 #ffffffb3; border: 2px solid transparent;
      background: linear-gradient(180deg, #ffffff 0%, #eceef0 55%, #d6d9dd 100%) padding-box, linear-gradient(180deg, #fff 0%, #c9ccd0 100%) border-box;
      box-shadow: inset 0 1px 1px #fff, inset 0 -3px 6px #00000026, 0 10px 20px -10px #000; }
    #tourSkip { position: absolute; top: 16px; right: 16px; height: 28px !important; padding: 0 10px !important; font-size: 12px !important; background: none; box-shadow: none; color: var(--c-muted, #888); }

    /* the demos */
    .td-wave path { stroke-dasharray: 40; animation: tdDraw 2.4s ease-in-out infinite; }
    @keyframes tdDraw { 0% { stroke-dashoffset: 40; } 55%, 100% { stroke-dashoffset: 0; } }
    .td-flow { display: flex; align-items: center; gap: 0; width: 100%; padding: 0 16px; box-sizing: border-box; }
    .td-flow b { flex: none; padding: 8px 10px; border-radius: 9px; background: #1d1d20; box-shadow: inset 0 0 0 1px #ffffff14; font-size: 11px; font-weight: 500; letter-spacing: .04em; text-align: center; line-height: 1.2; color: #ddd; }
    .td-flow span { flex: 1; height: 2px; background: #ffffff1f; position: relative; overflow: hidden; }
    .td-flow span::after { content: ""; position: absolute; top: -1px; width: 14px; height: 4px; border-radius: 2px; background: #fff; animation: tdSig 1.2s linear infinite; }
    .td-flow span + b + span::after { animation-delay: .6s; }
    @keyframes tdSig { from { left: -14px; } to { left: 100%; } }
    .td-wall { display: flex; align-items: flex-end; gap: 18px; }
    .td-wall .mac { width: 46px; height: 30px; border-radius: 4px; background: #1d1d20; box-shadow: inset 0 0 0 1px #ffffff1f; }
    .td-wall .led { width: 170px; height: 62px; border-radius: 4px; background: linear-gradient(90deg, #03061a, #1426d9, #7b3cff, #ff2d4b, #ffd2c2); animation: tdOn 2.4s ease-in-out infinite; }
    @keyframes tdOn { 0%, 15% { filter: brightness(0); } 45%, 100% { filter: brightness(1); } }
    .td-beats { display: flex; gap: 14px; }
    .td-beats i { width: 18px; height: 18px; border-radius: 50%; background: #ffffff1f; animation: tdBeat 1.875s steps(1) infinite; }
    .td-beats i:first-child { width: 26px; height: 26px; }
    .td-beats i:nth-child(2) { animation-delay: .469s; } .td-beats i:nth-child(3) { animation-delay: .938s; } .td-beats i:nth-child(4) { animation-delay: 1.406s; }
    @keyframes tdBeat { 0% { background: #fff; box-shadow: 0 0 18px #fff8; } 25% { background: #ffffff1f; box-shadow: none; } }
    .td-bars { display: grid; grid-template-columns: repeat(16, 12px); gap: 4px; }
    .td-bars i { height: 30px; border-radius: 3px; background: #ffffff17; animation: tdBar 4.8s steps(1) infinite; }
    ${Array.from({ length: 16 }, (_, i) => `.td-bars i:nth-child(${i + 1}) { animation-delay: ${(i * .25).toFixed(2)}s; }`).join(' ')}
    @keyframes tdBar { 0% { background: #fff; } ${(100 * (4.8 - 0.8) / 4.8).toFixed(1)}%, 100% { background: #ffffff17; } }
    .td-bars + em { position: absolute; bottom: 12px; font: 500 11px "Familjen Grotesk", sans-serif; letter-spacing: .1em; color: var(--c-muted, #888); font-style: normal; }
    .td-black { width: 200px; height: 70px; border-radius: 4px; background: linear-gradient(90deg, #050200, #4a0800, #e2320a, #ff7a2a, #f7ead9); position: relative; }
    .td-black::after { content: ""; position: absolute; inset: 0; background: #000; animation: tdBlack 3s ease-in-out infinite; }
    @keyframes tdBlack { 0%, 20% { opacity: 0; } 40%, 60% { opacity: 1; } 80%, 100% { opacity: 0; } }
    .td-knob { display: flex; align-items: center; gap: 16px; font: 500 12px "Familjen Grotesk", sans-serif; color: #ddd; }
    .td-knob i { width: 46px; height: 46px; border-radius: 50%; background: radial-gradient(circle at 50% 35%, #4a4c52, #1c1d20); box-shadow: inset 0 0 0 1px #ffffff26, 0 4px 8px #000; position: relative; animation: tdKnob 2.4s ease-in-out infinite alternate; }
    .td-knob i::after { content: ""; position: absolute; left: 50%; top: 5px; width: 3px; height: 13px; margin-left: -1.5px; border-radius: 2px; background: #fff; }
    @keyframes tdKnob { from { transform: rotate(-130deg); } to { transform: rotate(130deg); } }
    .td-knob span { padding: 6px 10px; border-radius: 8px; background: #1d1d20; box-shadow: inset 0 0 0 1px #ffffff14; }
    .td-sliders { display: grid; gap: 12px; width: 220px; }
    .td-sliders i { height: 4px; border-radius: 2px; background: #ffffff1f; position: relative; }
    .td-sliders i::after { content: ""; position: absolute; top: -6px; width: 16px; height: 16px; border-radius: 50%; background: #ddd; animation: tdSlide 3s ease-in-out infinite alternate; }
    .td-sliders i:nth-child(2)::after { animation-delay: -1s; } .td-sliders i:nth-child(3)::after { animation-delay: -2s; }
    @keyframes tdSlide { from { left: 0; } to { left: calc(100% - 16px); } }
    body.tour-pads #lvPads button { animation: tdPad 3.2s steps(1) infinite; }
    ${Array.from({ length: 8 }, (_, i) => `body.tour-pads #lvPads button:nth-child(${i + 1}) { animation-delay: ${(i * .4).toFixed(1)}s; }`).join(' ')}
    @keyframes tdPad { 0% { box-shadow: 0 0 0 2px var(--c-bg, #000), 0 0 0 4px #fff; } 12.5% { box-shadow: inset 0 0 0 1px #ffffff1f, 0 2px 4px #0000008c; } }
    @media (prefers-reduced-motion: reduce) { #tour *, #tour *::after, body.tour-pads #lvPads button { animation: none !important; transition: none !important; } }
  ` }));

  const wave = '<svg class="td-wave" viewBox="0 0 24 24" width="120" height="120" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M2 12c2.5-6 4.5-6 7 0s4.5 6 7 0 4.5-6 6 0"/></svg>';
  const t = window.__t || (s => s), T = (title, text) => ({ title: t(title), text: t(text) });
  const STEPS = [
    { ...T('Your set, on the wall', 'Vybra Stage listens to the music of your set and draws it live on the LED wall. A two-minute tour.'), demo: wave },
    { at: ['#live > span:first-child'], ...T('Plug in the mixer', 'Send the mixer’s booth or rec out into your audio interface, then pick it under <b>AUDIO IN</b> on the left. The level bar moves when the music arrives.'),
      demo: `<div class="td-flow"><b>MIXER<br>booth out</b><span></span><b>AUDIO<br>INTERFACE</b><span></span><b>MAC</b></div>` },
    { at: ['#lvWall', '#lvSyphon'], ...T('Light the wall', '<b>Wall</b> <kbd>⌘E</kbd> fills the LED processor’s screen. <b>Syphon</b> sends the picture to Resolume, MadMapper or VDMX.'),
      demo: '<div class="td-wall"><div class="mac"></div><div class="led"></div></div>' },
    { at: ['#live > span:nth-child(2)'], ...T('Follow the beat', 'Turn on <b>Ableton Link</b> in rekordbox, Serato, Traktor or djay: the changes land on the beat. Without it Vybra Stage finds the tempo in the music by itself, and lights up what it hears: kick, snare, hats, bass.'),
      demo: '<div class="td-beats"><i></i><i></i><i></i><i></i></div>' },
    { at: ['#vsCat'], ...T('Pick a visual', '<b>Chladni</b>, <b>Particles</b>, <b>Nebula</b>, <b>3D</b>, <b>Mosaic</b> or <b>Video</b>. Click one or press <kbd>⌘1</kbd>–<kbd>⌘6</kbd>: it morphs in.') },
    { at: ['#lvPads', '#lvPresetRow .lbl'], body: 'tour-pads', ...T('Change the look', 'Every visual has its presets: tap one or press <kbd>1</kbd>–<kbd>8</kbd>. With a beat it changes on the next one. <b>+</b> keeps the look on screen as a new preset; right-click a preset to rename it, move it or give it a key of its own.') },
    { at: ['#lvAuto'], ...T('Let it run', '<b>Auto</b> moves to the next preset every 16 bars, right on the downbeat, while you mix. The button counts the bars left.'),
      demo: '<div class="td-bars">' + '<i></i>'.repeat(16) + '</div><em>' + t('16 BARS → NEXT PRESET') + '</em>' },
    { at: ['.vs-body:not([hidden])'], ...T('Make it yours', 'A few controls for the visual right here, the rest under <b>More settings</b>. <b>Add…</b> loads your own clips, pictures and 3D models (GLB, glTF, OBJ, FBX); a preset remembers which one.'),
      demo: '<div class="td-sliders"><i></i><i></i><i></i></div>' },
    { at: ['#lvFx'], ...T('Effects on top', '<b>Mirror</b>, <b>Radial mirror</b>, <b>ASCII</b> and <b>Blob tracking</b> work over any visual, and move with the music. Switch one on to see its settings.') },
    { at: ['#lvBlack'], ...T('Blackout', 'One press fades the wall and Syphon to black, one more brings them back. Also <kbd>⌘B</kbd>.'),
      demo: '<div class="td-black"></div>' },
    { at: ['#lvLearn'], ...T('Your controller', 'Press <b>MIDI learn</b>, click a preset, a visual, a fader or Blackout, then move a knob or hit a pad on your controller. Press it again when you’re done.'),
      demo: '<div class="td-knob"><i></i><span>CC 21 → Glow</span></div>' },
    { ...T('Ready', 'That’s all. The tour is in <b>Settings</b> and in <b>Help › Vybra Stage tour</b> whenever you need it.'), demo: wave, last: true },
  ];

  const root = Object.assign(document.createElement('div'), { id: 'tour', hidden: true });
  root.innerHTML = `<div id="tourSpot"></div><div id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourTitle">
    <button id="tourSkip">${t('Skip')}</button><div class="in"><div class="n"></div><h2 id="tourTitle"></h2><p></p><div class="demo"></div></div>
    <div class="foot"><div class="dots">${'<i></i>'.repeat(STEPS.length)}</div><button id="tourBack">${t('Back')}</button><button id="tourNext">${t('Next')}</button></div></div>`;
  document.body.append(root);
  const $t = s => root.querySelector(s), spot = $t('#tourSpot'), card = $t('#tourCard'), inner = $t('.in');
  let step = 0, swap = 0;

  // the light covers every element of the step, with some air; a step with nothing to point at dims the whole screen
  function place() {
    const s = STEPS[step], els = (s.at || []).map(q => document.querySelector(q)).filter(Boolean);
    els[0]?.scrollIntoView({ block: 'nearest' });
    const W = innerWidth, H = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    if (!els.length) {
      Object.assign(spot.style, { left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px' });
      Object.assign(card.style, { left: (W - cw) / 2 + 'px', top: (H - ch) / 2 + 'px' });
      return;
    }
    const r = els.map(e => e.getBoundingClientRect()), pad = 10;
    const x = Math.min(...r.map(b => b.left)) - pad, y = Math.min(...r.map(b => b.top)) - pad, x2 = Math.max(...r.map(b => b.right)) + pad, y2 = Math.max(...r.map(b => b.bottom)) + pad;
    Object.assign(spot.style, { left: x + 'px', top: y + 'px', width: x2 - x + 'px', height: y2 - y + 'px' });
    // the card goes on the side with more room, level with the light, always on screen
    const left = x2 + 24 + cw < W ? x2 + 24 : x - 24 - cw > 0 ? x - 24 - cw : (W - cw) / 2;
    const top = Math.min(H - ch - 16, Math.max(16, (y + y2) / 2 - ch / 2));
    Object.assign(card.style, { left: left + 'px', top: top + 'px' });
  }
  function fill(i) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    const s = STEPS[step];
    document.body.classList.toggle('tour-pads', s.body === 'tour-pads');
    $t('.n').textContent = `${String(step + 1).padStart(2, '0')} / ${String(STEPS.length).padStart(2, '0')}`;
    $t('h2').textContent = s.title; $t('p').innerHTML = s.text;
    const demo = $t('.demo'); demo.innerHTML = s.demo || ''; demo.hidden = !s.demo;
    $t('#tourBack').style.visibility = step ? '' : 'hidden';
    $t('#tourNext').textContent = t(s.last ? 'Start' : 'Next');
    [...$t('.dots').children].forEach((d, k) => d.classList.toggle('on', k === step));
    place(); $t('#tourNext').focus();
  }
  // the text fades out, the light moves, the new text fades in
  function show(i) {
    inner.classList.add('out'); clearTimeout(swap);
    swap = setTimeout(() => { fill(i); inner.classList.remove('out'); }, 180);
  }
  // in place before it shows: no flash of an empty card in a corner
  function open() { $('lvDeck').open = true; root.style.opacity = 0; root.hidden = false; fill(0); requestAnimationFrame(() => root.style.opacity = 1); }
  function close() { root.hidden = true; document.body.classList.remove('tour-pads'); put('vybraLive.tour', 'done'); }
  $t('#tourNext').onclick = () => STEPS[step].last ? close() : show(step + 1);
  $t('#tourBack').onclick = () => show(step - 1);
  $t('#tourSkip').onclick = close;
  document.addEventListener('keydown', e => {
    if (root.hidden) return;
    e.stopImmediatePropagation(); // the scene keys and Vybra's own keys wait until the tour is closed
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); $t('#tourNext').click(); }
    else if (e.key === 'ArrowLeft') show(step - 1);
  }, true);
  addEventListener('resize', () => root.hidden || place());
  L.on('tour', open);

  /* ---- settings: the language (also asked at the very first launch, before the tour) and the tour. ⌘, or the button on the left */
  const set = Object.assign(document.createElement('div'), { id: 'lvSet', hidden: true });
  set.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="lvSetT"><h2 id="lvSetT"></h2><p></p>
    <div class="langs"><button data-v="en">English</button><button data-v="it">Italiano</button></div>
    <div class="acts"><button id="lvSetTour">${t('Show the tour')}</button><button id="lvSetDone">${t('Done')}</button></div></div>`;
  document.body.append(set);
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
    #lvSet { position: fixed; inset: 0; z-index: 1001; display: grid; place-items: center; background: #030304d9; font-family: "Familjen Grotesk", sans-serif; }
    #lvSet[hidden] { display: none; }
    #lvSet .box { width: 380px; padding: 28px; border-radius: 22px; background: #141416; border: 1px solid #ffffff17; box-shadow: 0 30px 80px -20px #000, inset 0 1px 0 #ffffff12; }
    #lvSet h2 { margin: 0 0 8px; font-size: 30px; line-height: .92; font-weight: 600; letter-spacing: -.025em; }
    #lvSet p { margin: 0 0 18px; font-size: 14px; color: var(--c-sec, #bbb); }
    #lvSet .langs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    #lvSet .langs button { height: 52px; border-radius: 13px; font-size: 15px; letter-spacing: 0; }
    #lvSet .langs button.on { background: var(--lit); color: #000; }
    #lvSet .acts { display: flex; gap: 8px; margin-top: 22px; }
    #lvSet .acts button { flex: 1; height: 40px; border-radius: 999px; font-size: 14px; letter-spacing: 0; }
    #lvSet.first .acts { display: none; }` }));
  const lang = window.__lang || '';
  function settings(first) {
    set.classList.toggle('first', first);
    set.querySelector('h2').textContent = first ? 'Vybra Stage' : t('Settings');
    set.querySelector('p').textContent = first ? 'Choose the language · Scegli la lingua' : t('Language');
    for (const b of set.querySelectorAll('.langs button')) b.classList.toggle('on', b.dataset.v === lang);
    set.hidden = false; set.querySelector(first ? '.langs button' : '#lvSetDone').focus();
  }
  // a new language reloads the page in it (a second's blink; the wall, Syphon and the input come back by themselves)
  set.querySelector('.langs').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (!v) return; if (v === lang) { set.hidden = true; return; } L.send('lang', v); };
  $t2('#lvSetDone').onclick = () => { set.hidden = true; };
  $t2('#lvSetTour').onclick = () => { set.hidden = true; open(); };
  function $t2(q) { return set.querySelector(q); }
  document.addEventListener('keydown', e => {
    if (set.hidden) return;
    e.stopImmediatePropagation(); // presets and visuals wait until it's closed
    if (e.key === 'Escape' && !set.classList.contains('first')) set.hidden = true;
  }, true);
  window.__stage.settings = () => settings(false);
  L.on('settings', () => settings(false));
  if (!lang) settings(true); // the very first launch: the language first, then (after the reload in it) the tour
  else if (get('vybraLive.tour') !== 'done') setTimeout(open, 600);
})();
