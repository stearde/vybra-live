// Injected after looks.js: the visual on top of the Live card (⌘1–6), each with its own presets (keys 1–8, live.js) and its own few
// controls, more of them folded under "More settings"; the FX card (common to all), the media library, and what a preset keeps.
// The drawing itself is in looks.js.
(() => {
  const L = window.vybraLive, ST = window.__stage, t = window.__t || (s => s);
  if (!L || !ST?.looks || window.__vybraVisuals) return;
  window.__vybraVisuals = true;
  const { looks, fx, media } = ST;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const CATS = ['chladni', 'particles', 'nebula', 'shape3d', 'mosaic', 'video'], FXS = ['mirror', 'radial', 'ascii', 'blobs'];
  const NAMES = { chladni: 'Chladni', ...Object.fromEntries(Object.entries(looks).map(([k, l]) => [k, l.name])) };

  /* ---- the values: every visual's settings and every FX, kept between launches */
  const defaults = specs => Object.fromEntries(specs.map(([k, , , def]) => [k, def]));
  const CV = { vis: 'chladni', cats: {}, fx: {} };
  for (const c of CATS.slice(1)) CV.cats[c] = defaults(looks[c].ctl);
  for (const f of FXS) CV.fx[f] = { on: false, ...defaults(fx[f].ctl) };
  try { const s = JSON.parse(get('vybraLive.visual') || '{}'); if (CATS.includes(s.vis)) CV.vis = s.vis; for (const g of ['cats', 'fx']) for (const k in s[g] || {}) if (CV[g][k]) Object.assign(CV[g][k], s[g][k]); } catch { }
  const clean = o => JSON.parse(JSON.stringify(o, (k, v) => k.startsWith('_') ? undefined : v)); // drop what the looks keep for themselves
  let saveT = 0;
  const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => put('vybraLive.visual', JSON.stringify(clean(CV))), 300); };

  /* ---- controls. Ids follow Vybra's (MIDI learn finds them): v-<visual>-<setting>, v-fx-<fx>-<setting> */
  add('style', `
    #vsCat { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    #vsCat button { height: 44px; border-radius: 11px; font-size: 13px; letter-spacing: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; padding: 0 11px; }
    #vsCat button i { font-style: normal; font-size: 10px; opacity: .55; }
    #vsCat button.on { background: var(--lit); color: #000; }
    .vs-body { display: flex; flex-direction: column; gap: 18px; }
    .vs-body[hidden], .vs-fx[hidden] { display: none; }
    .vs-body .seg, .vs-fx .seg { display: flex; flex-wrap: wrap; }
    .vs-body .seg button, .vs-fx .seg button { flex: 1 1 auto; min-width: 0; padding: 0 8px; font-size: 12px; }
    .vs-more > summary { cursor: pointer; list-style: none; font-size: 12px; color: var(--c-sec); display: flex; align-items: center; gap: 6px; padding: 2px 0; }
    .vs-more > summary::-webkit-details-marker { display: none; }
    .vs-more > summary::before { content: "+"; width: 16px; height: 16px; border-radius: 5px; display: grid; place-items: center; background: #ffffff14; font-size: 12px; }
    .vs-more[open] > summary::before { content: "–"; }
    .vs-more > div { display: flex; flex-direction: column; gap: 18px; padding-top: 16px; }
    .vs-row-media { display: grid; grid-template-columns: 1fr auto auto; gap: 6px; align-items: center; }
    .vs-row-media button { height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; letter-spacing: 0; }
    .vs-hint { font-size: 12px; color: #ffb340; }
    .vs-hint:empty { display: none; }
    #vsFxKeys { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    #vsFxKeys button { height: 40px; border-radius: 11px; font-size: 13px; letter-spacing: 0; }
    #vsFxKeys button.on { background: var(--lit); color: #000; }
    .vs-fx { display: flex; flex-direction: column; gap: 14px; padding-top: 6px; }
    .vs-fx > b { font-size: 11px; letter-spacing: .1em; color: var(--c-sec); font-weight: 500; }
    .maps.vs-pal { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .maps.vs-pal button { height: 32px; }
    .maps.vs-pal button.src { background: #ffffff14 !important; font-size: 11px; color: #fff; letter-spacing: 0; }`);
  function add(tag, text) { const e = document.createElement(tag); e.textContent = text; document.head.append(e); }
  const el = (html) => { const tp = document.createElement('template'); tp.innerHTML = html.trim(); return tp.content.firstElementChild; };
  const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

  const refresh = [], anims = []; // what to redraw when the media library changes; the animation lists, when a model changes or loads
  // what only changes how a look behaves, not what is on screen: set at once, never dissolved
  const QUIET = new Set(['figure', 'jump', 'blend', 'tempo', 'change', 'order', 'land', 'every', 'sync']);
  function control(spec, vals, id, onChange) {
    const [k, label0, kind, , a, b, unit] = spec, label = t(label0), cid = `${id}-${k}`, done = () => { persist(); onChange?.(); };
    // a change by hand: faders and animations move at once; a palette or a shape that can morph morphs; anything else dissolves
    const set = (v, show) => {
      if (kind === 'range' || kind === 'anim' || vals[k] === v || QUIET.has(k)) { vals[k] = v; return done(); }
      if (ST.morphs(id.slice(2), k, kind, vals[k], v)) { ST.morphSet(vals, k, v); return done(); }
      dirty = true; ST.cut(() => { vals[k] = v; done(); show?.(); });
    };
    if (kind === 'range') {
      const row = el(`<div class="row"><div class="lbl"><span>${label}</span><output id="${cid}V"></output></div><input type="range" id="${cid}" min="${a}" max="${b}" step="1"></div>`);
      const inp = row.querySelector('input'), out = row.querySelector('output'), show = () => { setR(inp, vals[k]); out.textContent = Math.round(vals[k]) + (unit || ''); };
      inp.addEventListener('input', () => { set(+inp.value); show(); }); show();
      return { row, sync: show };
    }
    if (kind === 'seg') {
      const row = el(`<div class="row"><div class="lbl"><span>${label}</span></div><div class="seg" id="${cid}" role="group" aria-label="${label}">${a.map(([v, tx]) => `<button data-v="${v}">${t(tx)}</button>`).join('')}</div></div>`);
      const seg = row.querySelector('.seg'), show = () => { for (const btn of seg.children) btn.classList.toggle('on', btn.dataset.v === String(vals[k])); };
      seg.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v !== undefined) { set(v, show); show(); } }; show();
      return { row, sync: show };
    }
    if (kind === 'pal') {
      const opts = [...(a ? [['source', 'Original']] : []), ...Object.entries(ST.pals).map(([v, p]) => [v, p.name])];
      const row = el(`<div class="row"><div class="lbl"><span>${label}</span><output></output></div><div class="maps vs-pal" id="${cid}" role="group" aria-label="${label}">${opts.map(([v, tx]) => `<button data-v="${v}" title="${t(tx)}" aria-label="${t(tx)}"${v === 'source' ? ' class="src"' : ''}>${v === 'source' ? t(tx) : ''}</button>`).join('')}</div></div>`);
      const box = row.querySelector('.maps'), out = row.querySelector('output');
      for (const btn of box.children) if (btn.dataset.v !== 'source') btn.style.background = `linear-gradient(90deg, ${ST.pals[btn.dataset.v].c.join(', ')})`;
      const show = () => { for (const btn of box.children) btn.classList.toggle('on', btn.dataset.v === vals[k]); out.textContent = t(vals[k] === 'source' ? 'Original' : ST.pals[vals[k]]?.name || ''); };
      box.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) { set(v, show); show(); } }; show();
      return { row, sync: show };
    }
    if (kind === 'media') { // a list of the library's items of this kind, with Add… and Remove
      const row = el(`<div class="row"><div class="lbl"><span>${label}</span></div><div class="vs-row-media"><select id="${cid}" aria-label="${label}"></select>
        <button title="${t(a === 'model' ? 'Add 3D models: GLB, glTF, OBJ, FBX' : 'Add videos or pictures')}">${t('Add…')}</button><button title="${t('Remove the selected file from the library')}">${t('Remove')}</button></div></div>`);
      const sel = row.querySelector('select'), [addB, rmB] = row.querySelectorAll('button');
      const fixed = { video: [['*', 'All clips, in turn']], visual: [['plate', 'The Chladni plate']], model: ST.models().list }[a];
      const fits = m => a === 'model' ? m.kind === 'model' : a === 'video' ? m.kind === 'video' : m.kind !== 'model';
      const show = () => {
        const opts = [...fixed.map(([v, tx]) => [v, t(tx)]), ...media.list.filter(fits).map(m => [m.id, m.name])];
        const html = opts.map(([v, tx]) => `<option value="${esc(v)}">${esc(tx)}</option>`).join('');
        if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; }
        // a value that isn't in the list (a removed file, an old setting) shows and plays the first choice instead of nothing
        if (!opts.some(([v]) => v === String(vals[k]))) vals[k] = opts[0][0];
        sel.value = vals[k];
        rmB.disabled = !media.list.some(m => m.id === sel.value);
      };
      sel.onchange = () => { set(sel.value, show); show(); };
      addB.onclick = async () => {
        const before = new Set(media.list.map(m => m.id));
        media.list = await L.media.add(a === 'model' ? 'model' : 'visual');
        const fresh = media.list.find(m => !before.has(m.id) && fits(m));
        if (fresh) set(fresh.id);
        refresh.forEach(f => f());
      };
      rmB.onclick = async () => {
        const m = media.list.find(m => m.id === sel.value);
        if (!m || !confirm(t('Remove “{name}” from Vybra Stage? Presets that use it will show something else.', { name: m.name }))) return;
        media.els[m.id]?.el.pause?.(); delete media.els[m.id];
        media.list = await L.media.remove(m.id); set(fixed[0][0]); refresh.forEach(f => f());
      };
      refresh.push(show); show();
      return { row, sync: show };
    }
    if (kind === 'anim') { // the model's own animations (a value of its number; '' its first), shown only when it has any
      const row = el(`<div class="row"><div class="lbl"><span>${label}</span></div><select id="${cid}" aria-label="${label}"></select></div>`), sel = row.querySelector('select');
      const show = () => {
        const opts = ST.anims?.(vals[a]) || [];
        row.hidden = !opts.length;
        if (!opts.length) return;
        const all = [...opts, ['none', t('Still')]], html = all.map(([v, tx]) => `<option value="${esc(v)}">${esc(tx)}</option>`).join('');
        if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; }
        sel.value = all.some(([v]) => v === String(vals[k])) ? String(vals[k]) : all[0][0];
      };
      sel.onchange = () => set(sel.value);
      anims.push(show); show();
      return { row, sync: show };
    }
  }
  // a pane: the few controls a DJ touches live, the rest folded under "More settings"
  function pane(id, mainRows, moreRows) {
    const p = el(`<div class="vs-body" id="${id}"></div>`), more = el(`<details class="vs-more"><summary>${t('More settings')}</summary><div></div></details>`);
    p.append(...mainRows); if (moreRows.length) { more.lastChild.append(...moreRows); p.append(more); }
    return p;
  }

  /* ---- the Live card: the visual first, then its presets (live.js), its controls, and the input's sensitivity */
  const deck = document.getElementById('lvDeck'), body = deck.lastChild, presetRow = $('lvPresetRow');
  const catRow = el(`<div class="row"><div class="lbl"><span>${t('Visual · ⌘1–6')}</span><output id="vsCatV"></output></div><div id="vsCat" role="group" aria-label="${t('Visual')}">${CATS.map((c, i) => `<button data-v="${c}" title="${t(NAMES[c])} (⌘${i + 1})"><span>${t(NAMES[c])}</span><i>⌘${i + 1}</i></button>`).join('')}</div></div>`);
  const hint = el('<div class="vs-hint"></div>');
  presetRow.before(catRow); presetRow.after(hint);
  const panes = {}, syncs = {}, rowOf = id => $(id).closest('.row');
  // Chladni: Vybra's own controls, moved here (their handlers and MIDI mappings keep working)
  // when the figure may change: with every note of the bass line, or on the beat (or the bar) of Link or of the tempo heard
  const FIG = { figure: get('vybraLive.figure') || 'beat' };
  const figCtl = control(['figure', 'Figure changes', 'seg', 'beat', [['note', 'Every note'], ['beat', 'On the beat'], ['bar', 'On the bar']]], FIG, 'v-chladni', () => put('vybraLive.figure', FIG.figure));
  ST.figureOn = () => FIG.figure;
  panes.chladni = pane('vs-chladni', [rowOf('mapSeg'), figCtl.row, rowOf('cx'), rowOf('soft')],
    [rowOf('shapeSeg'), rowOf('matSeg'), rowOf('flow'), rowOf('zoom'), rowOf('count'), $('freeze').closest('label')]);
  for (const c of CATS.slice(1)) {
    const main = [], more = []; syncs[c] = [];
    for (const spec of looks[c].ctl) { const x = control(spec, CV.cats[c], `v-${c}`, () => showCat()); (looks[c].main.includes(spec[0]) ? main : more).push(x.row); syncs[c].push(x.sync); }
    panes[c] = pane(`vs-${c}`, main, more);
  }
  hint.after(...CATS.map(c => panes[c]));
  for (const id of ['mapSeg', 'matSeg', 'shapeSeg']) $(id).addEventListener('click', e => {
    const b = e.target.closest('button');
    if (ST.cutting || !b || b.classList.contains('on')) return;
    e.stopImmediatePropagation(); dirty = true; ST.cut(() => b.click());
  }, true);
  body.append($('sens').closest('.row')); // the input's sensitivity counts for every visual: last
  function showCat() {
    for (const c of CATS) panes[c].hidden = c !== CV.vis;
    for (const b of $('vsCat').children) b.classList.toggle('on', b.dataset.v === CV.vis);
    $('vsCatV').textContent = t(NAMES[CV.vis]);
    hint.textContent = t(looks[CV.vis]?.hint?.(CV.cats[CV.vis]) || '');
    $('reset').style.display = CV.vis === 'chladni' || plateNeeded() ? '' : 'none'; // Reset scatters the sand: only where there is sand
    anims.forEach(f => f()); // a model's animations follow the model
  }
  ST.onModel = () => anims.forEach(f => f());
  // a change of visual: the one leaving keeps playing, live, while the new one comes in through it (xf); it lasts a bar on the beat
  let xf = null;
  function setVis(c, live) {
    if (c === CV.vis || !CATS.includes(c)) return;
    if (live && xf?.from === 'video' && c !== 'video') looks.video.stop(); // video→A→B within a bar: the clip would play on unseen
    if (live) xf = { from: CV.vis, t0: performance.now(), ms: Math.max(900, ST.glideMs?.() || 1600), seed: Math.random() * 100 };
    else if (CV.vis === 'video') looks.video.stop();
    CV.vis = c; persist(); showCat(); dirty = true;
    if (c === 'shape3d') ST.three();
    ST.onCat?.();
  }
  ST.cats = CATS; ST.cat = () => CV.vis;
  ST.setCat = c => { if (c !== CV.vis) setVis(c, true); };
  $('vsCat').onclick = e => { const c = e.target.closest('button')?.dataset.v; if (c) ST.setCat(c); };

  /* ---- the FX card: four switches, on top of any visual; an FX's own settings show while it is on */
  const fxCard = el(`<details class="card" id="lvFx" open><summary>FX</summary><div class="body"><div id="vsFxKeys"></div></div></details>`);
  deck.after(fxCard);
  const fxSync = {}, keysEl = fxCard.querySelector('#vsFxKeys');
  for (const f of FXS) {
    const v = CV.fx[f], box = el(`<div class="vs-fx" id="vs-fx-${f}"><b>${t(fx[f].name).toUpperCase()}</b></div>`);
    const key = el(`<button id="v-fx-${f}-on" aria-pressed="false">${t(fx[f].name)}</button>`);
    const syncs = [() => { key.classList.toggle('on', v.on); key.setAttribute('aria-pressed', v.on); box.hidden = !v.on; }];
    key.onclick = () => { v.on = !v.on; syncs[0](); persist(); };
    for (const spec of fx[f].ctl) { const x = control(spec, v, `v-fx-${f}`); box.append(x.row); syncs.push(x.sync); }
    keysEl.append(key); fxCard.lastChild.append(box); fxSync[f] = () => syncs.forEach(s => s()); fxSync[f]();
  }

  /* ---- drawing: the visual, its glow, then the FX in order. A look that fails falls back to the plate rather than stop the show */
  const failed = {};
  const usesPlate = c => c === 'chladni' || (c === 'mosaic' && looks.mosaic.needsPlate(CV.cats.mosaic));
  function plateNeeded() { return usesPlate(CV.vis) || (!!xf && usesPlate(xf.from)); }
  function drawVis(c, W, H) {
    const look = looks[c], v = CV.cats[c];
    if (!look || failed[c]) ST.plate(W, H);
    else try { look.draw(W, H, v); ST.sway(W, H, v); const g = (v.glow || 0) + ST.voiceGlow(v); if (g > .5) ST.glow(W, H, g); } catch (e) { failed[c] = true; console.error(`${NAMES[c]} failed:`, e); ST.plate(W, H); }
  }
  ST.render = (W, H) => {
    const now = performance.now();
    ST.listen(now);
    let x = xf && (now - xf.t0) / xf.ms;
    if (xf && (x >= 1 || xf.from === CV.vis)) { if (xf.from === 'video' && CV.vis !== 'video') looks.video.stop(); xf = null; }
    let old = null;
    if (xf) { drawVis(xf.from, W, H); old = ST.hold(W, H); }
    drawVis(CV.vis, W, H);
    if (old) ST.morph(old, x, W, H, xf.seed);
    for (const f of FXS) if (CV.fx[f].on && !failed[f]) try { fx[f].draw(W, H, CV.fx[f]); } catch (e) { failed[f] = true; console.error(`${fx[f].name} failed:`, e); }
  };
  // the sand only moves when the plate is seen
  for (const name of ['step', 'flowStep', 'buildField']) { const base = window[name]; window[name] = (...a) => plateNeeded() ? base(...a) : undefined; }

  /* ---- presets: one keeps its visual's settings and the FX. A plate preset from before the FX turns them off */
  ST.save = () => ({ vis: CV.vis, ui: clean({ cats: CV.vis === 'chladni' ? {} : { [CV.vis]: CV.cats[CV.vis] }, fx: CV.fx }) });
  ST.plan = s => {
    const vis = s.vis || 'chladni', ui = s.ui || { cats: {}, fx: {} }, swaps = [], glide = {}, other = vis !== CV.vis;
    // what changes the picture at once dissolves; faders glide; palettes and shapes morph. Another visual comes in live, and the
    // settings it arrives with are simply set (it isn't on screen yet)
    let cut = false;
    const take = (c, specs, cur, want, id, sync) => {
      let changed = false;
      for (const [k, , kind] of specs) {
        if (want[k] === undefined || want[k] === cur[k]) continue;
        const val = want[k];
        if (c === vis && other) swaps.push(() => { cur[k] = val; });
        else if (kind === 'range') { glide[`${id}-${k}`] = [cur[k], val]; continue; }
        else if (ST.morphs(c, k, kind, cur[k], val)) swaps.push(() => ST.morphSet(cur, k, val));
        else { swaps.push(() => { cur[k] = val; }); cut = true; }
        changed = true;
      }
      if (changed) swaps.push(sync);
    };
    for (const c in ui.cats || {}) if (CV.cats[c]) take(c, looks[c].ctl, CV.cats[c], ui.cats[c], `v-${c}`, () => { syncs[c].forEach(f => f()); showCat(); });
    for (const f of FXS) {
      const want = ui.fx?.[f] || { on: false };
      if (!!want.on !== CV.fx[f].on) { swaps.push(() => { CV.fx[f].on = !!want.on; }); cut = true; }
      take('fx-' + f, fx[f].ctl, CV.fx[f], want, `v-fx-${f}`, () => { });
      swaps.push(() => fxSync[f]());
    }
    swaps.push(persist);
    if (other) swaps.unshift(() => setVis(vis, !cut)); // with an FX switching too, the whole picture dissolves instead
    const all = () => swaps.forEach(f => f());
    return cut ? { swap: all, glide } : { now: all, glide };
  };
  ST.pad = s => {
    const vis = s.vis || 'chladni';
    if (vis === 'chladni') return null;
    const p = s.ui?.cats?.[vis]?.pal || CV.cats[vis].pal, c = ST.pals[p]?.c || ['#1a1a1a', '#6a6a6a', '#d0d0d0'];
    return { name: s.name || NAMES[vis], c };
  };

  /* ---- each visual's eight presets, as they come; Save replaces them */
  const P = (vis, name, vals = {}, fxv = {}) => ({
    name, vis, ui: { cats: { [vis]: { ...defaults(looks[vis].ctl), ...vals } }, fx: Object.fromEntries(FXS.map(f => [f, { ...defaults(fx[f].ctl), ...fxv[f], on: !!fxv[f] }])) },
  });
  ST.defaults = {
    particles: [
      P('particles', 'Ice sphere'),
      P('particles', 'Lava torus', { pal: 'lava', shape: 'torus', deform: 55, glow: 60, trail: 45 }),
      P('particles', 'Galaxy', { pal: 'aurora', shape: 'galaxy', count: 200, size: 25, spin: 45, glow: 70, trail: 60 }),
      P('particles', 'Rings', { pal: 'elettrico', shape: 'ring', react: 85 }, { radial: { seg: 6 } }),
      P('particles', 'Acid cube', { pal: 'acid', shape: 'cube', deform: 25, glow: 45 }, { mirror: { mode: 'quad' } }),
      P('particles', 'Bloom', { pal: 'rose', deform: 75, trail: 55, glow: 65 }, { radial: { seg: 8, spin: 30 } }),
      P('particles', 'Storm', { pal: 'mono', count: 260, size: 18, deform: 90, react: 95, glow: 40, trail: 70 }),
      P('particles', 'Tracked', { pal: 'fuoco', shape: 'torus', glow: 50 }, { blobs: { color: 'acid' } }),
    ],
    nebula: [
      P('nebula', 'Nebula'),
      P('nebula', 'Supernova', { pal: 'lava', burst: 95, length: 70, glow: 40 }),
      P('nebula', 'Aurora', { pal: 'aurora', turb: 75, speed: 25, trail: 60, glow: 30 }),
      P('nebula', 'Ice storm', { pal: 'ice', count: 160, length: 30, speed: 70, glow: 25 }),
      P('nebula', 'Kaleido', { pal: 'elettrico', glow: 30 }, { radial: { seg: 8 } }),
      P('nebula', 'Acid rain', { pal: 'acid', length: 90, turb: 20, speed: 60, glow: 25 }, { mirror: { mode: 'lr' } }),
      P('nebula', 'Terminal', { pal: 'mono', glow: 30 }, { ascii: { color: 'green', cell: 10 } }),
      P('nebula', 'Rose', { pal: 'rose', burst: 80, trail: 65, zoom: 130, glow: 35 }),
    ],
    shape3d: [
      P('shape3d', 'Wire knot'),
      P('shape3d', 'Crystal', { shape: 'ico', look: 'facets', pal: 'aurora', glow: 55 }),
      P('shape3d', 'Chrome', { shape: 'sphere', look: 'solid', pal: 'notte', deform: 45 }),
      P('shape3d', 'Point torus', { shape: 'torus', look: 'points', pal: 'lava', glow: 60 }),
      P('shape3d', 'Acid cube', { shape: 'cube', look: 'wire', pal: 'acid' }, { mirror: { mode: 'quad' } }),
      P('shape3d', 'Kaleido knot', { shape: 'knot', look: 'wire', pal: 'rose' }, { radial: { seg: 6 } }),
      P('shape3d', 'Tracked', { shape: 'sphere', look: 'points', pal: 'ice' }, { blobs: { color: 'white', links: 'web' } }),
      P('shape3d', 'ASCII torus', { shape: 'torus', look: 'solid', pal: 'fuoco', glow: 20 }, { ascii: { cell: 11 } }),
    ],
    mosaic: [
      P('mosaic', 'Plate glitch'),
      P('mosaic', 'Hard cut', { glitch: 90, tiles: 80 }),
      P('mosaic', 'Slow blocks', { glitch: 40, tiles: 30, every: 'bar' }),
      P('mosaic', 'Fire blocks', { pal: 'fuoco' }),
      P('mosaic', 'Ice blocks', { pal: 'ice', every: 'bar' }),
      P('mosaic', 'Mirror blocks', {}, { mirror: { mode: 'quad' } }),
      P('mosaic', 'Mono print', { pal: 'mono', glitch: 75 }),
      P('mosaic', 'Tracked', {}, { blobs: { color: 'red' } }),
    ],
    video: [
      P('video', 'Clips'),
      P('video', 'Beat jumps', { jump: 'beat', react: 80 }),
      P('video', 'Slow & back', { speed: 60, reverse: 60, jump: 'phrase' }),
      P('video', 'Fire', { pal: 'fuoco', punch: 70 }),
      P('video', 'Ice', { pal: 'ice', glow: 40 }),
      P('video', 'Kaleido', {}, { radial: { seg: 6 } }),
      P('video', 'ASCII', {}, { ascii: { cell: 10 } }),
      P('video', 'Tracked', {}, { blobs: { links: 'web' } }),
    ],
  };
  ST.paint();

  // everything a change would otherwise build on the spot, built ahead, one piece per quiet moment (each can take a frame):
  // the shaders, the round plate's mode tables (Vybra makes each once, ~40 ms the first time the plate turns round), three.js and its shapes
  const todo = [...ST.warm().map(n => () => ST.warmOne(n)),
    ...(typeof CI !== 'undefined' ? CI.flatMap(([n, m]) => [() => { angC(n); angS(n); }, () => { rad(n, m); rad(n, m + 1); }]) : []),
    () => ST.three().then(() => { todo.push(...ST.warm3d()); idle(warm); })];
  const idle = f => (window.requestIdleCallback || setTimeout)(f, { timeout: 500 });
  const warm = () => { const f = todo.shift(); if (!f) return; try { f(); } catch (e) { console.warn('warm-up:', e.message); } idle(warm); };
  setTimeout(() => idle(warm), 1500);

  // the library, then everything that lists it
  refresh.push(showCat); // a hint like "add a video" goes once there is one
  L.media.list().then(l => { media.list = l; refresh.forEach(f => f()); });
  showCat();
  for (const q of ['aside', 'footer']) window.__t?.dom?.(document.querySelector(q)); // Vybra's own labels, in the chosen language
})();
