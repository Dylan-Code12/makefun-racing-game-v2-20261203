// Sound, built live with WebAudio: no audio files, no network. An
// engine hum that follows speed, countdown beeps, a boost whoosh and a
// short finish fanfare. Browsers need a user gesture before sound
// plays, so everything is built lazily on the first one.
export function makeAudio() {
  let ac = null;
  let oscA = null;
  let oscB = null;
  let humVol = null;
  let humTone = null;
  let noise = null;
  let skid = null;
  let skidVol = null;
  let muted = false;

  // Build the graph once, on first use. Returns false if audio is
  // unavailable (headless runs, old browsers) — the game plays on mute.
  function setup() {
    if (ac) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ac = new AC();
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      oscA = ac.createOscillator();
      oscA.type = 'sawtooth';
      oscB = ac.createOscillator();
      oscB.type = 'square';
      humTone = ac.createBiquadFilter();
      humTone.type = 'lowpass';
      humTone.frequency.value = 900;
      humVol = ac.createGain();
      humVol.gain.value = 0;
      oscA.connect(humTone);
      oscB.connect(humTone);
      humTone.connect(humVol);
      humVol.connect(ac.destination);
      oscA.start();
      oscB.start();
      skid = ac.createBufferSource();
      skid.buffer = noise;
      skid.loop = true;
      const skidFilter = ac.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidVol = ac.createGain();
      skidVol.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(skidVol);
      skidVol.connect(ac.destination);
      skid.start();
      return true;
    } catch {
      return false;
    }
  }

  // One short sine note, starting `delay` seconds from now.
  function note(freq, dur, delay = 0, vol = 0.16) {
    if (!ac || muted) return;
    const at = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    // Call from any user gesture; browsers need one before sound plays.
    wake() {
      if (setup() && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    // Continuous engine note: pace 0..1, plus drift and boost colour.
    hum(pace, drifting, boosting) {
      if (!ac || muted) return;
      const f = 62 + pace * 210 + (boosting ? 46 : 0);
      oscA.frequency.setTargetAtTime(f, ac.currentTime, 0.06);
      oscB.frequency.setTargetAtTime(f * 1.5 + 3, ac.currentTime, 0.06);
      humTone.frequency.setTargetAtTime(500 + pace * 2100, ac.currentTime, 0.08);
      humVol.gain.setTargetAtTime(0.045 + pace * 0.05, ac.currentTime, 0.09);
      skidVol.gain.setTargetAtTime(drifting ? 0.05 : 0, ac.currentTime, 0.05);
    },
    hush() {
      if (!ac) return;
      humVol.gain.setTargetAtTime(0, ac.currentTime, 0.1);
      skidVol.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    },
    beep() {
      note(880, 0.14);
    },
    blast() {
      note(1318, 0.34, 0, 0.2);
      note(1760, 0.3, 0.02, 0.1);
    },
    swoosh() {
      if (!ac || muted) return;
      const src = ac.createBufferSource();
      src.buffer = noise;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, ac.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + 0.5);
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.11, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.55);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start();
      src.stop(ac.currentTime + 0.6);
    },
    cheer() {
      [523, 659, 784, 1046].forEach((f, i) => note(f, 0.22, i * 0.11, 0.18));
    },
    toggleMute() {
      muted = !muted;
      if (ac && muted) this.hush();
      return muted;
    },
    get isMuted() {
      return muted;
    },
  };
}
