let ctx;

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function play(freq, duration, type, gainVal) {
  const c = getCtx();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, c.currentTime);
  g.gain.setValueAtTime(gainVal || .2, c.currentTime);
  g.gain.exponentialRampToValueAtTime(.001, c.currentTime + duration);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + duration);
}

export function playClick() {
  const c = getCtx();
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(800, t);
  o.frequency.exponentialRampToValueAtTime(1200, t + .05);
  g.gain.setValueAtTime(.12, t);
  g.gain.exponentialRampToValueAtTime(.001, t + .08);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + .08);
}

export function playCorrect() {
  const c = getCtx();
  const t = c.currentTime;
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t + i * .1);
    g.gain.setValueAtTime(.15, t + i * .1);
    g.gain.exponentialRampToValueAtTime(.001, t + i * .1 + .2);
    o.connect(g).connect(c.destination);
    o.start(t + i * .1); o.stop(t + i * .1 + .2);
  });
}

export function playWrong() {
  const c = getCtx();
  const t = c.currentTime;
  play(200, .3, 'sawtooth', .1);
}

export function playComplete() {
  const c = getCtx();
  const t = c.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t + i * .15);
    g.gain.setValueAtTime(.18, t + i * .15);
    g.gain.exponentialRampToValueAtTime(.001, t + i * .15 + .35);
    o.connect(g).connect(c.destination);
    o.start(t + i * .15); o.stop(t + i * .15 + .35);
  });
  setTimeout(() => play(1046.5, .6, 'sine', .15), t + notes.length * .15 + 100);
}

export function playSubmit() {
  const c = getCtx();
  const t = c.currentTime;
  [440, 554.37, 659.25, 880].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t + i * .12);
    g.gain.setValueAtTime(.12, t + i * .12);
    g.gain.exponentialRampToValueAtTime(.001, t + i * .12 + .25);
    o.connect(g).connect(c.destination);
    o.start(t + i * .12); o.stop(t + i * .12 + .25);
  });
}
