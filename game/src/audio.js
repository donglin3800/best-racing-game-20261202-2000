// Sound: one job — every sound the game makes, synthesised in code.
// No audio files, no network: an engine hum that follows speed, a skid
// hiss when the tyres let go, and short beeps for the countdown and laps.

export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, skid = null, skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      engine.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engine.start();
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource(); skid.buffer = buf; skid.loop = true;
      const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1400;
      skidGain = ctx.createGain(); skidGain.gain.value = 0;
      skid.connect(band); band.connect(skidGain); skidGain.connect(ctx.destination);
      skid.start();
      return true;
    } catch { return false; }
  }

  function beep(freq, dur, vol) {
    if (!ensure() || muted || !ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; if (skidGain) skidGain.gain.value = 0; },
    isMuted() { return muted; },
    countdown(n) { beep(n === 0 ? 880 : 440, n === 0 ? 0.4 : 0.18, 0.25); },
    lap() { beep(660, 0.12, 0.2); setTimeout(() => beep(880, 0.18, 0.2), 130); },
    finish() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.22, 0.22), i * 140)); },
    update(speed, top, drifting, racing) {
      if (!ctx || muted) return;
      const t = racing ? 0.05 + 0.05 * (speed / Math.max(top, 1)) : 0;
      if (engine) engine.frequency.value = 70 + (speed / Math.max(top, 1)) * 180;
      if (engineGain) engineGain.gain.setTargetAtTime(t, ctx.currentTime, 0.08);
      if (skidGain) skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, ctx.currentTime, 0.05);
    },
  };
}
