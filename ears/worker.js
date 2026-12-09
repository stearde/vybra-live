// The instruments in the mix: YAMNet (Google, Apache 2.0) on the last second of sound, once a second, in a thread of its own so
// the picture never waits. The sound comes straight from an AudioWorklet (a port), at the card's rate, and is brought down to 16 kHz
// here. Out: for each group of instruments the strongest of its classes, 0–1.
importScripts('tf.min.js');
const G = {
  voice: [24, 25, 27, 30, 31, 32], synth: [153, 154], keys: [147, 148, 149, 150, 151, 152, 155], guitar: [134, 135, 136, 138, 139, 141],
  strings: [179, 184, 185, 186, 187, 188], brass: [180, 181, 182, 183, 190, 191, 192, 193], drums: [156, 157, 158, 159, 160, 163, 166, 167], bass: [137, 189],
};
const N = 15600, HOP = 15600, ring = new Float32Array(N), win = new Float32Array(N); // 0.975 s, the model's window, once a second
let ratio = 3, acc = 0, accN = 0, frac = 0, w = 0, fill = 0, since = 0, model = null, busy = false;
onmessage = ({ data }) => { if (data.port) { ratio = data.sr / 16000; data.port.onmessage = e => feed(e.data); } };
function feed(x) {
  for (let i = 0; i < x.length; i++) { // a box average over each 16 kHz sample's span: enough of a low-pass for the model
    acc += x[i]; accN++;
    if (++frac >= ratio) { frac -= ratio; ring[w] = acc / accN; w = (w + 1) % N; acc = 0; accN = 0; fill++; since++; }
  }
  if (model && !busy && fill >= N && since >= HOP) { since = 0; run(); }
}
async function run() {
  busy = true;
  const t0 = performance.now();
  let e = 0;
  for (let i = 0; i < N; i++) { const v = ring[(w + i) % N]; win[i] = v; e += v * v; }
  const out = { music: 0 };
  for (const k in G) out[k] = 0;
  if (e / N > 1e-7) { // silence: nothing plays
    const s = tf.tidy(() => model.execute(tf.tensor1d(win), 'Identity').mean(0));
    const sc = await s.data(); s.dispose();
    for (const k in G) out[k] = Math.max(...G[k].map(i => sc[i]));
    out.music = sc[132];
  }
  postMessage({ g: out, ms: performance.now() - t0 });
  busy = false;
}
(async () => {
  // the CPU, in this thread: ~210 ms a pass, once a second. On the GPU it took ~40 ms, but it shared the GPU with the wall: its
  // shaders compiling stalled the picture 150 ms, and each pass made a frame late now and then
  await tf.setBackend('cpu');
  await tf.ready();
  model = await tf.loadGraphModel('yamnet/model.json');
  tf.tidy(() => model.execute(tf.zeros([N]), 'Identity')); // compiled now, not on the first second of music
  postMessage({ ready: tf.getBackend() });
})().catch(e => postMessage({ error: e.message }));
