// Sound, synthesized live with WebAudio: no audio files, no network.
// An engine hum that follows speed, countdown beeps, a boost whoosh and a
// short finish fanfare. Everything starts on the first user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let noiseBuffer = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noiseBuffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, when = 0, vol = 0.16) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    /** Call from any user gesture; browsers need one before sound plays. */
    resume() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Continuous engine note: speedNorm 0..1, plus drift and boost colour. */
    setEngine(speedNorm, drifting, boosting) {
      if (!ctx || muted) return;
      const f = 62 + speedNorm * 210 + (boosting ? 46 : 0);
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + speedNorm * 2100, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.045 + speedNorm * 0.05, ctx.currentTime, 0.09);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    engineOff() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    countdownBeep() {
      beep(880, 0.14);
    },
    goBeep() {
      beep(1318, 0.34, 0, 0.2);
      beep(1760, 0.3, 0.02, 0.1);
    },
    boostWhoosh() {
      if (!ctx || muted) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2600, ctx.currentTime + 0.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      src.stop(ctx.currentTime + 0.6);
    },
    finishFanfare() {
      [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.22, i * 0.11, 0.18));
    },
    toggleMute() {
      muted = !muted;
      if (ctx && muted) this.engineOff();
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
