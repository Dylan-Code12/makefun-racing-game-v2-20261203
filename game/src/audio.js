// Sound, built live with WebAudio: no audio files, no network. An
// engine hum that follows speed, countdown beeps, a boost whoosh and a
// short finish fanfare. Browsers need a user gesture before sound
// plays, so everything is built lazily on the first one.
export function createSound() {
  let actx = null;
  let humA = null;
  let humB = null;
  let humGain = null;
  let humFilter = null;
  let hiss = null;
  let skidSrc = null;
  let skidGain = null;
  let silenced = false;

  // Build the graph once, on first use. Returns false if audio is
  // unavailable (headless runs, old browsers) — the game plays on mute.
  function build() {
    if (actx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      actx = new AC();
      hiss = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      humA = actx.createOscillator();
      humA.type = 'sawtooth';
      humB = actx.createOscillator();
      humB.type = 'square';
      humFilter = actx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 900;
      humGain = actx.createGain();
      humGain.gain.value = 0;
      humA.connect(humFilter);
      humB.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(actx.destination);
      humA.start();
      humB.start();
      skidSrc = actx.createBufferSource();
      skidSrc.buffer = hiss;
      skidSrc.loop = true;
      const skidFilter = actx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = actx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(actx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  // One short sine note, starting `delay` seconds from now.
  function tone(freq, dur, delay = 0, vol = 0.16) {
    if (!actx || silenced) return;
    const at = actx.currentTime + delay;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    // Call from any user gesture; browsers need one before sound plays.
    prime() {
      if (build() && actx.state === 'suspended') actx.resume().catch(() => {});
    },
    // Continuous engine note: pace 0..1, plus drift and boost colour.
    engine(pace, drifting, boosting) {
      if (!actx || silenced) return;
      const f = 62 + pace * 210 + (boosting ? 46 : 0);
      humA.frequency.setTargetAtTime(f, actx.currentTime, 0.06);
      humB.frequency.setTargetAtTime(f * 1.5 + 3, actx.currentTime, 0.06);
      humFilter.frequency.setTargetAtTime(500 + pace * 2100, actx.currentTime, 0.08);
      humGain.gain.setTargetAtTime(0.045 + pace * 0.05, actx.currentTime, 0.09);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, actx.currentTime, 0.05);
    },
    cutEngine() {
      if (!actx) return;
      humGain.gain.setTargetAtTime(0, actx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, actx.currentTime, 0.05);
    },
    tick() {
      tone(880, 0.14);
    },
    go() {
      tone(1318, 0.34, 0, 0.2);
      tone(1760, 0.3, 0.02, 0.1);
    },
    whoosh() {
      if (!actx || silenced) return;
      const src = actx.createBufferSource();
      src.buffer = hiss;
      const filter = actx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, actx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2600, actx.currentTime + 0.5);
      const gain = actx.createGain();
      gain.gain.setValueAtTime(0.11, actx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.55);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(actx.destination);
      src.start();
      src.stop(actx.currentTime + 0.6);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, i * 0.11, 0.18));
    },
    flipMute() {
      silenced = !silenced;
      if (actx && silenced) this.cutEngine();
      return silenced;
    },
    get muted() {
      return silenced;
    },
  };
}
