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

  // Long, consonant chiptune loop in C major: 32 bars (I–V–vi–IV twice, then a
  // ii–iii–vi–IV bridge, then a closing cadence) with a soft lead melody,
  // walking bass and a quiet chord pad. 32 bars * 8 eighth-notes * 250 ms
  // = 64 s per loop. 0 = rest.
  const N = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  };
  // chord per bar (32 bars), bass roots, and a 256-step (8th-note) melody
  const CHORDS = [
    ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'],
    ['A3', 'C4', 'E4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['F3', 'A3', 'C4'],
    ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['A3', 'C4', 'E4'],
    ['F3', 'A3', 'C4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'],
    ['D4', 'F4', 'A4'], ['D4', 'F4', 'A4'], ['E4', 'G4', 'B4'], ['E4', 'G4', 'B4'],
    ['A3', 'C4', 'E4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['F3', 'A3', 'C4'],
    ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'],
    ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'],
  ];
  const BASS = [
    'C3', 'C3', 'G3', 'G3', 'A3', 'A3', 'F3', 'F3',
    'C3', 'G3', 'A3', 'A3', 'F3', 'F3', 'G3', 'G3',
    'D3', 'D3', 'E3', 'E3', 'A3', 'A3', 'F3', 'F3',
    'G3', 'G3', 'C3', 'C3', 'A3', 'F3', 'G3', 'C3',
  ];
  const MELODY = [
    'E5', 0, 'G5', 0, 'A5', 0, 'G5', 0,
    'E5', 0, 'D5', 0, 'C5', 0, 0, 0,
    'D5', 0, 'G5', 0, 'B5', 0, 'G5', 0,
    'A5', 0, 'G5', 0, 'E5', 0, 0, 0,
    'A4', 0, 'C5', 0, 'E5', 0, 'C5', 0,
    'D5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'F5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'E5', 0, 'D5', 0, 'C5', 0, 0, 0,
    'G5', 0, 0, 0, 'E5', 0, 'G5', 0,
    'A5', 0, 'G5', 0, 'E5', 'D5', 0, 0,
    'C5', 0, 'E5', 0, 'A5', 0, 'G5', 0,
    'E5', 0, 'D5', 0, 'C5', 0, 0, 0,
    'F5', 0, 'A5', 0, 'G5', 0, 'E5', 0,
    'D5', 0, 'C5', 0, 'D5', 0, 0, 0,
    'D5', 0, 'E5', 0, 'G5', 0, 'B5', 0,
    'A5', 0, 'G5', 0, 'E5', 0, 0, 0,
    'D5', 0, 'F5', 0, 'A5', 0, 'G5', 0,
    'F5', 0, 'E5', 0, 'D5', 0, 0, 0,
    'E5', 0, 'G5', 0, 'B5', 0, 'A5', 0,
    'G5', 0, 'E5', 0, 'D5', 0, 0, 0,
    'A4', 0, 'C5', 0, 'E5', 0, 'D5', 0,
    'C5', 0, 'A4', 0, 0, 0, 0, 0,
    'F5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'A4', 0, 'C5', 0, 'D5', 0, 0, 0,
    'D5', 0, 'G5', 0, 'B5', 0, 'A5', 0,
    'G5', 0, 'E5', 0, 'D5', 0, 0, 0,
    'G5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'C5', 0, 0, 0, 0, 0, 0, 0,
    'A4', 0, 'C5', 0, 'E5', 0, 'D5', 0,
    'F5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'D5', 0, 'E5', 0, 'G5', 0, 'A5', 0,
    'G5', 0, 'E5', 0, 'C5', 0, 0, 0,
  ];

  function startMusic() {
    if (musicOn || muted) return;
    musicOn = true;
    const c = ensure();
    let step = 0;
    const STEP_MS = 250; // 8th note; full loop = 256 * 250 ms = 64 s
    musicTimer = setInterval(() => {
      if (muted || !musicOn) return;
      const t0 = c.currentTime;
      const bar = Math.floor(step / 8) % 32;
      const inBar = step % 8;
      // quiet chord pad at the start of each bar
      if (inBar === 0) {
        for (const note of CHORDS[bar]) {
          const o = c.createOscillator();
          o.type = 'triangle';
          o.frequency.setValueAtTime(N[note], t0);
          const g = c.createGain();
          env(g, t0, 0.03, 0.045, 1.1);
          o.connect(g).connect(c.destination);
          o.start(t0); o.stop(t0 + 1.2);
        }
      }
      // walking bass on beats 1 and 3
      if (inBar === 0 || inBar === 4) {
        const b = c.createOscillator();
        b.type = 'sine';
        b.frequency.setValueAtTime(N[BASS[bar]], t0);
        const bg = c.createGain();
        env(bg, t0, 0.01, 0.14, 0.28);
        b.connect(bg).connect(c.destination);
        b.start(t0); b.stop(t0 + 0.3);
      }
      // lead melody (soft triangle, gentle decay)
      const note = MELODY[step % MELODY.length];
      if (note) {
        const l = c.createOscillator();
        l.type = 'triangle';
        l.frequency.setValueAtTime(N[note], t0);
        const lg = c.createGain();
        env(lg, t0, 0.01, 0.05, 0.3);
        l.connect(lg).connect(c.destination);
        l.start(t0); l.stop(t0 + 0.32);
      }
      step++;
    }, STEP_MS);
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
    ensure, shoot, explosion, hit, ui,
    startMusic, stopMusic, toggleMute,
    get muted() { return muted; },
  };
}
