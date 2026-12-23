/* All sound is synthesised: cards, chips, a ticket punch, the horn, and the train under everything. */
let ctx = null, master, muted = false, noiseBuf, bed = null; const last = {};
const ok = k => { const t = performance.now(); if (last[k] && t - last[k] < 35) return false; last[k] = t; return true; };
function noise(dur, freq, q, gain, delay = 0, type = 'bandpass', dest = master){
  if (!ctx) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + delay;
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 1.5, dur + .02);
}
function tone(freq, dur, gain, delay = 0, type = 'sine', attack = .01){
  if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05); return o;
}
export const sfx = {
  init(){
    if (!ctx){ try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ctx.state === 'suspended') ctx.resume();
  },
  toggle(){ muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, .05); return muted; },
  /* rolling rumble, plus the double knock of the wheels over each rail joint */
  train(){
    if (!ctx || bed) return; const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 115; f.Q.value = .8; const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(.20, ctx.currentTime + 4);
    const h = ctx.createBufferSource(); h.buffer = noiseBuf; h.loop = true; const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 620; hf.Q.value = .5; const hg = ctx.createGain(); hg.gain.value = .006; s.connect(f).connect(g).connect(master); h.connect(hf).connect(hg).connect(master); s.start(); h.start(); bed = {g};
    const knock = () => { if (document.hidden || muted) return; for (const [d, v] of [[0, 1], [.115, .75], [.62, .55], [.735, .42]]){ noise(.10, 150, 1.4, .16 * v, d, 'bandpass'); noise(.035, 1150, 2.2, .010 * v, d); } }; knock(); setInterval(knock, 1880);
  },
  card(){ if (ctx && ok('card')){ noise(.07, 2600, .8, .16); noise(.03, 5200, 1.2, .07, .045); } },
  chip(){ if (ctx && ok('chip')) for (let k = 0; k < 3; k++) sfx.clack(k * .045); },
  clack(d = 0){ const f = 2900 + Math.random() * 900; tone(f, .045, .035, d, 'sine', .002); tone(f * 1.62, .03, .018, d, 'sine', .002); noise(.018, 5200, 3, .09, d); },
  chips(n = 6){ for (let k = 0; k < n; k++) sfx.clack(k * .05 + Math.random() * .02); },
  punch(){ noise(.02, 2300, 2, .28); noise(.035, 900, 2.5, .3, .055); tone(190, .06, .1, .055, 'triangle', .002); },
  turn(){ tone(1318, 1.1, .045, 0, 'sine', .004); tone(2637, .6, .014, 0, 'sine', .004); },          // a small dining-car chime
  win(){ [784, 988, 1175, 1568].forEach((f, k) => { tone(f, 1.0, .040, k * .13, 'sine', .004); tone(f * 2, .5, .010, k * .13, 'sine', .004); }); },
  horn(){ if (!ctx) return; for (const [t0, d] of [[0, 1.5], [1.9, 2.4]]) [311, 370, 415, 494, 622].forEach((f, k) => { const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), t = ctx.currentTime + t0; o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .2); o.detune.value = k * 3 - 6; lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.014, t + .18); g.gain.setValueAtTime(.014, t + d - .3); g.gain.linearRampToValueAtTime(.0001, t + d); o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + d + .1); }); },
};
