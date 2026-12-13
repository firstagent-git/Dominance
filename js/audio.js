// Procedural Web Audio sound effects + chiptune music. No audio files.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let musicOn = false;
  let musicTimer = null;

  function ensure() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function env(node, t0, a, peak, d) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function noiseBuffer(c, dur) {
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function shoot() {
    if (muted) return;
    const c = ensure();
    const t0 = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, 0.25);
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(3000, t0);
    filt.frequency.exponentialRampToValueAtTime(300, t0 + 0.22);
    const g = c.createGain();
    env(g, t0, 0.005, 0.5, 0.22);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(t0);
  }

  function explosion(size = 1) {
    if (muted) return;
    const c = ensure();
    const t0 = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, 0.7);
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1200 * size, t0);
    filt.frequency.exponentialRampToValueAtTime(60, t0 + 0.6);
    const g = c.createGain();
    env(g, t0, 0.005, Math.min(0.9, 0.5 * size + 0.2), 0.6);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(t0);
    // sub thump
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.exponentialRampToValueAtTime(35, t0 + 0.4);
    const g2 = c.createGain();
    env(g2, t0, 0.005, 0.5, 0.4);
    osc.connect(g2).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.5);
  }

  function hit() {
    if (muted) return;
    const c = ensure();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, t0);
    osc.frequency.exponentialRampToValueAtTime(440, t0 + 0.08);
    const g = c.createGain();
    env(g, t0, 0.002, 0.18, 0.09);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.1);
  }

  function ui() {
    if (muted) return;
    const c = ensure();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(660, t0);
    const g = c.createGain();
    env(g, t0, 0.002, 0.12, 0.05);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }

  function teleport() {
    if (muted) return;
    const c = ensure();
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, t0);
    osc.frequency.exponentialRampToValueAtTime(1200, t0 + 0.18);
    const g = c.createGain();
    env(g, t0, 0.01, 0.15, 0.2);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + 0.22);
  }

  // Tiny chiptune loop: bass + lead over a I–V–vi–IV progression.
  const bassline = [110, 110, 87.31, 98, 110, 110, 87.31, 98];
  const lead = [440, 523.25, 659.25, 523.25, 440, 523.25, 659.25, 783.99];

  function startMusic() {
    if (musicOn || muted) return;
    musicOn = true;
    const c = ensure();
    let step = 0;
    musicTimer = setInterval(() => {
      if (muted || !musicOn) return;
      const t0 = c.currentTime;
      const b = c.createOscillator();
      b.type = 'triangle';
      b.frequency.setValueAtTime(bassline[step % 8], t0);
      const bg = c.createGain();
      env(bg, t0, 0.01, 0.12, 0.22);
      b.connect(bg).connect(c.destination);
      b.start(t0); b.stop(t0 + 0.26);
      const l = c.createOscillator();
      l.type = 'square';
      l.frequency.setValueAtTime(lead[step % 8], t0);
      const lg = c.createGain();
      env(lg, t0, 0.01, 0.05, 0.2);
      l.connect(lg).connect(c.destination);
      l.start(t0); l.stop(t0 + 0.24);
      step++;
    }, 240);
  }

  function stopMusic() {
    musicOn = false;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function toggleMute() {
    muted = !muted;
    if (muted) stopMusic();
    else startMusic();
    return muted;
  }

  return {
    ensure, shoot, explosion, hit, ui, teleport,
    startMusic, stopMusic, toggleMute,
    get muted() { return muted; },
  };
}
